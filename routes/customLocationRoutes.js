const express = require('express');
const router = express.Router();
const {
    searchCustomLocations,
    getCustomLocations,
    getCustomLocationById,
    createCustomLocation,
    bulkCreateCustomLocations,
    updateCustomLocation,
    deleteCustomLocation
} = require('../controllers/customLocationController');

router.get('/search', searchCustomLocations);
router.post('/bulk', bulkCreateCustomLocations);

router.route('/')
    .get(getCustomLocations)
    .post(createCustomLocation);

router.route('/:id')
    .get(getCustomLocationById)
    .put(updateCustomLocation)
    .patch(updateCustomLocation)
    .delete(deleteCustomLocation);

module.exports = router;
