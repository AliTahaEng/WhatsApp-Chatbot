# WhatsApp Chatbot

A chatbot that answers on your own WhatsApp number. A Node.js process holds the WhatsApp Web session, a Python process runs five specialist agents on Azure OpenAI, and a small web dashboard lets you read, approve or reject the answers.

![The dashboard: a message waits for approval with the answer the bot suggests](docs/dashboard.png)

*The real dashboard with invented messages. WhatsApp and the language model behind this picture are local stand-ins.*

> **Status:** personal prototype, built in March 2026. It drives a personal WhatsApp account through the unofficial [`whatsapp-web.js`](https://github.com/pedroslopez/whatsapp-web.js) library, which can break at any time and may get a number banned: use a test number. A product for customers would use the official WhatsApp Business Cloud API.

## What works

- **Five agents**: customer support, tech support, research, scheduler and a coordinator for the rest. Clear cases are routed by keywords, the others by a short question to the model.
- **Tools**: web research (DuckDuckGo, reads the pages and returns the sources), weather, a calculator and unit conversion. File tools are for the administrator only.
- **English and Arabic**: the agents answer in the language of the message; Arabic answers are in the Egyptian dialect.
- **Groups**: the bot answers only when you are mentioned or when somebody replies to it.
- **Your approval**: in manual mode an answer waits in the dashboard until you approve it.
- **Limits**: a number of messages per contact and hour, and an optional list of allowed contacts.
- **Commands** from your own number: `/pause`, `/resume`, `/mode auto|manual`, `/allowedonly on|off`, `/allow <number>`, `/disallow <number>`, `/help`.
- **Documents**: text is read from PDF, DOCX and plain text files.
- **Dashboard** with a login, optional two-factor codes and a lock after five wrong passwords. It listens on `127.0.0.1` only.

## What is not there

- **The scheduler only talks.** It collects the details of an appointment; there is no calendar behind it and no reminder is sent.
- **Voice notes and pictures** are written against Azure Whisper, Azure vision, Groq and local Whisper, and spoken answers against Google Gemini. They need their own keys and have no test here.
- **PostgreSQL**: there is an adapter, but the dashboard's queries are written for SQLite. Use SQLite.
- **No deployment**: no Docker image and no hosted version.
- **Known advisories**: `npm audit` still names packages that `whatsapp-web.js` and `openai` 4 bring with them (the browser driver and `zod`); no fixed versions fit them yet.

## Run it

You need Node.js 20 or newer, Python 3.10 or newer, and an Azure OpenAI deployment of a chat model.

```bash
git clone https://github.com/AliTahaEng/WhatsApp-Chatbot.git
cd WhatsApp-Chatbot

npm install
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

npm run setup          # creates .env, the data folder and the database
```

Fill in the three `AZURE_OPENAI_*` values in `.env`; without them the bot stops at once with `Missing required Azure OpenAI configuration`. Then:

```bash
npm run setup:admin    # the login of the dashboard
npm start
```

A QR code appears in the terminal. Scan it in WhatsApp under *Linked devices*. The dashboard is at http://localhost:3000.

On Windows set `PYTHON_EXECUTABLE=.venv\Scripts\python.exe` in `.env`.

### Tests

```bash
npm test
```

No key and no phone needed. The tests start the bot as `npm start` does, with WhatsApp replaced by a stand-in and Azure OpenAI by a small local server. The Python agents are the real ones: a message goes in, the right agent answers, a tool is used, the limits hold. The other tests cover the dashboard's login, two-factor codes, PDF reading, the calculator and the file tool.

## How a message travels

```
WhatsApp ── whatsapp-web.js ── Node.js ── JSON over stdin/stdout ── Python
                                 │                                    ├ pick an agent
                                 ├ limits, allowed contacts           ├ ask Azure OpenAI
                                 ├ runs the tools an agent asks for   └ web research
                                 ├ SQLite: users, messages, settings
                                 └ dashboard (Express, Socket.IO)
```

If the Python process is not running, Node.js asks the model itself with one general prompt.

| Path | What is in it |
|---|---|
| `app.js`, `nodejs/src/core` | start-up, configuration, wiring |
| `nodejs/src/services/handlers` | rules for the administrator, contacts and groups |
| `nodejs/src/plugins/core` | the tools |
| `nodejs/src/dashboard` | the web dashboard |
| `python/services/ModernAgentOrchestrator.py`, `python/agents` | routing and the five agents |

## Privacy

Messages, contacts and the WhatsApp session are stored under `data/` on the machine that runs the bot, and never in this repository. Delete the folder to erase them. The text of each message goes to your Azure OpenAI deployment, research queries go to DuckDuckGo and places to wttr.in. If you run the bot with real contacts, their data is your responsibility.

## License

[MIT](LICENSE)
