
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

// Customer app endpoints
router.get('/', getNotifications);

// JWT authentication required for FCM token management
router.post('/register-token', protect, registerDeviceToken);
router.post('/unregister-token', protect, unregisterDeviceToken);

// Admin notification endpoints
router.get('/admin', getAllNotificationsAdmin);
router.post('/', createNotification);
router.put('/:id', updateNotification);
router.patch('/:id', updateNotification);
router.delete('/:id', deleteNotification);

module.exports = router;
