const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const DeviceToken = sequelize.define(
    'DeviceToken',
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        userId: {
            type: DataTypes.STRING,
            allowNull: true
        },
        phone: {
            type: DataTypes.STRING,
            allowNull: true
        },
        email: {
            type: DataTypes.STRING,
            allowNull: true
        },
        token: {
            type: DataTypes.TEXT,
            allowNull: false,
            unique: true
        },
        platform: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'android'
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: true
        },
        lastSeenAt: {
            type: DataTypes.DATE,
            allowNull: true
        }
    },
    {
        tableName: 'device_tokens',
        timestamps: true
    }
);

attachMongooseCompatibility(DeviceToken);

module.exports = DeviceToken;
