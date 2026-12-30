const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const CareerJob = sequelize.define(
    'CareerJob',
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        slug: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        title: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        department: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'Tech',
        },
        location: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'Kolkata, WB',
        },
        experience: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: '1–3 Years',
        },
        type: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'Full Time',
        },
        summary: {
            type: DataTypes.TEXT,
            allowNull: true,
            defaultValue: '',
        },
        responsibilities: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
        },
        requirements: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
        },
        perks: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
        },
        sortOrder: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true,
        },
    },
    {
        tableName: 'career_jobs',
        timestamps: true,
    }
);

attachMongooseCompatibility(CareerJob);

module.exports = CareerJob;
