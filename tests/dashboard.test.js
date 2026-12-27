/** The dashboard shows private conversations, so nothing in it may answer without a login. */
const request = require('supertest');
const speakeasy = require('speakeasy');
const { io } = require('socket.io-client');

const SQLiteAdapter = require('../nodejs/src/database/adapters/SQLiteAdapter');
const AdminAuthService = require('../nodejs/src/services/admin_auth.service');
const DashboardServer = require('../nodejs/src/dashboard/server');
const { temporaryDatabase } = require('./helpers');

let database, auth, dashboard, port;

beforeAll(async () => {
    process.env.ENCRYPTION_KEY = 'a key for this test';
    database = new SQLiteAdapter({ dbPath: temporaryDatabase() });
    await database.connect();
    await database.initializeSchema();
    auth = new AdminAuthService(database);
    dashboard = new DashboardServer({}, database, auth);
    await dashboard.start(0);
    port = dashboard.getStatus().port;
});

afterAll(async () => {
    await dashboard.stop();
    await database.disconnect();
});

/** Connect a socket and say what happened first: a message from the server or a refusal. */
function connect(cookie) {
    return new Promise(resolve => {
        const socket = io(`http://127.0.0.1:${port}`, { extraHeaders: cookie ? { cookie } : {}, reconnection: false });
        const done = (result) => { socket.close(); resolve(result); };
        socket.on('system-status', () => done('welcomed'));
        socket.on('connect_error', (error) => done(error.message));
    });
}

test('a new database has no administrator and no invented numbers', async () => {
    const fresh = new SQLiteAdapter({ dbPath: temporaryDatabase() });
    await fresh.connect();
    await fresh.initializeSchema();

    expect(await fresh.executeQuery('SELECT username FROM admin_users')).toEqual([]);
    expect(await fresh.executeQuery('SELECT metric_name FROM performance_metrics')).toEqual([]);
    await fresh.disconnect();
});

test('the API and the live updates refuse a visitor', async () => {
    const response = await request(dashboard.server).get('/api/conversations');

    expect(response.status).toBe(401);
    expect(await connect()).toBe('Authentication required');
});

test('an administrator logs in and gets both', async () => {
    await auth.createAdminUser({ username: 'ann', email: 'ann@example.com', password: 'Correct-horse-1' });
    const agent = request.agent(dashboard.server);

    const login = await agent.post('/api/auth/login').send({ username: 'ann', password: 'Correct-horse-1' });

    expect(login.body.success).toBe(true);
    expect((await agent.get('/api/conversations')).status).toBe(200);
    expect(await connect(login.headers['set-cookie'][0].split(';')[0])).toBe('welcomed');
});

test('a message cannot bring its own HTML into the page', () => {
    const { escapeHtml, formatTime } = require('../nodejs/src/dashboard/public/format');

    expect(escapeHtml(`<img src=x onerror="alert('hi')">`)).toBe('&lt;img src=x onerror=&quot;alert(&#39;hi&#39;)&quot;&gt;');
    expect(formatTime('2026-01-31 14:05:00')).toBe(new Date(Date.UTC(2026, 0, 31, 14, 5)).toLocaleString());
});

test('two-factor login works', async () => {
    const id = await auth.createAdminUser({ username: 'bob', email: 'bob@example.com', password: 'Correct-horse-2' });
    const { secret } = await auth.setup2FA(id);
    const code = () => speakeasy.totp({ secret, encoding: 'base32' });
    await auth.enable2FA(id, code());

    expect((await auth.login('bob', 'Correct-horse-2')).require2FA).toBe(true);
    await expect(auth.login('bob', 'Correct-horse-2', '000')).rejects.toThrow('Invalid 2FA token');
    expect((await auth.login('bob', 'Correct-horse-2', code())).success).toBe(true);
});
