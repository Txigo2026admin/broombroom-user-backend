const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const BannerPackage = sequelize.define(
    'BannerPackage',
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        title: {
            type: DataTypes.STRING,
            allowNull: false
        },
        subtitle: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: ''
        },
        badge: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: 'TOUR PACKAGE'
        },
        imageUrl: {
            type: DataTypes.TEXT,
            allowNull: true,
            defaultValue: 'assets/images/chardham_banner.png'
        },
        defaultFromCity: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'Haridwar'
        },
        popularFromCities: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: []
        },
        defaultToCity: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: ''
        },
        state: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: ''
        },
        serviceType: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'Outstation roundtrip'
        },
        durationDays: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 3
        },
        includedKms: {
            type: DataTypes.FLOAT,
            allowNull: false,
            defaultValue: 0
        },
        advanceType: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'Percentage'
        },
        advanceValue: {
            type: DataTypes.FLOAT,
            allowNull: false,
            defaultValue: 20
        },
        optionLabel: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: 'PACKAGE OPTION'
        },
        itineraryLabel: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: 'ITINERARY'
        },
        options: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: []
        },
        vehiclePrices: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: {}
        },
        vehicleIncludedKms: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: {}
        },
        vehicleExtraKmRates: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: {}
        },
        vehicleAdvanceValues: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: {}
        },
        allowedCategories: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: []
        },
        inclusions: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: []
        },
        exclusions: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: []
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true,
            defaultValue: ''
        },
        sortOrder: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        }
    },
    {
        tableName: 'banner_packages',
        timestamps: true
    }
);

attachMongooseCompatibility(BannerPackage);

module.exports = BannerPackage;
