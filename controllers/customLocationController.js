const { Op } = require('sequelize');
const CustomLocation = require('../models/CustomLocation');
const redisService = require('../services/redisService');

function formatCustomLocation(loc) {
    return {
        id: loc.id,
        city: loc.city,
        district: loc.district || '',
        state: loc.state || '',
        country: loc.country || 'India',
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude),
        pincode: loc.pincode || '',
        displayName: loc.display_name || loc.displayName || loc.city
    };
}

function buildNormalizedName(city, displayName) {
    return String(city || displayName || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

function buildDisplayName({ city, district, state, country, displayName, display_name }) {
    if (displayName || display_name) return String(displayName || display_name).trim();
    const parts = [city, district, state, country || 'India']
        .map((p) => (p ? String(p).trim() : ''))
        .filter(Boolean);
    return [...new Set(parts)].join(', ');
}

async function invalidateMapCache() {
    try {
        await redisService.delPattern('bb:map:*');
    } catch (_) {}
}

// @desc    Search custom_locations
// @route   GET /api/custom-locations/search
// @access  Public
exports.searchCustomLocations = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const rawQuery = (req.query.q || req.query.query || req.query.pincode || '').trim();
        const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);

        if (!rawQuery) {
            return res.status(200).json({
                success: true,
                provider: 'custom',
                results: []
            });
        }

        const normalized = rawQuery.toLowerCase().replace(/\s+/g, ' ');
        const term = `%${normalized}%`;

        const locations = await CustomLocation.findAll({
            where: {
                status: { [Op.iLike]: 'Active' },
                [Op.or]: [
                    { normalized_name: { [Op.iLike]: term } },
                    { city: { [Op.iLike]: term } },
                    { district: { [Op.iLike]: term } },
                    { state: { [Op.iLike]: term } },
                    { display_name: { [Op.iLike]: term } },
                    { pincode: { [Op.iLike]: term } }
                ]
            },
            order: [['city', 'ASC']],
            limit
        });

        return res.status(200).json({
            success: true,
            provider: 'custom',
            results: locations.map(formatCustomLocation)
        });
    } catch (error) {
        console.error('[CustomLocation] Search error:', error);
        return res.status(500).json({
            success: false,
            provider: 'custom',
            message: error.message,
            results: []
        });
    }
};

// @desc    Get all custom locations
// @route   GET /api/custom-locations
// @access  Public
exports.getCustomLocations = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const { status, search, page, limit } = req.query;
        const where = {};

        if (status && status !== 'all' && status !== 'All') {
            where.status = { [Op.iLike]: status.trim() };
        }
        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            where[Op.or] = [
                { city: { [Op.iLike]: term } },
                { district: { [Op.iLike]: term } },
                { state: { [Op.iLike]: term } },
                { display_name: { [Op.iLike]: term } },
                { pincode: { [Op.iLike]: term } }
            ];
        }

        const queryOptions = {
            where,
            order: [['created_at', 'DESC']]
        };

        if (limit) {
            const parsedLimit = parseInt(limit, 10);
            if (!isNaN(parsedLimit) && parsedLimit > 0) {
                queryOptions.limit = parsedLimit;
                if (page) {
                    const parsedPage = parseInt(page, 10);
                    if (!isNaN(parsedPage) && parsedPage > 1) {
                        queryOptions.offset = (parsedPage - 1) * parsedLimit;
                    }
                }
            }
        }

        const locations = await CustomLocation.findAll(queryOptions);

        return res.status(200).json({
            success: true,
            provider: 'custom',
            results: locations.map(formatCustomLocation)
        });
    } catch (error) {
        console.error('[CustomLocation] List error:', error);
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// @desc    Get single custom location by ID
// @route   GET /api/custom-locations/:id
// @access  Public
exports.getCustomLocationById = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const location = await CustomLocation.findByPk(req.params.id);
        if (!location) {
            return res.status(404).json({
                success: false,
                message: 'Custom location not found'
            });
        }
        return res.status(200).json({
            success: true,
            provider: 'custom',
            result: formatCustomLocation(location)
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// @desc    Create a new custom location
// @route   POST /api/custom-locations
// @access  Public / Admin
exports.createCustomLocation = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const body = req.body || {};
        const city = body.city ? String(body.city).trim() : '';
        const lat = Number(body.latitude ?? body.lat);
        const lng = Number(body.longitude ?? body.lon ?? body.lng);

        if (!city) {
            return res.status(400).json({ success: false, message: 'city is required' });
        }
        if (isNaN(lat) || isNaN(lng)) {
            return res.status(400).json({ success: false, message: 'Valid latitude and longitude are required' });
        }

        const display_name = buildDisplayName(body);
        const normalized_name = buildNormalizedName(body.normalized_name || city, display_name);

        const location = await CustomLocation.create({
            city,
            district: body.district ? String(body.district).trim() : null,
            state: body.state ? String(body.state).trim() : null,
            country: body.country ? String(body.country).trim() : 'India',
            latitude: lat,
            longitude: lng,
            pincode: body.pincode ? String(body.pincode).trim() : null,
            normalized_name,
            display_name,
            status: body.status || 'Active'
        });

        await invalidateMapCache();

        return res.status(201).json({
            success: true,
            provider: 'custom',
            results: [formatCustomLocation(location)]
        });
    } catch (error) {
        console.error('[CustomLocation] Create error:', error);
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// @desc    Bulk create custom locations
// @route   POST /api/custom-locations/bulk
// @access  Public / Admin
exports.bulkCreateCustomLocations = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const items = Array.isArray(req.body) ? req.body : req.body?.locations;
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Provide a non-empty array of locations'
            });
        }

        const records = [];
        for (const item of items) {
            const city = item.city ? String(item.city).trim() : '';
            const lat = Number(item.latitude ?? item.lat);
            const lng = Number(item.longitude ?? item.lon ?? item.lng);
            if (!city || isNaN(lat) || isNaN(lng)) continue;

            const display_name = buildDisplayName(item);
            const normalized_name = buildNormalizedName(item.normalized_name || city, display_name);
            records.push({
                city,
                district: item.district ? String(item.district).trim() : null,
                state: item.state ? String(item.state).trim() : null,
                country: item.country ? String(item.country).trim() : 'India',
                latitude: lat,
                longitude: lng,
                pincode: item.pincode ? String(item.pincode).trim() : null,
                normalized_name,
                display_name,
                status: item.status || 'Active'
            });
        }

        if (records.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid location records found'
            });
        }

        const created = await CustomLocation.bulkCreate(records, { returning: true });
        await invalidateMapCache();

        return res.status(201).json({
            success: true,
            provider: 'custom',
            results: created.map(formatCustomLocation)
        });
    } catch (error) {
        console.error('[CustomLocation] Bulk create error:', error);
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// @desc    Update custom location
// @route   PUT /api/custom-locations/:id
// @access  Public / Admin
exports.updateCustomLocation = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const location = await CustomLocation.findByPk(req.params.id);
        if (!location) {
            return res.status(404).json({
                success: false,
                message: 'Custom location not found'
            });
        }

        const updates = {};
        const body = req.body || {};
        if (body.city !== undefined) updates.city = String(body.city).trim();
        if (body.district !== undefined) updates.district = body.district ? String(body.district).trim() : null;
        if (body.state !== undefined) updates.state = body.state ? String(body.state).trim() : null;
        if (body.country !== undefined) updates.country = String(body.country).trim();
        if (body.latitude !== undefined || body.lat !== undefined) {
            const lat = Number(body.latitude ?? body.lat);
            if (!isNaN(lat)) updates.latitude = lat;
        }
        if (body.longitude !== undefined || body.lon !== undefined || body.lng !== undefined) {
            const lng = Number(body.longitude ?? body.lon ?? body.lng);
            if (!isNaN(lng)) updates.longitude = lng;
        }
        if (body.pincode !== undefined) updates.pincode = body.pincode ? String(body.pincode).trim() : null;
        if (body.displayName !== undefined || body.display_name !== undefined) {
            updates.display_name = String(body.displayName || body.display_name).trim();
        }
        if (body.normalized_name !== undefined || updates.city !== undefined) {
            updates.normalized_name = buildNormalizedName(
                body.normalized_name || updates.city || location.city,
                updates.display_name || location.display_name
            );
        }
        if (body.status !== undefined) updates.status = body.status;

        await location.update(updates);
        await invalidateMapCache();

        return res.status(200).json({
            success: true,
            provider: 'custom',
            results: [formatCustomLocation(location)]
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};

// @desc    Delete custom location
// @route   DELETE /api/custom-locations/:id
// @access  Public / Admin
exports.deleteCustomLocation = async (req, res) => {
    try {
        await CustomLocation.ensureTable();
        const deleted = await CustomLocation.destroy({
            where: { id: req.params.id }
        });
        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: 'Custom location not found'
            });
        }
        await invalidateMapCache();
        return res.status(200).json({
            success: true,
            message: 'Custom location deleted successfully'
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
