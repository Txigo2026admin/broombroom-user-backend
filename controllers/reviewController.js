const Review = require('../models/Review');
const User = require('../models/User');

let tableSynced = false;
async function ensureReviewTable() {
    if (tableSynced) return;
    await Review.sync();
    tableSynced = true;
}

/**
 * Submit a new customer experience review
 * POST /api/reviews
 */
exports.createReview = async (req, res) => {
    try {
        await ensureReviewTable();

        const rawRating = Number(req.body?.rating);
        if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
            return res.status(400).json({
                success: false,
                message: 'Rating must be between 1 and 5'
            });
        }

        let customerName = String(req.body?.customerName || '').trim();
        let customerMobile = req.body?.customerMobile ? String(req.body.customerMobile).trim() : null;
        let customerEmail = req.body?.customerEmail ? String(req.body.customerEmail).trim() : null;

        if (req.user?.id) {
            const user = await User.findByPk(req.user.id).catch(() => null);
            if (user) {
                if (!customerName && user.name) customerName = user.name;
                if (!customerMobile && user.phone) customerMobile = user.phone;
                if (!customerEmail && user.email) customerEmail = user.email;
            }
        }

        const tags = Array.isArray(req.body?.tags)
            ? req.body.tags.map((t) => String(t).trim()).filter(Boolean)
            : [];

        const review = await Review.create({
            customerName: customerName || 'App User',
            customerMobile,
            customerEmail,
            bookingId: req.body?.bookingId ? String(req.body.bookingId).trim() : null,
            rating: Math.round(rawRating),
            tags,
            comment: req.body?.comment ? String(req.body.comment).trim() : '',
            source: req.body?.source ? String(req.body.source).trim() : 'BroomBoom App',
            status: 'Published'
        });

        return res.status(201).json({
            success: true,
            message: 'Thank you for your review!',
            review
        });
    } catch (error) {
        console.error('Create review error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to submit review'
        });
    }
};

/**
 * Get all reviews for Admin / Dashboard
 * GET /api/reviews & GET /api/admin/reviews
 */
exports.getReviews = async (req, res) => {
    try {
        await ensureReviewTable();

        const reviews = await Review.findAll({
            order: [['createdAt', 'DESC']]
        });

        const totalReviews = reviews.length;
        const averageRating = totalReviews > 0
            ? Number((reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / totalReviews).toFixed(2))
            : 0;

        return res.status(200).json({
            success: true,
            totalReviews,
            averageRating,
            reviews
        });
    } catch (error) {
        console.error('Get reviews error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch reviews'
        });
    }
};

/**
 * Update review status or adminReply
 * PATCH/PUT /api/admin/reviews/:id
 */
exports.updateReviewAdmin = async (req, res) => {
    try {
        await ensureReviewTable();
        const review = await Review.findByPk(req.params.id);
        if (!review) {
            return res.status(404).json({
                success: false,
                message: 'Review not found'
            });
        }

        if (req.body?.status !== undefined) {
            review.status = String(req.body.status);
        }
        if (req.body?.adminReply !== undefined) {
            review.adminReply = String(req.body.adminReply);
        }
        await review.save();

        return res.status(200).json({
            success: true,
            review
        });
    } catch (error) {
        console.error('Update review error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to update review'
        });
    }
};

/**
 * Delete a review
 * DELETE /api/admin/reviews/:id
 */
exports.deleteReviewAdmin = async (req, res) => {
    try {
        await ensureReviewTable();
        const review = await Review.findByPk(req.params.id);
        if (!review) {
            return res.status(404).json({
                success: false,
                message: 'Review not found'
            });
        }

        await review.destroy();
        return res.status(200).json({
            success: true,
            message: 'Review deleted'
        });
    } catch (error) {
        console.error('Delete review error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to delete review'
        });
    }
};
