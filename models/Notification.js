const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const Notification = sequelize.define(
    'Notification',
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
        message: {
            type: DataTypes.TEXT,
            allowNull: false,
            defaultValue: ''
        },
        type: {
            type: DataTypes.STRING,
            defaultValue: 'general'
        },
        targetPhone: {
            type: DataTypes.STRING,
            allowNull: true
        },
        targetEmail: {
            type: DataTypes.STRING,
            allowNull: true
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            defaultValue: true
        },
        expiresAt: {
            type: DataTypes.DATE,
            allowNull: true
        },
        createdBy: {
            type: DataTypes.STRING,
            defaultValue: 'Admin'
        }
    },
    {
        tableName: 'notifications',
        timestamps: true
    }
);

attachMongooseCompatibility(Notification);

module.exports = Notification;
