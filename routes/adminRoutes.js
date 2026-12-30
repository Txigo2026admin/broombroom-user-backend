const express = require('express');
const router = express.Router();
const {
    adminLogin,
    setup2FA,
    verifyAndEnable2FA,
    disable2FA,
    changePassword,
    getAdminProfile
} = require('../controllers/adminAuthController');

const { protectAdmin } = require('../middleware/adminAuthMiddleware');
const { adminLoginRateLimiter } = require('../middleware/rateLimiter');

const {
    getAllBookingsAdmin,
    getBookingDetailsAdmin,
    createBookingAdmin,
    updateBookingAdmin,
    deleteBookingAdmin,
    allocatePilotAdmin
} = require('../controllers/adminBookingController');
const {
    getReviews,
    updateReviewAdmin,
    deleteReviewAdmin
} = require('../controllers/reviewController');
const {
    getAllNotificationsAdmin,
    createNotification,
    updateNotification,
    deleteNotification,
    getNotificationActionsAdmin
} = require('../controllers/notificationController');
const {
    getAllPackagesAdmin,
    createPackage,
    updatePackage,
    deletePackage
} = require('../controllers/packageController');

// Public route with rate limiting & brute-force lockout
router.post('/login', adminLoginRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 15 }), adminLogin);

// Admin Booking Management Endpoints (Returns all details from bookings table)
router.get('/bookings', getAllBookingsAdmin);
router.get('/bookings/:id', getBookingDetailsAdmin);
router.post('/bookings', createBookingAdmin);
router.patch('/bookings/:id', updateBookingAdmin);
router.put('/bookings/:id', updateBookingAdmin);
router.delete('/bookings/:id', deleteBookingAdmin);
router.post('/bookings/:id/allocate-pilot', allocatePilotAdmin);

// Admin Review Management Endpoints
router.get('/reviews', getReviews);
router.patch('/reviews/:id', updateReviewAdmin);
router.put('/reviews/:id', updateReviewAdmin);
router.delete('/reviews/:id', deleteReviewAdmin);

// Admin Notification Management Endpoints
router.get('/notifications', getAllNotificationsAdmin);
router.get('/notifications/:id/actions', getNotificationActionsAdmin);
router.post('/notifications', createNotification);
router.patch('/notifications/:id', updateNotification);
router.put('/notifications/:id', updateNotification);
router.delete('/notifications/:id', deleteNotification);

// Admin Banner Package Management Endpoints
router.get('/packages', getAllPackagesAdmin);
router.post('/packages', createPackage);
router.patch('/packages/:id', updatePackage);
router.put('/packages/:id', updatePackage);
router.delete('/packages/:id', deletePackage);

// Protected routes (requires valid admin JWT)
router.get('/me', protectAdmin, getAdminProfile);
router.post('/change-password', protectAdmin, changePassword);
router.post('/2fa/setup', protectAdmin, setup2FA);
router.post('/2fa/verify', protectAdmin, verifyAndEnable2FA);
router.post('/2fa/disable', protectAdmin, disable2FA);

module.exports = router;
