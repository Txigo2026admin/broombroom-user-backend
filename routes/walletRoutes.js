const express = require('express');
const router = express.Router();
const {
    getWebWallet,
    createWebWalletTransaction
} = require('../controllers/walletController');

// Web / Customer Wallet API
router.get('/', getWebWallet);
router.post('/transactions', createWebWalletTransaction);

module.exports = router;
