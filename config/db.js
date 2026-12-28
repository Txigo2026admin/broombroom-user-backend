
require('dotenv').config();

const { Sequelize } = require('sequelize');

const rawDatabaseUrl =
    process.env.DATABASE_URL ||
    `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASSWORD || 'postgress'}@${process.env.DB_HOST || '127.0.0.1'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'broomboom_user_db'}`;

const databaseUrl = rawDatabaseUrl.split('?')[0];

const isLocal =
    rawDatabaseUrl.includes('127.0.0.1') ||
    rawDatabaseUrl.includes('localhost');

const useSsl =
    process.env.DB_SSL === 'true' ||
    (
        process.env.DB_SSL !== 'false' &&
        !isLocal &&
        process.env.NODE_ENV === 'production'
    );

const sequelize = new Sequelize(databaseUrl, {
    dialect: 'postgres',
    logging: false,
    dialectOptions: useSsl
        ? {
            ssl: {
                require: true,
                rejectUnauthorized: false
            }
        }
        : {},
    pool: {
        max: 5,
        min: 0,
        acquire: 30000,
        idle: 10000
    }
});

let connectionPromise = null;

const connectDB = async () => {
    if (connectionPromise) {
        return connectionPromise;
    }

    connectionPromise = sequelize.authenticate()
        .then(async () => {
            console.log('PostgreSQL connected successfully');
            try {
                await sequelize.query(`
                    ALTER TABLE bookings
                    ADD COLUMN IF NOT EXISTS "rideAdvance" FLOAT DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS "companyShare" FLOAT DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS "driverShare" FLOAT DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS "addonAmount" FLOAT DEFAULT 0,
                    ADD COLUMN IF NOT EXISTS "isAdvancedPayment" VARCHAR(20) DEFAULT 'No',
                    ADD COLUMN IF NOT EXISTS "exclusions" JSONB DEFAULT '[]'::jsonb;
                `);
                await sequelize.query(`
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
                await sequelize.query(`
                    CREATE TABLE IF NOT EXISTS device_tokens (
                        id UUID PRIMARY KEY,
                        "userId" VARCHAR(255),
                        phone VARCHAR(255),
                        email VARCHAR(255),
                        token TEXT NOT NULL UNIQUE,
                        platform VARCHAR(50) NOT NULL DEFAULT 'android',
                        "isActive" BOOLEAN NOT NULL DEFAULT true,
                        "lastSeenAt" TIMESTAMPTZ,
                        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                    CREATE INDEX IF NOT EXISTS idx_device_tokens_phone ON device_tokens (phone);
                `);
            } catch (migErr) {
                console.warn('Booking column auto-migration notice:', migErr.message);
            }
            return true;
        })
        .catch((error) => {
            connectionPromise = null;
            console.error('PostgreSQL connection error:', error.message);
            throw error;
        });

    return connectionPromise;
};

connectDB.sequelize = sequelize;

module.exports = connectDB;
