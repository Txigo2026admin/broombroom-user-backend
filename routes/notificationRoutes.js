const express = require('express');
const router = express.Router();

const {
    getNotifications,
    getAllNotificationsAdmin,
    createNotification,
    updateNotification,
    deleteNotification,
    registerDeviceToken,
    unregisterDeviceToken
} = require('../controllers/notificationController');

const { protect } = require('../middleware/authMiddleware');
const { protectAdmin } = require('../middleware/adminAuthMiddleware');

// Customer app endpoints
router.get('/', protect, getNotifications);

// Customer FCM token management
router.post('/register-token', protect, registerDeviceToken);
router.post('/unregister-token', protect, unregisterDeviceToken);

// Admin notification endpoints
router.get('/admin', protectAdmin, getAllNotificationsAdmin);
router.post('/', protectAdmin, createNotification);
router.put('/:id', protectAdmin, updateNotification);
router.patch('/:id', protectAdmin, updateNotification);
router.delete('/:id', protectAdmin, deleteNotification);

module.exports = router;