const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const Wallet = sequelize.define('Wallet', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    userId: {
        type: DataTypes.STRING,
        allowNull: true
    },
    userName: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'Customer'
    },
    userPhone: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    userEmail: {
        type: DataTypes.STRING,
        allowNull: true
    },
    balance: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 0
    },
    totalCredited: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 0
    },
    totalDebited: {
        type: DataTypes.FLOAT,
        allowNull: false,
        defaultValue: 0
    },
    status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'ACTIVE'
    },
    lastTransactionAt: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    tableName: 'wallets',
    timestamps: true
});

module.exports = attachMongooseCompatibility(Wallet);
