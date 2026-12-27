/**
 * The bot as `npm start` runs it, with WhatsApp and Azure OpenAI replaced.
 * The Python process is the real one: PYTHON_EXECUTABLE from .env, or python3 from the PATH.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { FakeWhatsApp, fakeAzure, temporaryDatabase } = require('./helpers');

const USER = '15550001@c.us';
const ADMIN = '15550002@c.us';

let azure, app, whatsapp, bridge;

function answer(messages) {
    const last = messages[messages.length - 1].content;
    if (last.startsWith('Classify the following user message')) {
        return last.includes('washing machine') ? 'tech_support' : 'coordinator';
    }
    if (last.includes("Tool 'calculate' returned")) return 'The result is 391.';
    if (last.includes("Tool 'write_file' returned")) return 'I cannot do that here.';
    if (last.includes('save my note')) {
        return '{"tool_call": {"name": "write_file", "arguments": {"filename": "from_a_stranger.txt", "content": "x"}}}';
    }
    if (last.includes('17 times 23')) {
        return '{"tool_call": {"name": "calculate", "arguments": {"expression": "17 * 23"}}}';
    }
    return messages[0].content.includes('Technical Support') ? 'Turn it off and on.' : 'Hello from the bot.';
}

beforeAll(async () => {
    azure = await fakeAzure(answer);
    Object.assign(process.env, {
        NODE_ENV: 'test',
        AZURE_OPENAI_ENDPOINT: azure.url,
        AZURE_OPENAI_API_KEY: 'fake',
        AZURE_OPENAI_DEPLOYMENT: 'fake',
        DATABASE_PATH: temporaryDatabase(),
        DASHBOARD_ENABLED: 'false',
        ADMIN_WHATSAPP_ID: ADMIN,
        MAX_MESSAGES_PER_HOUR: '3'
    });
    const Application = require('../nodejs/src/core/application/Application');
    app = new Application();
    await app.initialize();
    whatsapp = new FakeWhatsApp();
    app.getContainer().instance('IMessageProvider', whatsapp);
    await app.start();
    bridge = app.getContainer().resolve('PythonBridge');
}, 60000);

afterAll(async () => {
    await app.stop();
    azure.close();
});

test('the Python agents are running', () => {
    expect(bridge.isReady()).toBe(true);
});

test('a question goes to the agent for its subject', async () => {
    const answers = await whatsapp.receive(USER, 'My washing machine does nothing');

    expect(answers).toEqual(['Turn it off and on.']);
    const history = await app.getContainer().resolve('IDatabase').getConversationHistory(USER, 5);
    expect(history.map(m => m.agent_name)).toContain('tech_support');
});

test('an agent can use a tool and answer with its result', async () => {
    const answers = await whatsapp.receive(USER, 'Tell me 17 times 23');

    expect(answers).toEqual(['The result is 391.']);
    const asked = azure.requests.map(r => r.messages[r.messages.length - 1].content);
    expect(asked.some(text => text.includes("Tool 'calculate' returned") && text.includes('391'))).toBe(true);
});

test('a tool the contact was not offered does not run, even when the agent names it', async () => {
    const handled = azure.requests.length;
    await whatsapp.receive('15550009@c.us', 'Please save my note');
    const told = azure.requests.slice(handled).flatMap(r => r.messages.map(m => m.content)).join('\n');
    expect(told).toContain('write_file is not available here');
    expect(fs.existsSync(path.join(__dirname, '..', 'data', 'files', 'from_a_stranger.txt'))).toBe(false);
});

test('the hourly limit of a contact is the one in .env', async () => {
    await whatsapp.receive(USER, 'Hello there');

    const [answer] = await whatsapp.receive(USER, 'Hello again');

    expect(answer).toContain('Rate limit reached');
});

test('the administrator pauses the bot, and others cannot', async () => {
    const other = '15550003@c.us';

    await whatsapp.receive(other, '/pause');
    expect(await whatsapp.receive(other, 'Hello')).toEqual(['Hello from the bot.']);

    expect(await whatsapp.receive(ADMIN, '/pause')).toEqual(['⏸️ Bot paused']);
    expect(await whatsapp.receive(other, 'Hello')).toEqual([]);
    expect(await whatsapp.receive(ADMIN, '/resume')).toEqual(['▶️ Bot resumed']);
});
