const { Op } = require('sequelize');
const Notification = require('../models/Notification');
const pushNotificationService = require('../services/pushNotificationService');

let _tableSynced = false;
async function ensureTable() {
    if (_tableSynced) return;
    await Notification.sync();
    _tableSynced = true;
}

function normalizePhoneDigits(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

function formatNotification(n) {
    const plain = typeof n.toJSON === 'function' ? n.toJSON() : { ...n };
    const msg = (plain.message || '').toString().trim();
    return {
        ...plain,
        _id: plain.id,
        description: msg,
        message: msg,
        targetType:
            (plain.targetPhone || plain.targetEmail) ? 'user' : 'all'
    };
}

// @desc    Get active notifications for User App (optionally filtered by phone/email)
// @route   GET /api/notifications
exports.getNotifications = async (req, res) => {
    try {
        await ensureTable();
        const phone = normalizePhoneDigits(req.query.phone || req.query.mobile || '');
        const email = String(req.query.email || '').trim().toLowerCase();

        // Broadcast notifications have neither targetPhone nor targetEmail set
        const targetFilters = [
            {
                [Op.and]: [
                    { [Op.or]: [{ targetPhone: null }, { targetPhone: '' }] },
                    { [Op.or]: [{ targetEmail: null }, { targetEmail: '' }] }
                ]
            }
        ];
        if (phone.length >= 7) {
            targetFilters.push({ targetPhone: { [Op.like]: `%${phone}` } });
        }
        if (email && email.includes('@')) {
            targetFilters.push({ targetEmail: { [Op.iLike]: email } });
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

// @desc    Get all notifications for Admin Panel
// @route   GET /api/notifications/admin  |  GET /api/admin/notifications
exports.getAllNotificationsAdmin = async (req, res) => {
    try {
        await ensureTable();
        const rows = await Notification.findAll({
            order: [['createdAt', 'DESC']]
        });
        const notifications = rows.map(formatNotification);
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

// @desc    Create a notification from Admin Panel
// @route   POST /api/notifications  |  POST /api/admin/notifications
exports.createNotification = async (req, res) => {
    try {
        await ensureTable();
        const body = req.body || {};
        const title = String(body.title || '').trim();
        const msg = String(
            body.description ?? body.message ?? body.body ?? body.content ?? ''
        ).trim();

        if (!title && !msg) {
            return res.status(400).json({
                success: false,
                message: 'Notification title or message is required'
            });
        }

        const isAllTarget = String(body.targetType || '').toLowerCase() === 'all';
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
            isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
            expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
            createdBy: String(body.createdBy || 'Admin')
        });

        // Dispatch real-time push notification (App open / minimized / closed / lock screen)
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
        }).catch(() => {});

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
// @route   PUT/PATCH /api/notifications/:id  |  PUT/PATCH /api/admin/notifications/:id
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
        if (body.title !== undefined) updates.title = String(body.title).trim();
        if (
            body.description !== undefined ||
            body.message !== undefined ||
            body.body !== undefined
        ) {
            updates.message = String(
                body.description ?? body.message ?? body.body ?? ''
            ).trim();
        }
        if (body.type !== undefined) updates.type = String(body.type).trim();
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
        if (body.isActive !== undefined) updates.isActive = Boolean(body.isActive);
        if (body.expiresAt !== undefined) {
            updates.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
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
// @route   DELETE /api/notifications/:id  |  DELETE /api/admin/notifications/:id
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

// @desc    Register device FCM token for push notifications
// @route   POST /api/notifications/register-token
exports.registerDeviceToken = async (req, res) => {
    try {
        const body = req.body || {};
        const token = String(body.token || '').trim();
        if (!token) {
            return res.status(400).json({
                success: false,
                message: 'Device token is required'
            });
        }
        const saved = await pushNotificationService.registerToken({
            token,
            phone: body.phone || body.mobile || '',
            email: body.email || '',
            userId: body.userId || '',
            platform: body.platform || 'android'
        });
        return res.status(200).json({
            success: true,
            id: saved.id
        });
    } catch (error) {
        console.error('Register device token error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to register device token'
        });
    }
};

// @desc    Unregister device FCM token on logout
// @route   POST /api/notifications/unregister-token
exports.unregisterDeviceToken = async (req, res) => {
    try {
        const token = String(req.body?.token || '').trim();
        if (token) {
            await pushNotificationService.unregisterToken(token);
        }
        return res.status(200).json({ success: true });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Failed to unregister device token'
        });
    }
};
