const BannerPackage = require('../models/BannerPackage');
const GlobalSetting = require('../models/GlobalSetting');

let _tableSynced = false;
async function ensureTable() {
    if (_tableSynced) return;
    await BannerPackage.sync({ alter: false });
    await BannerPackage.sequelize
        .query(
            `ALTER TABLE banner_packages ADD COLUMN IF NOT EXISTS exclusions JSONB NOT NULL DEFAULT '[]'::jsonb;`
        )
        .catch(() => {});
    await BannerPackage.sequelize
        .query(
            `ALTER TABLE banner_packages ADD COLUMN IF NOT EXISTS "vehicleIncludedKms" JSONB NOT NULL DEFAULT '{}'::jsonb;`
        )
        .catch(() => {});
    await BannerPackage.sequelize
        .query(
            `ALTER TABLE banner_packages ADD COLUMN IF NOT EXISTS "vehicleExtraKmRates" JSONB NOT NULL DEFAULT '{}'::jsonb;`
        )
        .catch(() => {});
    await BannerPackage.sequelize
        .query(
            `ALTER TABLE banner_packages ADD COLUMN IF NOT EXISTS "vehicleAdvanceValues" JSONB NOT NULL DEFAULT '{}'::jsonb;`
        )
        .catch(() => {});
    _tableSynced = true;
}

const DEFAULT_PACKAGES = [
    {
        title: 'CHARDHAM CAB PACKAGES',
        subtitle: 'Sacred Himalayan Yatra Cabs',
        badge: 'YATRA SPECIAL',
        imageUrl: 'assets/images/chardham_banner.png',
        defaultFromCity: 'Haridwar',
        popularFromCities: ['Haridwar', 'Rishikesh', 'Dehradun', 'Delhi'],
        defaultToCity: 'Yamunotri',
        state: 'Uttarakhand',
        serviceType: 'Outstation roundtrip',
        durationDays: 3,
        includedKms: 450,
        advanceType: 'Percentage',
        advanceValue: 20,
        optionLabel: 'NUMBER OF DHAMS',
        itineraryLabel: 'ITINERARY',
        vehiclePrices: {
            Sedan: 10500,
            SUV: 14500,
            'SUV+': 17500,
            '13 Seater Traveller': 26500,
            '17 Seater Traveller': 31500,
            '24 Seater Traveller': 39500
        },
        options: [
            {
                name: '1 DHAM',
                itineraries: ['Yamunotri', 'Gangotri', 'Kedarnath', 'Badrinath'],
                durationDays: 3,
                includedKms: 450,
                vehiclePrices: {
                    Sedan: 10500,
                    SUV: 14500,
                    'SUV+': 17500,
                    '13 Seater Traveller': 26500,
                    '17 Seater Traveller': 31500,
                    '24 Seater Traveller': 39500
                }
            },
            {
                name: '2 DHAMS',
                itineraries: ['Kedarnath - Badrinath', 'Yamunotri - Gangotri'],
                durationDays: 5,
                includedKms: 850,
                vehiclePrices: {
                    Sedan: 17500,
                    SUV: 23500,
                    'SUV+': 28500,
                    '13 Seater Traveller': 42500,
                    '17 Seater Traveller': 49500,
                    '24 Seater Traveller': 62000
                }
            },
            {
                name: '4 DHAMS',
                itineraries: ['Yamunotri - Gangotri - Kedarnath - Badrinath (Complete Yatra)'],
                durationDays: 10,
                includedKms: 1650,
                vehiclePrices: {
                    Sedan: 34000,
                    SUV: 44000,
                    'SUV+': 54000,
                    '13 Seater Traveller': 78000,
                    '17 Seater Traveller': 92000,
                    '24 Seater Traveller': 115000
                }
            }
        ],
        allowedCategories: [],
        inclusions: [
            'Fuel & Driver Allowance Included',
            'Experienced Hill-Route Chauffeur',
            'Pickup & Drop Assistance',
            '24x7 Trip Support'
        ],
        description: 'Complete Chardham pilgrimage cab packages from Haridwar, Rishikesh, Dehradun or Delhi with experienced hill drivers.',
        sortOrder: 1,
        isActive: true
    },
    {
        title: 'EXPLORE THE BEACHES',
        subtitle: 'Coastal Weekend & Holiday Tours',
        badge: 'BEACH GETAWAY',
        imageUrl: 'assets/images/beach_banner.png',
        defaultFromCity: 'Kolkata',
        popularFromCities: ['Kolkata', 'Bhubaneswar', 'Mumbai', 'Pune', 'Goa'],
        defaultToCity: 'Mandarmani',
        state: 'West Bengal',
        serviceType: 'Outstation roundtrip',
        durationDays: 3,
        includedKms: 380,
        advanceType: 'Percentage',
        advanceValue: 20,
        optionLabel: 'PACKAGE TYPE',
        itineraryLabel: 'BEACH CIRCUIT',
        vehiclePrices: {
            Sedan: 7500,
            SUV: 10500,
            'SUV+': 13500,
            '13 Seater Traveller': 21000,
            '17 Seater Traveller': 25500,
            '24 Seater Traveller': 32000
        },
        options: [
            {
                name: 'Weekend Beach Trip',
                itineraries: ['Mandarmani', 'Digha - Mandarmani', 'Puri - Konark Coastal'],
                durationDays: 3,
                includedKms: 380,
                vehiclePrices: {
                    Sedan: 7500,
                    SUV: 10500,
                    'SUV+': 13500,
                    '13 Seater Traveller': 21000,
                    '17 Seater Traveller': 25500,
                    '24 Seater Traveller': 32000
                }
            },
            {
                name: 'Coastal Explorer',
                itineraries: ['Goa Beach Circuit', 'Gokarna Beach Trail'],
                durationDays: 4,
                includedKms: 550,
                vehiclePrices: {
                    Sedan: 11500,
                    SUV: 15500,
                    'SUV+': 19500,
                    '13 Seater Traveller': 29500,
                    '17 Seater Traveller': 35000,
                    '24 Seater Traveller': 44000
                }
            }
        ],
        allowedCategories: [],
        inclusions: [
            'Fuel & Driver Allowance Included',
            'AC Cab with Luggage Space',
            'Flexible Sightseeing Stops',
            'Zero Hidden Charges'
        ],
        description: 'Curated coastal road trip packages to Mandarmani, Digha, Puri, Goa and Gokarna.',
        sortOrder: 2,
        isActive: true
    }
];

async function ensureDefaultSeeded() {
    try {
        await ensureTable();
        const seededFlag = await GlobalSetting.findOne({
            where: { key: 'banner_packages_seeded' }
        });
        if (seededFlag) return;

        const existingCount = await BannerPackage.count();
        if (existingCount === 0) {
            for (const pkg of DEFAULT_PACKAGES) {
                await BannerPackage.create(pkg);
            }
        }
        await GlobalSetting.create({
            key: 'banner_packages_seeded',
            value: { seeded: true, at: new Date().toISOString() }
        }).catch(() => {});
    } catch (err) {
        console.warn('[Packages] Seed notice:', err.message);
    }
}

function sanitizeStringArray(val) {
    if (Array.isArray(val)) {
        return val.map((x) => String(x || '').trim()).filter(Boolean);
    }
    if (typeof val === 'string') {
        return val
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
    }
    return [];
}

function sanitizeVehiclePrices(val) {
    const out = {};
    if (val && typeof val === 'object' && !Array.isArray(val)) {
        for (const [k, v] of Object.entries(val)) {
            const num = Number(v);
            if (k && Number.isFinite(num) && num > 0) {
                out[String(k).trim()] = Math.round(num);
            }
        }
    }
    return out;
}

function sanitizeOptions(val) {
    if (!Array.isArray(val)) return [];
    return val
        .filter((o) => o && typeof o === 'object')
        .map((o) => ({
            name: String(o.name || '').trim() || 'Standard Package',
            itineraries: sanitizeStringArray(o.itineraries),
            durationDays: Math.max(1, parseInt(o.durationDays, 10) || 1),
            includedKms: Math.max(0, Number(o.includedKms) || 0),
            vehiclePrices: sanitizeVehiclePrices(o.vehiclePrices),
            vehicleIncludedKms: sanitizeVehiclePrices(o.vehicleIncludedKms),
            vehicleExtraKmRates: sanitizeVehiclePrices(o.vehicleExtraKmRates),
            vehicleAdvanceValues: sanitizeVehiclePrices(o.vehicleAdvanceValues)
        }));
}

function buildPackagePayload(body = {}, isUpdate = false) {
    const payload = {};

    if (!isUpdate || body.title !== undefined) {
        payload.title = String(body.title || '').trim();
    }
    if (!isUpdate || body.subtitle !== undefined) {
        payload.subtitle = String(body.subtitle || '').trim();
    }
    if (!isUpdate || body.badge !== undefined) {
        payload.badge = String(body.badge || '').trim() || 'TOUR PACKAGE';
    }
    if (!isUpdate || body.imageUrl !== undefined) {
        payload.imageUrl =
            String(body.imageUrl || '').trim() ||
            'assets/images/chardham_banner.png';
    }
    if (!isUpdate || body.defaultFromCity !== undefined) {
        payload.defaultFromCity =
            String(body.defaultFromCity || '').trim() || 'Haridwar';
    }
    if (!isUpdate || body.popularFromCities !== undefined) {
        const list = sanitizeStringArray(body.popularFromCities);
        payload.popularFromCities =
            list.length > 0
                ? list
                : [payload.defaultFromCity || body.defaultFromCity || 'Haridwar'];
    }
    if (!isUpdate || body.defaultToCity !== undefined) {
        payload.defaultToCity = String(body.defaultToCity || '').trim();
    }
    if (!isUpdate || body.state !== undefined) {
        payload.state = String(body.state || '').trim();
    }
    if (!isUpdate || body.serviceType !== undefined) {
        payload.serviceType =
            String(body.serviceType || '').trim() || 'Outstation roundtrip';
    }
    if (!isUpdate || body.durationDays !== undefined) {
        payload.durationDays = Math.max(
            1,
            parseInt(body.durationDays, 10) || 3
        );
    }
    if (!isUpdate || body.includedKms !== undefined) {
        payload.includedKms = Math.max(0, Number(body.includedKms) || 0);
    }
    if (!isUpdate || body.advanceType !== undefined) {
        payload.advanceType =
            String(body.advanceType || '').toLowerCase() === 'fixed'
                ? 'Fixed'
                : 'Percentage';
    }
    if (!isUpdate || body.advanceValue !== undefined) {
        const adv = Number(body.advanceValue);
        payload.advanceValue = Number.isFinite(adv) && adv >= 0 ? adv : 20;
    }
    if (!isUpdate || body.optionLabel !== undefined) {
        payload.optionLabel =
            String(body.optionLabel || '').trim() || 'PACKAGE OPTION';
    }
    if (!isUpdate || body.itineraryLabel !== undefined) {
        payload.itineraryLabel =
            String(body.itineraryLabel || '').trim() || 'ITINERARY';
    }
    if (!isUpdate || body.options !== undefined) {
        payload.options = sanitizeOptions(body.options);
    }
    if (!isUpdate || body.vehiclePrices !== undefined) {
        payload.vehiclePrices = sanitizeVehiclePrices(body.vehiclePrices);
    }
    if (!isUpdate || body.vehicleIncludedKms !== undefined) {
        payload.vehicleIncludedKms = sanitizeVehiclePrices(body.vehicleIncludedKms);
    }
    if (!isUpdate || body.vehicleExtraKmRates !== undefined) {
        payload.vehicleExtraKmRates = sanitizeVehiclePrices(body.vehicleExtraKmRates);
    }
    if (!isUpdate || body.vehicleAdvanceValues !== undefined) {
        payload.vehicleAdvanceValues = sanitizeVehiclePrices(body.vehicleAdvanceValues);
    }
    if (!isUpdate || body.allowedCategories !== undefined) {
        payload.allowedCategories = sanitizeStringArray(body.allowedCategories);
    }
    if (!isUpdate || body.inclusions !== undefined) {
        payload.inclusions = sanitizeStringArray(body.inclusions);
    }
    if (!isUpdate || body.exclusions !== undefined) {
        payload.exclusions = sanitizeStringArray(body.exclusions);
    }
    if (!isUpdate || body.description !== undefined) {
        payload.description = String(body.description || '').trim();
    }
    if (!isUpdate || body.sortOrder !== undefined) {
        payload.sortOrder = parseInt(body.sortOrder, 10) || 0;
    }
    if (!isUpdate || body.isActive !== undefined) {
        payload.isActive =
            body.isActive === undefined ? true : Boolean(body.isActive);
    }

    return payload;
}

function formatPackage(pkg) {
    const plain = typeof pkg.toJSON === 'function' ? pkg.toJSON() : { ...pkg };
    return {
        ...plain,
        vehicleIncludedKms:
            plain.vehicleIncludedKms && typeof plain.vehicleIncludedKms === 'object'
                ? plain.vehicleIncludedKms
                : {},
        vehicleExtraKmRates:
            plain.vehicleExtraKmRates && typeof plain.vehicleExtraKmRates === 'object'
                ? plain.vehicleExtraKmRates
                : {},
        vehicleAdvanceValues:
            plain.vehicleAdvanceValues && typeof plain.vehicleAdvanceValues === 'object'
                ? plain.vehicleAdvanceValues
                : {},
        inclusions: Array.isArray(plain.inclusions) ? plain.inclusions : [],
        exclusions: Array.isArray(plain.exclusions) ? plain.exclusions : [],
        _id: plain.id
    };
}

// @desc    Get active banner packages for User App
// @route   GET /api/packages
exports.getPackages = async (req, res) => {
    try {
        await ensureDefaultSeeded();
        const rows = await BannerPackage.findAll({
            where: { isActive: true },
            order: [
                ['sortOrder', 'ASC'],
                ['createdAt', 'DESC']
            ]
        });
        const packages = rows.map(formatPackage);
        return res.status(200).json({
            success: true,
            packages,
            data: packages
        });
    } catch (error) {
        console.error('[Packages] Error fetching packages:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch banner packages'
        });
    }
};

// @desc    Get all banner packages (active & inactive) for Admin Panel
// @route   GET /api/packages/admin  |  GET /api/admin/packages
exports.getAllPackagesAdmin = async (req, res) => {
    try {
        await ensureDefaultSeeded();
        const rows = await BannerPackage.findAll({
            order: [
                ['sortOrder', 'ASC'],
                ['createdAt', 'DESC']
            ]
        });
        const packages = rows.map(formatPackage);
        return res.status(200).json({
            success: true,
            packages,
            data: packages
        });
    } catch (error) {
        console.error('[Packages] Admin fetch error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch banner packages'
        });
    }
};

// @desc    Get single banner package by ID
// @route   GET /api/packages/:id
exports.getPackageById = async (req, res) => {
    try {
        await ensureTable();
        const pkg = await BannerPackage.findByPk(req.params.id);
        if (!pkg) {
            return res.status(404).json({
                success: false,
                message: 'Package not found'
            });
        }
        const formatted = formatPackage(pkg);
        return res.status(200).json({
            success: true,
            package: formatted,
            data: formatted
        });
    } catch (error) {
        console.error('[Packages] Get by ID error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch package'
        });
    }
};

// @desc    Create a new banner package from Admin Panel
// @route   POST /api/packages  |  POST /api/admin/packages
exports.createPackage = async (req, res) => {
    try {
        await ensureTable();
        const payload = buildPackagePayload(req.body, false);
        if (!payload.title) {
            return res.status(400).json({
                success: false,
                message: 'Package title is required'
            });
        }

        const created = await BannerPackage.create(payload);
        // Ensure seed flag exists so defaults don't overwrite admin additions
        await GlobalSetting.findOrCreate({
            where: { key: 'banner_packages_seeded' },
            defaults: {
                key: 'banner_packages_seeded',
                value: { seeded: true, at: new Date().toISOString() }
            }
        }).catch(() => {});

        const formatted = formatPackage(created);
        return res.status(201).json({
            success: true,
            package: formatted,
            data: formatted
        });
    } catch (error) {
        console.error('[Packages] Create error:', error);
        return res.status(400).json({
            success: false,
            message: error.message || 'Failed to create package'
        });
    }
};

// @desc    Update a banner package from Admin Panel
// @route   PUT /api/packages/:id  |  PATCH /api/packages/:id  |  PUT /api/admin/packages/:id
exports.updatePackage = async (req, res) => {
    try {
        await ensureTable();
        const pkg = await BannerPackage.findByPk(req.params.id);
        if (!pkg) {
            return res.status(404).json({
                success: false,
                message: 'Package not found'
            });
        }

        const updates = buildPackagePayload(req.body, true);
        await pkg.update(updates);
        const formatted = formatPackage(pkg);
        return res.status(200).json({
            success: true,
            package: formatted,
            data: formatted
        });
    } catch (error) {
        console.error('[Packages] Update error:', error);
        return res.status(400).json({
            success: false,
            message: error.message || 'Failed to update package'
        });
    }
};

// @desc    Delete a banner package from Admin Panel
// @route   DELETE /api/packages/:id  |  DELETE /api/admin/packages/:id
exports.deletePackage = async (req, res) => {
    try {
        await ensureTable();
        const pkg = await BannerPackage.findByPk(req.params.id);
        if (!pkg) {
            return res.status(404).json({
                success: false,
                message: 'Package not found'
            });
        }
        await pkg.destroy();
        return res.status(200).json({
            success: true,
            message: 'Package deleted'
        });
    } catch (error) {
        console.error('[Packages] Delete error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to delete package'
        });
    }
};
