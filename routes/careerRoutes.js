const express = require('express');
const router = express.Router();
const {
    getCareerLeads,
    createCareerLead,
    getCareerLeadById,
    updateCareerLead,
    deleteCareerLead,
    uploadResume,
    downloadCareerResume,
} = require('../controllers/careerController');
const {
    getPublicJobs,
    getAdminJobs,
    createJob,
    updateJob,
    deleteJob,
} = require('../controllers/careerJobController');

// Job postings (Web Career Page & Admin CRUD) - mounted before /:id
router.get('/jobs', getPublicJobs);
router.get('/jobs/admin', getAdminJobs);
router.post('/jobs', createJob);
router.route('/jobs/:id')
    .put(updateJob)
    .patch(updateJob)
    .delete(deleteJob);

// Public route for candidates to submit applications & Admin to get list
router.route('/')
    .get(getCareerLeads)
    .post(uploadResume, createCareerLead);

// Download CV/resume (append ?inline=1 to preview in a browser tab)
router.get('/:id/resume', downloadCareerResume);

router.route('/:id')
    .get(getCareerLeadById)
    .patch(updateCareerLead)
    .put(updateCareerLead)
    .delete(deleteCareerLead);

router.route('/:id/status')
    .patch(updateCareerLead);

module.exports = router;