import express from 'express';
import cors from 'cors';
import { LIMITS, isId, isObject, isText, taskChanges } from './validation.js';

export function createApp({ repository, organize, frontendOrigin }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(cors({ origin:frontendOrigin ?? ['http://localhost:5173', 'http://127.0.0.1:5173'], methods:['GET','POST','PATCH'] }));
  app.use(express.json({ limit:'64kb' }));

  app.get('/api/notes', async (_req, res) => {
    res.json({ notes:await repository.listNotes() });
  });
  app.post('/api/notes', async (req, res) => {
    if (!isObject(req.body) || Object.keys(req.body).length !== 1 || !isText(req.body.text, LIMITS.text)) {
      return res.status(400).json({ error:'Enter note text (1–10,000 characters).' });
    }
    const { text } = req.body;
    let output;
    try {
      output = await organize(text);
    } catch {
      return res.status(503).json({
        error:'The local AI could not organize the note. Check that Ollama is running and the configured model is installed, then retry. The note was not saved.',
      });
    }
    return res.status(201).json({ note:await repository.createNote({ ...output, text }) });
  });
  app.get('/api/tasks', async (_req, res) => {
    res.json({ tasks:await repository.listTasks() });
  });
  app.patch('/api/tasks/:id', async (req, res) => {
    if (!isId(req.params.id)) return res.status(400).json({ error:'Invalid task ID.' });
    const changes = taskChanges(req.body);
    if (!changes) return res.status(400).json({ error:'Provide valid task fields. Use YYYY-MM-DD for dates, or null to clear dates and owners.' });
    const task = await repository.updateTask(req.params.id, changes);
    if (!task) return res.status(404).json({ error:'Task not found.' });
    return res.json({ task });
  });

  app.use((_req, res) => res.status(404).json({ error:'Not found.' }));
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error:'Invalid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error:'Request is too large.' });
    if (err.status === 415) return res.status(415).json({ error:'Unsupported request encoding.' });
    return res.status(500).json({ error:'The request could not be completed. Check the local database and try again.' });
  });
  return app;
}
