const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');
const { attachMongooseCompatibility } = require('./baseModel');

const WalletTransaction = sequelize.define('WalletTransaction', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    walletId: {
        type: DataTypes.UUID,
        allowNull: false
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
        allowNull: false
    },
    type: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'CREDIT'
    },
    amount: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    balanceAfter: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    description: {
        type: DataTypes.STRING,
        allowNull: false
    },
    referenceId: {
        type: DataTypes.STRING,
        allowNull: true
    },
    status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'COMPLETED'
    },
    performedBy: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'System'
    }
}, {
    tableName: 'wallet_transactions',
    timestamps: true
});

module.exports = attachMongooseCompatibility(WalletTransaction);
