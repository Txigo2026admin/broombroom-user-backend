const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

if (!keyPath) throw new Error('FIREBASE_SERVICE_ACCOUNT_PATH is not configured');

const resolvedPath = path.resolve(keyPath);
if (!fs.existsSync(resolvedPath)) throw new Error('Firebase service-account file not found');

const serviceAccount = require(resolvedPath);

if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

module.exports = admin;
