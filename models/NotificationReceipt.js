const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const NotificationReceipt = sequelize.define(
    'NotificationReceipt',
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        notificationId: {
            type: DataTypes.UUID,
            allowNull: false,
        },
        userId: {
            type: DataTypes.UUID,
            allowNull: true,
        },
        userName: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        userPhone: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        action: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'SEEN',
        },
        seenAt: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        clickedAt: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        lastActionAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
        },
        actionCount: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 1,
        },
    },
    {
        tableName: 'notification_receipts',
        timestamps: true,
        indexes: [
            { fields: ['notificationId'] },
            { unique: true, fields: ['notificationId', 'userPhone'] },
        ],
    }
);

module.exports = NotificationReceipt;
