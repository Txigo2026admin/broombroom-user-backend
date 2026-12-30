const { Op } = require('sequelize');
const Notification = require('../models/Notification');
const NotificationReceipt = require('../models/NotificationReceipt');
const User = require('../models/User');
const pushNotificationService = require('../services/pushNotificationService');

let _tableSynced = false;

async function ensureTable() {
    if (_tableSynced) return;
    await Notification.sync();
    await NotificationReceipt.sync();
    _tableSynced = true;
}

function normalizePhoneDigits(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

function formatNotification(n, receipts = []) {
    const plain = typeof n.toJSON === 'function' ? n.toJSON() : { ...n };
    const msg = (plain.message || '').toString().trim();
    const formattedActions = Array.isArray(receipts)
        ? receipts.map((r) => {
              const rp = typeof r.toJSON === 'function' ? r.toJSON() : { ...r };
              return {
                  id: rp.id,
                  userId: rp.userId || null,
                  userName: rp.userName || null,
                  userPhone: rp.userPhone,
                  action: rp.action || 'SEEN',
                  seenAt: rp.seenAt || rp.createdAt || null,
                  clickedAt: rp.clickedAt || null,
                  lastActionAt: rp.lastActionAt || rp.updatedAt || rp.createdAt,
                  actionCount: rp.actionCount || 1,
              };
          })
        : [];
    const seenCount = formattedActions.length;
    const clickedCount = formattedActions.filter(
        (a) => Boolean(a.clickedAt) || ['CLICKED', 'OPENED'].includes(String(a.action || '').toUpperCase())
    ).length;

    return {
        ...plain,
        _id: plain.id,
        description: msg,
        message: msg,
        targetType:
            (plain.targetPhone || plain.targetEmail) ? 'user' : 'all',
        seenCount,
        clickedCount,
        actions: formattedActions,
    };
}

// @desc    Get active notifications for authenticated customer
// @route   GET /api/notifications
exports.getNotifications = async (req, res) => {
    try {
        await ensureTable();

        // Get customer identity from verified JWT
        const user = await User.findByPk(req.user.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Customer not found'
            });
        }

        const phone = normalizePhoneDigits(user.phone || user.mobile || '');
        const email = String(user.email || '').trim().toLowerCase();

        const targetFilters = [
            {
                [Op.and]: [
                    {
                        [Op.or]: [
                            { targetPhone: null },
                            { targetPhone: '' }
                        ]
                    },
                    {
                        [Op.or]: [
                            { targetEmail: null },
                            { targetEmail: '' }
                        ]
                    }
                ]
            }
        ];

        if (phone.length >= 7) {
            targetFilters.push({
                targetPhone: { [Op.like]: `%${phone}` }
            });
        }

        if (email && email.includes('@')) {
            targetFilters.push({
                targetEmail: { [Op.iLike]: email }
            });
        }

        const rows = await Notification.findAll({
            where: {
                isActive: true,
                [Op.and]: [
                    { [Op.or]: targetFilters },
                    {
                        [Op.or]: [
                            { expiresAt: null },
                            { expiresAt: { [Op.gt]: new Date() } }
                        ]
                    }
                ]
            },
            order: [['createdAt', 'DESC']]
        });

        const notifications = rows.map(formatNotification);

        return res.status(200).json({
            success: true,
            notifications,
            data: notifications
        });

    } catch (error) {
        console.error('Get notifications error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to fetch notifications'
        });
    }
};

// @desc    Get all notifications for Admin Panel (with user seen/action receipts)
// @route   GET /api/notifications/admin  |  GET /api/admin/notifications
exports.getAllNotificationsAdmin = async (req, res) => {
    try {
        await ensureTable();

        const [rows, allReceipts] = await Promise.all([
            Notification.findAll({
                order: [['createdAt', 'DESC']]
            }),
            NotificationReceipt.findAll({
                order: [['lastActionAt', 'DESC']]
            })
        ]);

        const receiptsByNotif = new Map();
        for (const r of allReceipts) {
            const key = String(r.notificationId);
            if (!receiptsByNotif.has(key)) receiptsByNotif.set(key, []);
            receiptsByNotif.get(key).push(r);
        }

        const notifications = rows.map((n) =>
            formatNotification(n, receiptsByNotif.get(String(n.id)) || [])
        );

        return res.status(200).json({
            success: true,
            notifications,
            data: notifications
        });
    } catch (error) {
        console.error('Admin get notifications error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to fetch notifications'
        });
    }
};

// @desc    Track customer seen / click action on in-app notification
// @route   POST /api/notifications/track  |  POST /api/notifications/:id/action
exports.trackNotificationAction = async (req, res) => {
    try {
        await ensureTable();
        const user = await User.findByPk(req.user.id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'Customer not found' });
        }

        const rawIds = [];
        if (req.params?.id) rawIds.push(req.params.id);
        if (req.body?.notificationId) rawIds.push(req.body.notificationId);
        if (Array.isArray(req.body?.notificationIds)) {
            rawIds.push(...req.body.notificationIds);
        }

        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const notificationIds = Array.from(
            new Set(rawIds.map((id) => String(id || '').trim()).filter((id) => uuidRegex.test(id)))
        );

        if (notificationIds.length === 0) {
            return res.status(200).json({ success: true, tracked: 0 });
        }

        const actionUpper = String(req.body?.action || 'SEEN').trim().toUpperCase();
        const isClick = actionUpper === 'CLICKED' || actionUpper === 'OPENED';
        const userPhone = normalizePhoneDigits(user.phone || user.mobile || '') || String(user.id);
        const userName = (user.name || '').trim() || null;
        const now = new Date();

        let tracked = 0;
        for (const notifId of notificationIds) {
            const existing = await NotificationReceipt.findOne({
                where: { notificationId: notifId, userPhone },
            });

            if (existing) {
                const updates = {
                    lastActionAt: now,
                    actionCount: (existing.actionCount || 1) + 1,
                };
                if (userName && !existing.userName) updates.userName = userName;
                if (user.id && !existing.userId) updates.userId = user.id;
                if (!existing.seenAt) updates.seenAt = now;
                if (isClick) {
                    updates.action = actionUpper;
                    updates.clickedAt = existing.clickedAt || now;
                }
                await existing.update(updates);
            } else {
                await NotificationReceipt.create({
                    notificationId: notifId,
                    userId: user.id || null,
                    userName,
                    userPhone,
                    action: isClick ? actionUpper : 'SEEN',
                    seenAt: now,
                    clickedAt: isClick ? now : null,
                    lastActionAt: now,
                    actionCount: 1,
                });
            }
            tracked++;
        }

        return res.status(200).json({ success: true, tracked });
    } catch (error) {
        console.error('Track notification action error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to track notification activity',
        });
    }
};

// @desc    Get user actions/seen receipts for a specific notification (Admin)
// @route   GET /api/admin/notifications/:id/actions  |  GET /api/notifications/:id/actions
exports.getNotificationActionsAdmin = async (req, res) => {
    try {
        await ensureTable();
        const rows = await NotificationReceipt.findAll({
            where: { notificationId: req.params.id },
            order: [['lastActionAt', 'DESC']],
        });
        const actions = rows.map((r) => {
            const rp = typeof r.toJSON === 'function' ? r.toJSON() : { ...r };
            return {
                id: rp.id,
                userId: rp.userId || null,
                userName: rp.userName || null,
                userPhone: rp.userPhone,
                action: rp.action || 'SEEN',
                seenAt: rp.seenAt || rp.createdAt || null,
                clickedAt: rp.clickedAt || null,
                lastActionAt: rp.lastActionAt || rp.updatedAt || rp.createdAt,
                actionCount: rp.actionCount || 1,
            };
        });
        return res.status(200).json({ success: true, count: actions.length, actions });
    } catch (error) {
        console.error('Get notification actions error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch notification actions',
        });
    }
};

// @desc    Create a notification from Admin Panel
// @route   POST /api/notifications
exports.createNotification = async (req, res) => {
    try {
        await ensureTable();

        const body = req.body || {};

        const title = String(body.title || '').trim();

        const msg = String(
            body.description ??
            body.message ??
            body.body ??
            body.content ??
            ''
        ).trim();

        if (!title && !msg) {
            return res.status(400).json({
                success: false,
                message: 'Notification title or message is required'
            });
        }

        const rawTargetType = String(body.targetType || '').toLowerCase();
        const isAllTarget =
            rawTargetType === 'all' || rawTargetType === 'all_users';

        const targetPhone =
            !isAllTarget && body.targetPhone
                ? String(body.targetPhone).trim()
                : null;

        const targetEmail =
            !isAllTarget && body.targetEmail
                ? String(body.targetEmail).trim().toLowerCase()
                : null;

        const created = await Notification.create({
            title: title || msg,
            message: msg,
            type: String(body.type || 'general').trim(),
            targetPhone,
            targetEmail,
            isActive:
                body.isActive !== undefined
                    ? Boolean(body.isActive)
                    : true,
            expiresAt: body.expiresAt
                ? new Date(body.expiresAt)
                : null,
            createdBy: String(body.createdBy || 'Admin')
        });

        // Dispatch push notification to the intended customers.
        pushNotificationService.sendPushToTarget({
            phone: targetPhone,
            email: targetEmail,
            title: created.title,
            body: created.message,
            data: {
                notificationId: created.id,
                type: created.type || 'general',
                screen: body.screen || created.type || 'general',
                bookingId: body.bookingId || ''
            }
        }).catch(error => {
            console.error('Push notification dispatch error:', error);
        });

        const formatted = formatNotification(created);

        return res.status(201).json({
            success: true,
            notification: formatted,
            data: formatted
        });
    } catch (error) {
        console.error('Create notification error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to create notification'
        });
    }
};

// @desc    Update a notification from Admin Panel
// @route   PUT/PATCH /api/notifications/:id
exports.updateNotification = async (req, res) => {
    try {
        await ensureTable();

        const notification = await Notification.findByPk(req.params.id);

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found'
            });
        }

        const body = req.body || {};
        const updates = {};

        if (body.title !== undefined) {
            updates.title = String(body.title).trim();
        }

        if (
            body.description !== undefined ||
            body.message !== undefined ||
            body.body !== undefined
        ) {
            updates.message = String(
                body.description ??
                body.message ??
                body.body ??
                ''
            ).trim();
        }

        if (body.type !== undefined) {
            updates.type = String(body.type).trim();
        }

        if (String(body.targetType || '').toLowerCase() === 'all') {
            updates.targetPhone = null;
            updates.targetEmail = null;
        } else {
            if (body.targetPhone !== undefined) {
                updates.targetPhone = body.targetPhone
                    ? String(body.targetPhone).trim()
                    : null;
            }

            if (body.targetEmail !== undefined) {
                updates.targetEmail = body.targetEmail
                    ? String(body.targetEmail).trim().toLowerCase()
                    : null;
            }
        }

        if (body.isActive !== undefined) {
            updates.isActive = Boolean(body.isActive);
        }

        if (body.expiresAt !== undefined) {
            updates.expiresAt = body.expiresAt
                ? new Date(body.expiresAt)
                : null;
        }

        await notification.update(updates);

        const formatted = formatNotification(notification);

        return res.status(200).json({
            success: true,
            notification: formatted,
            data: formatted
        });
    } catch (error) {
        console.error('Update notification error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to update notification'
        });
    }
};

// @desc    Delete a notification from Admin Panel
// @route   DELETE /api/notifications/:id
exports.deleteNotification = async (req, res) => {
    try {
        await ensureTable();

        const notification = await Notification.findByPk(req.params.id);

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found'
            });
        }

        await notification.destroy();

        return res.status(200).json({
            success: true,
            message: 'Notification deleted'
        });
    } catch (error) {
        console.error('Delete notification error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to delete notification'
        });
    }
};

// @desc    Register authenticated customer's FCM token
// @route   POST /api/notifications/register-token
exports.registerDeviceToken = async (req, res) => {
    try {
        const token = String(req.body?.token || '').trim();

        if (!token) {
            return res.status(400).json({
                success: false,
                message: 'Device token is required'
            });
        }

        // Get customer ID from verified JWT, not request body.
        const user = await User.findByPk(req.user.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'Customer not found'
            });
        }

        const saved = await pushNotificationService.registerToken({
            token,
            userId: user.id,
            phone: user.phone,
            email: user.email || '',
            platform: req.body?.platform || 'android'
        });

        return res.status(200).json({
            success: true,
            id: saved.id,
            message: 'Device token registered successfully'
        });
    } catch (error) {
        console.error('Register device token error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to register device token'
        });
    }
};

// @desc    Unregister authenticated customer's FCM token
// @route   POST /api/notifications/unregister-token
exports.unregisterDeviceToken = async (req, res) => {
    try {
        const token = String(req.body?.token || '').trim();

        if (!token) {
            return res.status(400).json({
                success: false,
                message: 'Device token is required'
            });
        }

        await pushNotificationService.unregisterToken(
            token,
            req.user.id
        );

        return res.status(200).json({
            success: true,
            message: 'Device token unregistered successfully'
        });
    } catch (error) {
        console.error('Unregister device token error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to unregister device token'
        });
    }
};