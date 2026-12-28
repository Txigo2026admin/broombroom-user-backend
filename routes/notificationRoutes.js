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

// User app endpoints
router.get('/', getNotifications);
router.post('/register-token', registerDeviceToken);
router.post('/unregister-token', unregisterDeviceToken);

// Admin endpoints
router.get('/admin', getAllNotificationsAdmin);
router.post('/', createNotification);
router.put('/:id', updateNotification);
router.patch('/:id', updateNotification);
router.delete('/:id', deleteNotification);

module.exports = router;
