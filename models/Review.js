const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const Review = sequelize.define(
    'Review',
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        customerName: {
            type: DataTypes.STRING,
            defaultValue: 'App User'
        },
        customerMobile: {
            type: DataTypes.STRING,
            allowNull: true
        },
        customerEmail: {
            type: DataTypes.STRING,
            allowNull: true
        },
        bookingId: {
            type: DataTypes.STRING,
            allowNull: true
        },
        rating: {
            type: DataTypes.INTEGER,
            allowNull: false
        },
        tags: {
            type: DataTypes.JSONB,
            defaultValue: []
        },
        comment: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        source: {
            type: DataTypes.STRING,
            defaultValue: 'BroomBoom App'
        },
        status: {
            type: DataTypes.STRING,
            defaultValue: 'Published'
        },
        adminReply: {
            type: DataTypes.TEXT,
            allowNull: true
        }
    },
    {
        tableName: 'reviews',
        timestamps: true
    }
);

attachMongooseCompatibility(Review);

module.exports = Review;
