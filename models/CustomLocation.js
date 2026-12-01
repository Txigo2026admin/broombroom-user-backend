const { DataTypes, Sequelize } = require('sequelize');
const { sequelize: defaultSequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

/**
 * Use a dedicated custom locations DB connection if CUSTOM_LOCATIONS_DATABASE_URL
 * is configured; otherwise use the primary PostgreSQL connection with the
 * separate `custom_locations` table.
 */
function getCustomLocationsSequelize() {
    const customUrl = process.env.CUSTOM_LOCATIONS_DATABASE_URL || process.env.CUSTOM_DB_URL;
    if (!customUrl) {
        return defaultSequelize;
    }

    const cleanUrl = customUrl.split('?')[0];
    const isLocal = cleanUrl.includes('127.0.0.1') || cleanUrl.includes('localhost');
    const useSsl = process.env.CUSTOM_DB_SSL === 'true' || (!isLocal && process.env.NODE_ENV === 'production');

    return new Sequelize(cleanUrl, {
        dialect: 'postgres',
        logging: false,
        dialectOptions: useSsl
            ? { ssl: { require: true, rejectUnauthorized: false } }
            : {},
        pool: { max: 5, min: 0, acquire: 30000, idle: 10000 }
    });
}

const customSequelize = getCustomLocationsSequelize();

const CustomLocation = customSequelize.define(
    'CustomLocation',
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        city: {
            type: DataTypes.STRING,
            allowNull: false
        },
        district: {
            type: DataTypes.STRING,
            allowNull: true
        },
        state: {
            type: DataTypes.STRING,
            allowNull: true
        },
        country: {
            type: DataTypes.STRING,
            defaultValue: 'India'
        },
        latitude: {
            type: DataTypes.DOUBLE,
            allowNull: false
        },
        longitude: {
            type: DataTypes.DOUBLE,
            allowNull: false
        },
        pincode: {
            type: DataTypes.STRING,
            allowNull: true
        },
        normalized_name: {
            type: DataTypes.STRING,
            allowNull: true
        },
        display_name: {
            type: DataTypes.STRING,
            allowNull: false
        },
        status: {
            type: DataTypes.STRING,
            defaultValue: 'Active'
        }
    },
    {
        tableName: 'custom_locations',
        underscored: true,
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at'
    }
);

CustomLocation.beforeValidate((loc) => {
    if (!loc.display_name && loc.city) {
        const parts = [loc.city, loc.district, loc.state, loc.country || 'India']
            .map((p) => (p ? String(p).trim() : ''))
            .filter(Boolean);
        loc.display_name = [...new Set(parts)].join(', ');
    }
    if (!loc.normalized_name && (loc.city || loc.display_name)) {
        loc.normalized_name = String(loc.city || loc.display_name)
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ');
    } else if (loc.normalized_name) {
        loc.normalized_name = String(loc.normalized_name)
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ');
    }
});

let tableEnsured = false;
CustomLocation.ensureTable = async () => {
    if (tableEnsured) return;
    await customSequelize.query(`
        CREATE TABLE IF NOT EXISTS custom_locations (
            id UUID PRIMARY KEY,
            city VARCHAR(255) NOT NULL,
            district VARCHAR(255),
            state VARCHAR(255),
            country VARCHAR(255) DEFAULT 'India',
            latitude DOUBLE PRECISION NOT NULL,
            longitude DOUBLE PRECISION NOT NULL,
            pincode VARCHAR(20),
            normalized_name VARCHAR(255),
            display_name VARCHAR(500) NOT NULL,
            status VARCHAR(50) DEFAULT 'Active',
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_custom_locations_normalized_name ON custom_locations (normalized_name);
        CREATE INDEX IF NOT EXISTS idx_custom_locations_pincode ON custom_locations (pincode);
        CREATE INDEX IF NOT EXISTS idx_custom_locations_status ON custom_locations (status);
    `);
    tableEnsured = true;
};

module.exports = attachMongooseCompatibility(CustomLocation);
