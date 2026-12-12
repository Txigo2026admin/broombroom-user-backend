const { Op } = require('sequelize');
const Notification = require('../models/Notification');

let tableSynced = false;
async function ensureNotificationTable() {
    if (tableSynced) return;
    await Notification.sync();
    tableSynced = true;
}

function normalizePhone(rawPhone) {
    const trimmed = String(rawPhone || '').trim();
    if (!trimmed) return '';
    const digits = trimmed.replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

function formatNotification(n) {
    const plain = typeof n.toJSON === 'function' ? n.toJSON() : { ...n };
    const desc = String(plain.description || plain.message || '').trim();
    return {
        ...plain,
        message: desc,
        description: desc
    };
}

/**
 * Get notifications for app users or admin
 * GET /api/notifications?phone=...&email=...
 * GET /api/admin/notifications
 */
exports.getNotifications = async (req, res) => {
    try {
        await ensureNotificationTable();

        const includeAll = req.query.all === 'true' || req.baseUrl?.includes('/admin');
        if (includeAll && !req.query.phone && !req.query.email) {
            const notifications = await Notification.findAll({
                order: [['createdAt', 'DESC']]
            });
            return res.status(200).json({
                success: true,
                notifications: notifications.map(formatNotification)
            });
        }

        const rawPhone = String(req.query.phone || '').trim();
        const normPhone = normalizePhone(rawPhone);
        const email = String(req.query.email || '').trim().toLowerCase();

        const targetOr = [
            {
                [Op.and]: [
                    { [Op.or]: [{ targetPhone: null }, { targetPhone: '' }] },
                    { [Op.or]: [{ targetEmail: null }, { targetEmail: '' }] }
                ]
            }
        ];

        if (normPhone || rawPhone) {
            const phoneCandidates = Array.from(
                new Set([normPhone, rawPhone, normPhone ? `+91${normPhone}` : null, normPhone ? `91${normPhone}` : null].filter(Boolean))
            );
            targetOr.push({ targetPhone: { [Op.in]: phoneCandidates } });
        }

        if (email) {
            targetOr.push({ targetEmail: { [Op.iLike]: email } });
        }

        const now = new Date();
        const notifications = await Notification.findAll({
            where: {
                isActive: true,
                [Op.and]: [
                    { [Op.or]: targetOr },
                    { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] }
                ]
            },
            order: [['createdAt', 'DESC']]
        });

        return res.status(200).json({
            success: true,
            notifications: notifications.map(formatNotification)
        });
    } catch (error) {
        console.error('Get notifications error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch notifications'
        });
    }
};

/**
 * Create a new notification from Admin
 * POST /api/notifications & POST /api/admin/notifications
 */
exports.createNotification = async (req, res) => {
    try {
        await ensureNotificationTable();

        const rawDesc =
            req.body?.description ??
            req.body?.message ??
            req.body?.body ??
            req.body?.desc ??
            req.body?.content ??
            req.body?.text ??
            '';
        const message = String(rawDesc).trim();
        const title = String(req.body?.title || message || '').trim();

        if (!title) {
            return res.status(400).json({
                success: false,
                message: 'Notification title or description is required'
            });
        }

        const notification = await Notification.create({
            title,
            message: message === title && !req.body?.title ? '' : message,
            type: String(req.body?.type || 'general').trim(),
            targetPhone: req.body?.targetPhone ? String(req.body.targetPhone).trim() : null,
            targetEmail: req.body?.targetEmail ? String(req.body.targetEmail).trim().toLowerCase() : null,
            isActive: req.body?.isActive !== false,
            expiresAt: req.body?.expiresAt ? new Date(req.body.expiresAt) : null,
            createdBy: String(req.body?.createdBy || 'Admin').trim()
        });

        return res.status(201).json({
            success: true,
            message: 'Notification created successfully',
            notification: formatNotification(notification)
        });
    } catch (error) {
        console.error('Create notification error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to create notification'
        });
    }
};

/**
 * Update a notification (Admin)
 * PATCH/PUT /api/notifications/:id & /api/admin/notifications/:id
 */
exports.updateNotification = async (req, res) => {
    try {
        await ensureNotificationTable();
        const notification = await Notification.findByPk(req.params.id);
        if (!notification) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found'
            });
        }

        const updates = {};
        if (req.body?.title !== undefined) updates.title = String(req.body.title).trim();
        const incomingDesc =
            req.body?.description ??
            req.body?.message ??
            req.body?.body ??
            req.body?.desc ??
            req.body?.content ??
            req.body?.text;
        if (incomingDesc !== undefined) updates.message = String(incomingDesc).trim();
        if (req.body?.type !== undefined) updates.type = String(req.body.type).trim();
        if (req.body?.targetPhone !== undefined) {
            updates.targetPhone = req.body.targetPhone ? String(req.body.targetPhone).trim() : null;
        }
        if (req.body?.targetEmail !== undefined) {
            updates.targetEmail = req.body.targetEmail ? String(req.body.targetEmail).trim().toLowerCase() : null;
        }
        if (req.body?.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);
        if (req.body?.expiresAt !== undefined) {
            updates.expiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : null;
        }

        await notification.update(updates);
        return res.status(200).json({
            success: true,
            notification: formatNotification(notification)
        });
    } catch (error) {
        console.error('Update notification error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to update notification'
        });
    }
};

/**
 * Delete a notification (Admin)
 * DELETE /api/notifications/:id & /api/admin/notifications/:id
 */
exports.deleteNotification = async (req, res) => {
    try {
        await ensureNotificationTable();
        const deleted = await Notification.destroy({ where: { id: req.params.id } });
        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found'
            });
        }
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
