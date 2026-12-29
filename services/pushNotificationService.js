
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Op } = require('sequelize');
const DeviceToken = require('../models/DeviceToken');
const Notification = require('../models/Notification');

let _tablesEnsured = false;

async function ensureTables() {
    if (_tablesEnsured) return;
    await DeviceToken.sync({ alter: false });
    await Notification.sync({ alter: false });
    _tablesEnsured = true;
}

function normalizePhone(rawPhone) {
    const raw = String(rawPhone || '').trim();
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return raw;
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
    return digits;
}

function buildPhoneVariants(rawPhone) {
    const raw = String(rawPhone || '').trim();
    const norm = normalizePhone(raw);
    const variants = new Set();

    if (raw) variants.add(raw);

    if (norm) {
        variants.add(norm);
        if (norm.length === 10) {
            variants.add(`91${norm}`);
            variants.add(`+91${norm}`);
            variants.add(`+91 ${norm}`);
        }
    }

    return Array.from(variants);
}

let _cachedServiceAccount = null;
let _cachedAccessToken = null;
let _cachedTokenExpiry = 0;

function loadServiceAccount() {
    if (_cachedServiceAccount !== null) return _cachedServiceAccount;

    try {
        if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
            _cachedServiceAccount = JSON.parse(
                process.env.FIREBASE_SERVICE_ACCOUNT_JSON
            );
            return _cachedServiceAccount;
        }

        const candidatePaths = [
            process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
            path.join(__dirname, '..', 'config', 'firebase-service-account.json'),
            path.join(__dirname, '..', 'firebase-service-account.json')
        ].filter(Boolean);

        for (const p of candidatePaths) {
            if (fs.existsSync(p)) {
                _cachedServiceAccount = JSON.parse(
                    fs.readFileSync(p, 'utf8')
                );
                return _cachedServiceAccount;
            }
        }
    } catch (err) {
        console.warn(
            '[Push] Failed to parse Firebase service account:',
            err.message
        );
    }

    _cachedServiceAccount = false;
    return false;
}

async function getFcmAccessToken(sa) {
    const now = Math.floor(Date.now() / 1000);

    if (_cachedAccessToken && now < _cachedTokenExpiry - 60) {
        return _cachedAccessToken;
    }

    const header = Buffer.from(
        JSON.stringify({ alg: 'RS256', typ: 'JWT' })
    ).toString('base64url');

    const payload = Buffer.from(
        JSON.stringify({
            iss: sa.client_email,
            scope: 'https://www.googleapis.com/auth/firebase.messaging',
            aud: 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now
        })
    ).toString('base64url');

    const unsigned = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');

    signer.update(unsigned);

    const signature = signer.sign(sa.private_key, 'base64url');
    const jwt = `${unsigned}.${signature}`;

    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: jwt
        })
    });

    const data = await res.json();

    if (!res.ok || !data.access_token) {
        throw new Error(
            data.error_description || data.error || 'OAuth token error'
        );
    }

    _cachedAccessToken = data.access_token;
    _cachedTokenExpiry = now + (Number(data.expires_in) || 3600);

    return _cachedAccessToken;
}

exports.registerToken = async ({
    token,
    phone,
    email,
    userId,
    platform
}) => {
    await ensureTables();

    const cleanToken = String(token || '').trim();

    if (!cleanToken) {
        throw new Error('Device FCM token is required');
    }

    const normPhone = normalizePhone(phone) || null;
    const cleanEmail = email
        ? String(email).trim().toLowerCase()
        : null;

    const cleanPlatform = String(platform || 'android')
        .trim()
        .toLowerCase();

    const existing = await DeviceToken.findOne({
        where: { token: cleanToken }
    });

    if (existing) {
        await existing.update({
            userId: userId ? String(userId) : existing.userId,
            phone: normPhone || existing.phone,
            email: cleanEmail || existing.email,
            platform: cleanPlatform,
            isActive: true,
            lastSeenAt: new Date()
        });

        return existing;
    }

    return DeviceToken.create({
        token: cleanToken,
        userId: userId ? String(userId) : null,
        phone: normPhone,
        email: cleanEmail,
        platform: cleanPlatform,
        isActive: true,
        lastSeenAt: new Date()
    });
};

// Deactivate only the device token belonging to the authenticated user.
exports.unregisterToken = async (token, userId) => {
    await ensureTables();

    const cleanToken = String(token || '').trim();

    if (!cleanToken || !userId) return;

    await DeviceToken.update(
        { isActive: false },
        {
            where: {
                token: cleanToken,
                userId: String(userId)
            }
        }
    );
};

async function findTargetTokens({ phone, email, userId }) {
    await ensureTables();

    const hasSpecificTarget = Boolean(phone || email || userId);

    if (!hasSpecificTarget) {
        return DeviceToken.findAll({
            where: { isActive: true }
        });
    }

    const orConditions = [];
    const variants = buildPhoneVariants(phone);

    if (variants.length > 0) {
        orConditions.push({
            phone: { [Op.in]: variants }
        });
    }

    if (email && String(email).includes('@')) {
        orConditions.push({
            email: { [Op.iLike]: String(email).trim() }
        });
    }

    if (userId) {
        orConditions.push({
            userId: String(userId)
        });
    }

    if (orConditions.length === 0) return [];

    return DeviceToken.findAll({
        where: {
            isActive: true,
            [Op.or]: orConditions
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
        const sa = loadServiceAccount();

        if (!sa || !sa.project_id || !sa.client_email || !sa.private_key) {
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

        if (!tokens || tokens.length === 0) {
            return {
                sent: 0,
                skipped: false,
                reason: 'No registered device tokens'
            };
        }

        const accessToken = await getFcmAccessToken(sa);

        const fcmUrl =
            `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

        const stringData = {};

        for (const [k, v] of Object.entries({
            ...data,
            title: String(title || 'BroomBoom Cabs'),
            body: String(body || ''),
            click_action: 'FLUTTER_NOTIFICATION_CLICK'
        })) {
            if (v !== undefined && v !== null) {
                stringData[k] = String(v);
            }
        }

        let sent = 0;

        for (const record of tokens) {
            try {
                const res = await fetch(fcmUrl, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        message: {
                            token: record.token,
                            notification: {
                                title: String(title || 'BroomBoom Cabs'),
                                body: String(body || '')
                            },
                            data: stringData,
                            android: {
                                priority: 'HIGH',
                                notification: {
                                    channel_id: 'broomboom_high_importance',
                                    sound: 'default',
                                    notification_priority: 'PRIORITY_MAX',
                                    visibility: 'PUBLIC',
                                    default_sound: true,
                                    default_vibrate_timings: true,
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

                if (res.ok) {
                    sent += 1;
                } else {
                    const errBody = await res.json().catch(() => ({}));

                    const errCode =
                        errBody?.error?.details?.[0]?.errorCode ||
                        errBody?.error?.status ||
                        '';

                    if (
                        errCode === 'UNREGISTERED' ||
                        errCode === 'INVALID_ARGUMENT'
                    ) {
                        await record.update({
                            isActive: false
                        }).catch(() => {});
                    }
                }
            } catch (sendErr) {
                console.warn(
                    '[Push] Single token dispatch notice:',
                    sendErr.message
                );
            }
        }

        return {
            sent,
            totalTokens: tokens.length
        };
    } catch (err) {
        console.warn(
            '[Push] sendPushToTarget notice:',
            err.message
        );

        return {
            sent: 0,
            error: err.message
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

    const normPhone = targetPhone
        ? normalizePhone(targetPhone)
        : null;

    const cleanEmail = targetEmail
        ? String(targetEmail).trim().toLowerCase()
        : null;

    const notif = await Notification.create({
        title: String(title || 'BroomBoom Cabs').trim(),
        message: String(message || '').trim(),
        type: String(type || 'general').trim(),
        targetPhone: normPhone,
        targetEmail: cleanEmail,
        isActive: true,
        createdBy: String(createdBy || 'System')
    });

    exports.sendPushToTarget({
        phone: normPhone,
        email: cleanEmail,
        userId,
        title: notif.title,
        body: notif.message,
        data: {
            notificationId: notif.id,
            type: notif.type,
            screen: screen || notif.type,
            bookingId: bookingId || ''
        }
    }).catch(() => {});

    return notif;
};
