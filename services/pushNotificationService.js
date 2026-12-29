
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Op } = require('sequelize');

const DeviceToken = require('../models/DeviceToken');
const Notification = require('../models/Notification');
const User = require('../models/User');

let notificationTableReady = false;

async function ensureTables() {
    if (notificationTableReady) return;

    // Do not sync DeviceToken: production already has this table.
    await Notification.sync({ alter: false });

    notificationTableReady = true;
}

function normalizePhone(value) {
    const digits = String(value || '').replace(/\D/g, '');

    if (digits.length === 12 && digits.startsWith('91')) {
        return digits.slice(2);
    }

    if (digits.length === 11 && digits.startsWith('0')) {
        return digits.slice(1);
    }

    return digits;
}

function buildPhoneVariants(phone) {
    const normalized = normalizePhone(phone);
    const variants = new Set();

    if (normalized) {
        variants.add(normalized);

        if (normalized.length === 10) {
            variants.add(`91${normalized}`);
            variants.add(`+91${normalized}`);
            variants.add(`+91 ${normalized}`);
        }
    }

    if (phone) variants.add(String(phone).trim());

    return [...variants];
}

let cachedServiceAccount = null;
let cachedAccessToken = null;
let cachedTokenExpiry = 0;

function loadServiceAccount() {
    if (cachedServiceAccount !== null) {
        return cachedServiceAccount;
    }

    try {
        if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
            cachedServiceAccount = JSON.parse(
                process.env.FIREBASE_SERVICE_ACCOUNT_JSON
            );

            return cachedServiceAccount;
        }

        const paths = [
            process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
            path.join(__dirname, '..', 'config', 'firebase-service-account.json'),
            path.join(__dirname, '..', 'firebase-service-account.json')
        ].filter(Boolean);

        for (const filePath of paths) {
            if (fs.existsSync(filePath)) {
                cachedServiceAccount = JSON.parse(
                    fs.readFileSync(filePath, 'utf8')
                );

                return cachedServiceAccount;
            }
        }
    } catch (error) {
        console.error('[Push] Service account error:', error.message);
    }

    cachedServiceAccount = false;
    return false;
}

async function getFcmAccessToken(account) {
    const now = Math.floor(Date.now() / 1000);

    if (cachedAccessToken && now < cachedTokenExpiry - 60) {
        return cachedAccessToken;
    }

    const header = Buffer.from(
        JSON.stringify({ alg: 'RS256', typ: 'JWT' })
    ).toString('base64url');

    const payload = Buffer.from(
        JSON.stringify({
            iss: account.client_email,
            scope: 'https://www.googleapis.com/auth/firebase.messaging',
            aud: 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now
        })
    ).toString('base64url');

    const unsigned = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');

    signer.update(unsigned);

    const jwt = `${unsigned}.${signer.sign(account.private_key, 'base64url')}`;

    const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: jwt
        })
    });

    const result = await response.json();

    if (!response.ok || !result.access_token) {
        throw new Error(
            result.error_description || result.error || 'Firebase OAuth failed'
        );
    }

    cachedAccessToken = result.access_token;
    cachedTokenExpiry = now + (Number(result.expires_in) || 3600);

    return cachedAccessToken;
}

exports.registerToken = async ({
    token,
    userId,
    platform
}) => {
    const cleanToken = String(token || '').trim();

    if (!cleanToken) {
        throw new Error('Device FCM token is required');
    }

    if (!userId) {
        throw new Error('Authenticated customer ID is required');
    }

    const deviceType = String(platform || 'android').trim().toLowerCase();

    const existing = await DeviceToken.findOne({
        where: { fcmToken: cleanToken }
    });

    if (existing) {
        await existing.update({
            userId: String(userId),
            deviceType,
            isActive: true
        });

        return existing;
    }

    return DeviceToken.create({
        userId: String(userId),
        fcmToken: cleanToken,
        deviceType,
        isActive: true
    });
};

exports.unregisterToken = async (token, userId) => {
    const cleanToken = String(token || '').trim();

    if (!cleanToken || !userId) return;

    await DeviceToken.update(
        { isActive: false },
        {
            where: {
                fcmToken: cleanToken,
                userId: String(userId)
            }
        }
    );
};

async function findTargetTokens({ phone, email, userId }) {
    const hasTarget = Boolean(phone || email || userId);

    if (!hasTarget) {
        return DeviceToken.findAll({
            where: { isActive: true }
        });
    }

    const userConditions = [];

    if (phone) {
        const variants = buildPhoneVariants(phone);

        if (variants.length) {
            userConditions.push({
                phone: { [Op.in]: variants }
            });
        }
    }

    if (email && String(email).includes('@')) {
        userConditions.push({
            email: {
                [Op.iLike]: String(email).trim()
            }
        });
    }

    if (userId) {
        userConditions.push({
            id: String(userId)
        });
    }

    if (!userConditions.length) return [];

    const users = await User.findAll({
        attributes: ['id'],
        where: {
            [Op.or]: userConditions
        }
    });

    const userIds = users.map(user => String(user.id));

    if (userId && !userIds.includes(String(userId))) {
        userIds.push(String(userId));
    }

    if (!userIds.length) return [];

    return DeviceToken.findAll({
        where: {
            isActive: true,
            userId: { [Op.in]: userIds }
        }
    });
}

exports.sendPushToTarget = async ({
    phone,
    email,
    userId,
    title,
    body,
    data = {}
}) => {
    try {
        const account = loadServiceAccount();

        if (
            !account ||
            !account.project_id ||
            !account.client_email ||
            !account.private_key
        ) {
            return {
                sent: 0,
                skipped: true,
                reason: 'Firebase service account not configured'
            };
        }

        const tokens = await findTargetTokens({
            phone,
            email,
            userId
        });

        if (!tokens.length) {
            return {
                sent: 0,
                totalTokens: 0,
                reason: 'No registered device tokens'
            };
        }

        const accessToken = await getFcmAccessToken(account);

        const fcmUrl =
            `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`;

        const notificationTitle = String(title || 'BroomBoom Cabs');
        const notificationBody = String(body || '');

        const stringData = {};

        for (const [key, value] of Object.entries({
            ...data,
            title: notificationTitle,
            body: notificationBody,
            click_action: 'FLUTTER_NOTIFICATION_CLICK'
        })) {
            if (value !== undefined && value !== null) {
                stringData[key] = String(value);
            }
        }

        let sent = 0;

        for (const record of tokens) {
            try {
                const response = await fetch(fcmUrl, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        message: {
                            token: record.fcmToken,
                            notification: {
                                title: notificationTitle,
                                body: notificationBody
                            },
                            data: stringData,
                            android: {
                                priority: 'HIGH',
                                notification: {
                                    channel_id: 'broomboom_high_importance',
                                    sound: 'default',
                                    default_sound: true,
                                    default_vibrate_timings: true,
                                    notification_priority: 'PRIORITY_MAX',
                                    visibility: 'PUBLIC',
                                    click_action: 'FLUTTER_NOTIFICATION_CLICK'
                                }
                            },
                            apns: {
                                headers: {
                                    'apns-priority': '10'
                                },
                                payload: {
                                    aps: {
                                        sound: 'default',
                                        badge: 1
                                    }
                                }
                            }
                        }
                    })
                });

                if (response.ok) {
                    sent++;
                } else {
                    const error = await response.json().catch(() => ({}));

                    const errorCode =
                        error?.error?.details?.[0]?.errorCode ||
                        error?.error?.status;

                    console.warn(
                        '[Push] FCM delivery failed:',
                        errorCode || response.status
                    );

                    if (errorCode === 'UNREGISTERED') {
    await record.update({ isActive: false });
    console.log('[Push] Deactivated expired FCM token:', record.id);
}
                }
            } catch (error) {
                console.warn('[Push] Token delivery error:', error.message);
            }
        }

        return {
            sent,
            totalTokens: tokens.length
        };
    } catch (error) {
        console.error('[Push] Dispatch error:', error.message);

        return {
            sent: 0,
            error: error.message
        };
    }
};

exports.createAndDispatchNotification = async ({
    title,
    message,
    type = 'general',
    screen = '',
    bookingId = '',
    targetPhone = null,
    targetEmail = null,
    userId = null,
    createdBy = 'System'
}) => {
    await ensureTables();

    const normalizedPhone = targetPhone
        ? normalizePhone(targetPhone)
        : null;

    const normalizedEmail = targetEmail
        ? String(targetEmail).trim().toLowerCase()
        : null;

    const notification = await Notification.create({
        title: String(title || 'BroomBoom Cabs').trim(),
        message: String(message || '').trim(),
        type: String(type || 'general').trim(),
        targetPhone: normalizedPhone,
        targetEmail: normalizedEmail,
        isActive: true,
        createdBy: String(createdBy || 'System')
    });

    exports.sendPushToTarget({
        phone: normalizedPhone,
        email: normalizedEmail,
        userId,
        title: notification.title,
        body: notification.message,
        data: {
            notificationId: notification.id,
            type: notification.type,
            screen: screen || notification.type,
            bookingId: bookingId || ''
        }
    }).catch(error => {
        console.error('[Push] Background dispatch error:', error.message);
    });

    return notification;
};
