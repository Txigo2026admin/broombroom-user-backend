const { Op } = require('sequelize');
const { sequelize } = require('../config/db');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const User = require('../models/User');

let tablesSynced = false;
async function ensureWalletTables() {
    if (tablesSynced) return;
    await Wallet.sync();
    await WalletTransaction.sync();
    tablesSynced = true;
}

const VALID_TXN_TYPES = new Set(['CREDIT', 'DEBIT', 'REFUND', 'CASHBACK', 'ADJUSTMENT']);

function normalizePhone(rawPhone) {
    const trimmed = String(rawPhone || '').trim();
    if (!trimmed) return '';
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 10) {
        return digits.slice(-10);
    }
    return trimmed;
}

function roundMoney(value) {
    return Number((Number(value) || 0).toFixed(2));
}

async function findWalletByIdentifiers({ walletId, userId, phone, email }, transaction) {
    if (walletId) {
        const byId = await Wallet.findByPk(walletId, { transaction });
        if (byId) return byId;
    }

    const normPhone = normalizePhone(phone);
    const rawPhone = String(phone || '').trim();
    if (normPhone || rawPhone) {
        const phoneCandidates = Array.from(new Set([normPhone, rawPhone].filter(Boolean)));
        const byPhone = await Wallet.findOne({
            where: { userPhone: { [Op.in]: phoneCandidates } },
            transaction
        });
        if (byPhone) return byPhone;
    }

    if (userId) {
        const byUserId = await Wallet.findOne({
            where: { userId: String(userId) },
            transaction
        });
        if (byUserId) return byUserId;
    }

    if (email) {
        const byEmail = await Wallet.findOne({
            where: { userEmail: String(email).trim().toLowerCase() },
            transaction
        });
        if (byEmail) return byEmail;
    }

    return null;
}

/**
 * Web Wallet: Get or initialize customer wallet + ledger transactions
 * GET /api/wallet?phone=...&userId=...&email=...&name=...
 */
exports.getWebWallet = async (req, res) => {
    try {
        await ensureWalletTables();

        const rawPhone = req.query.phone || req.query.identifier || '';
        const normPhone = normalizePhone(rawPhone);
        const userId = req.query.userId ? String(req.query.userId).trim() : null;
        const email = req.query.email ? String(req.query.email).trim().toLowerCase() : null;
        const name = req.query.name ? String(req.query.name).trim() : '';

        if (!normPhone && !userId && !email) {
            return res.status(400).json({
                success: false,
                message: 'Phone number, userId, or email is required to fetch wallet'
            });
        }

        let wallet = await findWalletByIdentifiers({ userId, phone: rawPhone, email });

        if (!wallet) {
            // Try enriching from Users table if available
            let matchedUser = null;
            if (normPhone) {
                matchedUser = await User.findOne({
                    where: {
                        phone: { [Op.in]: Array.from(new Set([normPhone, String(rawPhone).trim()])) }
                    }
                }).catch(() => null);
            }

            const phoneToStore = normPhone || String(rawPhone).trim() || email || userId;
            wallet = await Wallet.create({
                userId: userId || (matchedUser ? matchedUser.id : null),
                userName: name || (matchedUser ? matchedUser.name : 'Customer'),
                userPhone: phoneToStore,
                userEmail: email || (matchedUser ? matchedUser.email : null),
                balance: 0,
                totalCredited: 0,
                totalDebited: 0,
                status: 'ACTIVE'
            });
        }

        const transactions = await WalletTransaction.findAll({
            where: { walletId: wallet.id },
            order: [['createdAt', 'DESC']]
        });

        return res.json({
            success: true,
            wallet,
            transactions
        });
    } catch (error) {
        console.error('Get web wallet error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch wallet'
        });
    }
};

/**
 * Web Wallet: Credit (top-up) or Debit (booking payment) from web client
 * POST /api/wallet/transactions
 */
exports.createWebWalletTransaction = async (req, res) => {
    try {
        await ensureWalletTables();

        const rawType = String(req.body?.type || 'CREDIT').toUpperCase();
        if (!VALID_TXN_TYPES.has(rawType)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid transaction type'
            });
        }

        const amount = roundMoney(req.body?.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Amount must be greater than 0'
            });
        }

        const rawPhone = req.body?.userPhone || req.body?.phone || '';
        const normPhone = normalizePhone(rawPhone);
        const userId = req.body?.userId ? String(req.body.userId).trim() : null;
        const userEmail = req.body?.userEmail ? String(req.body.userEmail).trim().toLowerCase() : null;
        const userName = req.body?.userName ? String(req.body.userName).trim() : 'Customer';

        if (!normPhone && !req.body?.walletId && !userId) {
            return res.status(400).json({
                success: false,
                message: 'Customer phone or walletId is required'
            });
        }

        const result = await sequelize.transaction(async (t) => {
            let wallet = await findWalletByIdentifiers(
                { walletId: req.body?.walletId, userId, phone: rawPhone, email: userEmail },
                t
            );

            if (!wallet) {
                wallet = await Wallet.create(
                    {
                        userId,
                        userName: userName || 'Customer',
                        userPhone: normPhone || String(rawPhone).trim(),
                        userEmail,
                        balance: 0,
                        totalCredited: 0,
                        totalDebited: 0,
                        status: 'ACTIVE'
                    },
                    { transaction: t }
                );
            }

            if (wallet.status === 'FROZEN') {
                const err = new Error('Wallet is currently frozen. Please contact support.');
                err.statusCode = 403;
                throw err;
            }

            const isDebit = rawType === 'DEBIT';
            const currentBalance = roundMoney(wallet.balance);

            if (isDebit && currentBalance < amount) {
                const err = new Error(`Insufficient wallet balance (Available: ₹${currentBalance.toLocaleString('en-IN')})`);
                err.statusCode = 400;
                throw err;
            }

            const nextBalance = isDebit
                ? roundMoney(currentBalance - amount)
                : roundMoney(currentBalance + amount);

            const nextCredited = isDebit
                ? roundMoney(wallet.totalCredited)
                : roundMoney(Number(wallet.totalCredited || 0) + amount);

            const nextDebited = isDebit
                ? roundMoney(Number(wallet.totalDebited || 0) + amount)
                : roundMoney(wallet.totalDebited);

            const now = new Date();
            await wallet.update(
                {
                    balance: nextBalance,
                    totalCredited: nextCredited,
                    totalDebited: nextDebited,
                    lastTransactionAt: now
                },
                { transaction: t }
            );

            const txn = await WalletTransaction.create(
                {
                    walletId: wallet.id,
                    userId: wallet.userId,
                    userName: wallet.userName,
                    userPhone: wallet.userPhone,
                    type: rawType,
                    amount,
                    balanceAfter: nextBalance,
                    description:
                        String(req.body?.description || '').trim() ||
                        (isDebit ? 'Wallet payment on BroomBoom Web' : 'Wallet top-up on BroomBoom Web'),
                    referenceId: req.body?.referenceId ? String(req.body.referenceId).trim() : null,
                    status: 'COMPLETED',
                    performedBy: req.body?.performedBy ? String(req.body.performedBy).trim() : 'Web User'
                },
                { transaction: t }
            );

            return { wallet, transaction: txn };
        });

        return res.status(201).json({
            success: true,
            message: 'Wallet transaction completed',
            wallet: result.wallet,
            transaction: result.transaction
        });
    } catch (error) {
        const statusCode = error.statusCode || 500;
        if (statusCode === 500) {
            console.error('Web wallet transaction error:', error);
        }
        return res.status(statusCode).json({
            success: false,
            message: error.message || 'Failed to process wallet transaction'
        });
    }
};

/**
 * Admin: Get all wallets
 * GET /api/admin/wallets
 */
exports.getAdminWallets = async (req, res) => {
    try {
        await ensureWalletTables();

        const wallets = await Wallet.findAll({
            order: [['updatedAt', 'DESC']]
        });

        return res.json({
            success: true,
            count: wallets.length,
            wallets
        });
    } catch (error) {
        console.error('Get admin wallets error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch wallets'
        });
    }
};

/**
 * Admin: Get all wallet transactions (optional ?walletId= or ?phone=)
 * GET /api/admin/wallet-transactions
 */
exports.getAdminWalletTransactions = async (req, res) => {
    try {
        await ensureWalletTables();

        const where = {};
        if (req.query.walletId) {
            where.walletId = String(req.query.walletId).trim();
        }
        if (req.query.phone) {
            const norm = normalizePhone(req.query.phone);
            where.userPhone = { [Op.in]: Array.from(new Set([norm, String(req.query.phone).trim()])) };
        }

        const transactions = await WalletTransaction.findAll({
            where,
            order: [['createdAt', 'DESC']]
        });

        return res.json({
            success: true,
            count: transactions.length,
            transactions
        });
    } catch (error) {
        console.error('Get admin wallet transactions error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch wallet transactions'
        });
    }
};

/**
 * Admin: Adjust wallet balance (Credit, Debit, Refund, Cashback, Adjustment)
 * POST /api/admin/wallets/adjust
 */
exports.adjustWalletAdmin = async (req, res) => {
    try {
        await ensureWalletTables();

        const rawType = String(req.body?.type || 'CREDIT').toUpperCase();
        if (!VALID_TXN_TYPES.has(rawType)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid transaction type'
            });
        }

        const amount = roundMoney(req.body?.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Amount must be greater than 0'
            });
        }

        const rawPhone = req.body?.userPhone || '';
        const normPhone = normalizePhone(rawPhone);
        const userName = String(req.body?.userName || 'Customer').trim() || 'Customer';
        const userEmail = req.body?.userEmail ? String(req.body.userEmail).trim().toLowerCase() : null;
        const userId = req.body?.userId ? String(req.body.userId).trim() : null;

        if (!normPhone && !req.body?.walletId) {
            return res.status(400).json({
                success: false,
                message: 'Customer mobile number or walletId is required'
            });
        }

        const result = await sequelize.transaction(async (t) => {
            let wallet = await findWalletByIdentifiers(
                { walletId: req.body?.walletId, userId, phone: rawPhone, email: userEmail },
                t
            );

            if (!wallet) {
                wallet = await Wallet.create(
                    {
                        userId,
                        userName,
                        userPhone: normPhone || String(rawPhone).trim(),
                        userEmail,
                        balance: 0,
                        totalCredited: 0,
                        totalDebited: 0,
                        status: 'ACTIVE'
                    },
                    { transaction: t }
                );
            }

            if (wallet.status === 'FROZEN') {
                const err = new Error('Wallet is currently frozen. Unfreeze it before adjusting balance.');
                err.statusCode = 403;
                throw err;
            }

            const isDebit = rawType === 'DEBIT';
            const currentBalance = roundMoney(wallet.balance);

            if (isDebit && currentBalance < amount) {
                const err = new Error(`Insufficient balance (Available: ₹${currentBalance.toLocaleString('en-IN')})`);
                err.statusCode = 400;
                throw err;
            }

            const nextBalance = isDebit
                ? roundMoney(currentBalance - amount)
                : roundMoney(currentBalance + amount);

            const nextCredited = isDebit
                ? roundMoney(wallet.totalCredited)
                : roundMoney(Number(wallet.totalCredited || 0) + amount);

            const nextDebited = isDebit
                ? roundMoney(Number(wallet.totalDebited || 0) + amount)
                : roundMoney(wallet.totalDebited);

            const now = new Date();
            await wallet.update(
                {
                    userName: userName || wallet.userName,
                    userEmail: userEmail !== null ? userEmail : wallet.userEmail,
                    balance: nextBalance,
                    totalCredited: nextCredited,
                    totalDebited: nextDebited,
                    lastTransactionAt: now
                },
                { transaction: t }
            );

            const txn = await WalletTransaction.create(
                {
                    walletId: wallet.id,
                    userId: wallet.userId,
                    userName: wallet.userName,
                    userPhone: wallet.userPhone,
                    type: rawType,
                    amount,
                    balanceAfter: nextBalance,
                    description: String(req.body?.description || `${rawType} by Admin`).trim(),
                    referenceId: req.body?.referenceId ? String(req.body.referenceId).trim() : null,
                    status: 'COMPLETED',
                    performedBy: String(req.body?.performedBy || 'Admin').trim()
                },
                { transaction: t }
            );

            return { wallet, transaction: txn };
        });

        return res.status(200).json({
            success: true,
            wallet: result.wallet,
            transaction: result.transaction
        });
    } catch (error) {
        const statusCode = error.statusCode || 500;
        if (statusCode === 500) {
            console.error('Admin wallet adjust error:', error);
        }
        return res.status(statusCode).json({
            success: false,
            message: error.message || 'Failed to adjust wallet balance'
        });
    }
};

/**
 * Admin: Edit wallet details (userName, userPhone, userEmail, status, and optional direct balance)
 * PATCH/PUT /api/admin/wallets/:id
 */
exports.updateWalletAdmin = async (req, res) => {
    try {
        await ensureWalletTables();

        const walletId = req.params.id;
        const result = await sequelize.transaction(async (t) => {
            const wallet = await Wallet.findByPk(walletId, { transaction: t });
            if (!wallet) {
                const err = new Error('Wallet not found');
                err.statusCode = 404;
                throw err;
            }

            const updates = {};
            if (req.body?.userName !== undefined) {
                const trimmedName = String(req.body.userName).trim();
                if (!trimmedName) {
                    const err = new Error('Customer name cannot be empty');
                    err.statusCode = 400;
                    throw err;
                }
                updates.userName = trimmedName;
            }

            if (req.body?.userPhone !== undefined) {
                const normPhone = normalizePhone(req.body.userPhone);
                if (!normPhone) {
                    const err = new Error('Customer mobile number cannot be empty');
                    err.statusCode = 400;
                    throw err;
                }
                if (normPhone !== wallet.userPhone) {
                    const conflict = await Wallet.findOne({
                        where: { userPhone: normPhone, id: { [Op.ne]: wallet.id } },
                        transaction: t
                    });
                    if (conflict) {
                        const err = new Error('Another wallet already uses this mobile number');
                        err.statusCode = 409;
                        throw err;
                    }
                }
                updates.userPhone = normPhone;
            }

            if (req.body?.userEmail !== undefined) {
                updates.userEmail = req.body.userEmail ? String(req.body.userEmail).trim().toLowerCase() : null;
            }

            if (req.body?.status !== undefined) {
                const nextStatus = String(req.body.status).toUpperCase();
                if (nextStatus !== 'ACTIVE' && nextStatus !== 'FROZEN') {
                    const err = new Error('Status must be ACTIVE or FROZEN');
                    err.statusCode = 400;
                    throw err;
                }
                updates.status = nextStatus;
            }

            let adjustmentTxn = null;
            if (req.body?.balance !== undefined && req.body.balance !== null && req.body.balance !== '') {
                const nextBalance = roundMoney(req.body.balance);
                if (!Number.isFinite(nextBalance) || nextBalance < 0) {
                    const err = new Error('Balance must be 0 or greater');
                    err.statusCode = 400;
                    throw err;
                }

                const prevBalance = roundMoney(wallet.balance);
                const diff = roundMoney(nextBalance - prevBalance);

                if (diff !== 0) {
                    const absDiff = Math.abs(diff);
                    updates.balance = nextBalance;
                    if (diff > 0) {
                        updates.totalCredited = roundMoney(Number(wallet.totalCredited || 0) + absDiff);
                    } else {
                        updates.totalDebited = roundMoney(Number(wallet.totalDebited || 0) + absDiff);
                    }
                    updates.lastTransactionAt = new Date();

                    adjustmentTxn = await WalletTransaction.create(
                        {
                            walletId: wallet.id,
                            userId: wallet.userId,
                            userName: updates.userName || wallet.userName,
                            userPhone: updates.userPhone || wallet.userPhone,
                            type: 'ADJUSTMENT',
                            amount: absDiff,
                            balanceAfter: nextBalance,
                            description:
                                String(req.body?.reason || req.body?.description || '').trim() ||
                                `Balance edited by Admin (${diff > 0 ? '+' : '-'}₹${absDiff.toLocaleString('en-IN')})`,
                            referenceId: req.body?.referenceId ? String(req.body.referenceId).trim() : null,
                            status: 'COMPLETED',
                            performedBy: String(req.body?.performedBy || 'Admin').trim()
                        },
                        { transaction: t }
                    );
                }
            }

            await wallet.update(updates, { transaction: t });

            return { wallet, transaction: adjustmentTxn };
        });

        return res.json({
            success: true,
            wallet: result.wallet,
            transaction: result.transaction
        });
    } catch (error) {
        const statusCode = error.statusCode || 500;
        if (statusCode === 500) {
            console.error('Admin wallet update error:', error);
        }
        return res.status(statusCode).json({
            success: false,
            message: error.message || 'Failed to update wallet'
        });
    }
};

/**
 * Admin: Freeze / Unfreeze wallet
 * PATCH /api/admin/wallets/:id/status
 */
exports.toggleWalletStatusAdmin = async (req, res) => {
    try {
        await ensureWalletTables();

        const wallet = await Wallet.findByPk(req.params.id);
        if (!wallet) {
            return res.status(404).json({
                success: false,
                message: 'Wallet not found'
            });
        }

        const nextStatus = String(req.body?.status || '').toUpperCase();
        if (nextStatus !== 'ACTIVE' && nextStatus !== 'FROZEN') {
            return res.status(400).json({
                success: false,
                message: 'Status must be ACTIVE or FROZEN'
            });
        }

        await wallet.update({ status: nextStatus });

        return res.json({
            success: true,
            wallet
        });
    } catch (error) {
        console.error('Toggle wallet status error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to update wallet status'
        });
    }
};
