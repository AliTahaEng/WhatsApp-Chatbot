/**
 * Stand-ins for the two things a test must not touch: WhatsApp and Azure OpenAI.
 * The Azure one is a real HTTP server, so the Node.js side and the Python process both call it.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const EventEmitter = require('events');

const IMessageProvider = require('../nodejs/src/core/interfaces/IMessageProvider');

class FakeWhatsApp extends IMessageProvider {
    constructor() {
        super();
        this.client = Object.assign(new EventEmitter(), { info: {} });
        this.handlers = [];
    }
    async initialize() {}
    async connect() {}
    async disconnect() {}
    onMessage(handler) { this.handlers.push(handler); }
    onMessageCreate() {}

    /** Deliver a message to the bot and return what it answered. */
    async receive(from, body) {
        const answers = [];
        const message = {
            from, body, type: 'chat', notifyName: 'Test',
            reply: async (text) => { answers.push(text); return { id: { id: 'x' } }; }
        };
        this.sendMessage = async (_to, text) => { answers.push(text); return { id: 'x' }; };
        for (const handler of this.handlers) await handler(message);
        return answers;
    }
}

/** Answers each chat request with answer(messages) and keeps every request. */
async function fakeAzure(answer) {
    const requests = [];
    const server = http.createServer((req, res) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            const { messages } = JSON.parse(body);
            requests.push({ url: req.url, messages });
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({
                id: 'x', object: 'chat.completion', created: 1, model: 'fake',
                choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: answer(messages) } }],
                usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
            }));
        });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { requests, url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

function temporaryDatabase() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'whatsapp-bot-'));
    return path.join(folder, 'database.db');
}

module.exports = { FakeWhatsApp, fakeAzure, temporaryDatabase };
