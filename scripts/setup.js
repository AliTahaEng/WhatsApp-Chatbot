#!/usr/bin/env node

/**
 * Prepares a fresh clone: a .env file, the data folders and the database.
 */

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
process.chdir(root);

async function setup() {
    if (!fs.existsSync('.env')) {
        fs.copyFileSync('.env.example', '.env');
        console.log('Created .env from .env.example');
    }
    require('dotenv').config();

    for (const folder of ['data/logs', 'data/session', 'data/media']) {
        fs.mkdirSync(folder, { recursive: true });
    }

    const SQLiteAdapter = require('../nodejs/src/database/adapters/SQLiteAdapter');
    const database = new SQLiteAdapter();
    await database.connect();
    await database.initializeSchema();
    await database.disconnect();
    console.log('Database ready');

    const missing = ['AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_API_KEY', 'AZURE_OPENAI_DEPLOYMENT']
        .filter(name => !process.env[name]);
    if (missing.length > 0) {
        console.log(`Still empty in .env: ${missing.join(', ')}. The bot does not start without them.`);
    }
}

setup().catch(error => {
    console.error('Setup failed:', error.message);
    process.exit(1);
});
