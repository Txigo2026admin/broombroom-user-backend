const express = require('express');
const router = express.Router();
const {
    getPackages,
    getAllPackagesAdmin,
    getPackageById,
    createPackage,
    updatePackage,
    deletePackage
} = require('../controllers/packageController');

// User app public endpoint (active packages)
router.get('/', getPackages);

// Admin endpoints
router.get('/admin', getAllPackagesAdmin);
router.get('/:id', getPackageById);
router.post('/', createPackage);
router.put('/:id', updatePackage);
router.patch('/:id', updatePackage);
router.delete('/:id', deletePackage);

module.exports = router;
