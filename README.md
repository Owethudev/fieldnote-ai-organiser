# Fieldnote

A local AI organiser for messy meeting notes and transcripts. Paste a note to get a short summary and suggested action items. Tasks from different notes live on one board, where you can review priorities and due dates, edit details, and mark work done.

Built with the same core stack as SNPL PORT: **React, TypeScript, Vite, Tailwind CSS, Node.js, Express and MongoDB**. Fieldnote is a separate application. It does not call SNPL PORT, and it does not require a paid AI account.

## Run it locally

**Prerequisites:** Node.js 22.12+, npm, [Ollama](https://ollama.com/download), and either Docker Compose or a local MongoDB Community Server. The default model download is about 1.9 GB. A CPU can run it; generation time varies by machine.

1. Start MongoDB with `docker compose up -d mongo`. If MongoDB already runs on port 27017, skip Docker. Use a dedicated database for Fieldnote.
2. Open Ollama on Windows/macOS, or run `ollama serve` on Linux. In another terminal, run `ollama pull qwen2.5:3b`. No API key is needed. For a dedicated local Ollama setup, [disable cloud features](https://docs.ollama.com/faq) in Ollama itself (or set `OLLAMA_NO_CLOUD=1` for the Ollama process and restart it).
3. From the repository root, run `npm run setup` once.
4. Run `npm run dev:api` and `npm run dev:web` in separate terminals. Open [localhost:5173](http://localhost:5173).
5. Paste a note from [the three synthetic samples](samples/). Review the generated summary and tasks before relying on them.

The API defaults to loopback port 4000 and MongoDB to `mongodb://127.0.0.1:27017/innoverse_notes`. Copy [backend/.env.example](backend/.env.example) to `backend/.env` only to override defaults. If first inference times out on a slower CPU, set `OLLAMA_TIMEOUT_MS=120000` and restart the API. Put ISO dates such as `2027-01-08` in your notes when you want dates to populate automatically.

## How it works

```text
React → Express ─→ local Ollama: summary and proposed tasks
              └─→ MongoDB: note and embedded tasks saved together
React ← Express ← MongoDB: note history and cross-note task board
```

- **No invented deadlines.** Extraction asks for source quotations and rejects invalid responses. Owner and date fields stay blank when the proposed value isn't supported by the note. Natural-language deadlines remain blank rather than guessing a specific day. The user can correct fields afterward.
- **One write per note.** A note and its tasks are saved as one MongoDB document, so model failure doesn’t leave a partially created note. Task edits update only the requested fields on the matching task.
- **AI without API charges.** Ollama receives notes over loopback. The project does not use cloud model keys or send notes to an external AI provider.
- **Local, single-user app.** MongoDB contains your original notes in plaintext. This is not an authenticated public service. Do not expose the API, model or database to the internet or commit real meeting notes. Use the included fictional notes for a demo.

## Tests

`npm test` runs backend and frontend regression suites. `npm run build` type-checks and builds the frontend. To include the database integration test, provide the loopback MongoDB URL **without a database name** as `TEST_MONGODB_URI` when running the backend tests. The test creates and removes a uniquely named test database.

PowerShell example, after starting MongoDB:

```powershell
$env:TEST_MONGODB_URI = "mongodb://127.0.0.1:27017"
npm test --prefix backend
```

See [the sample checks](docs/sample-checks.md) for three end-to-end scenarios and expected behavior. Automated tests use controlled model responses for repeatability; they are not a claim that a particular model always extracts every action correctly.

## Use of AI and trade-offs

OpenAI coding assistance was used to help implement and review the exercise, write tests, and build the UI. Ollama is the runtime model. A key correction during implementation was to require supporting quotes before keeping owners and dates: structured JSON alone does not mean the data was actually present in the note. The tests include unsupported values and model outages, and the UI leaves fields editable.

Next improvements would be a review-before-save step, showing the exact source span next to each suggestion, and a local backup/export option. For a hosted multi-user version, authentication, data isolation and deletion controls would come before publishing real notes.

Portfolio example: [SNPL PORT](https://snplport.vercel.app/).
