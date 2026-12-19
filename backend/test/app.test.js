import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createApp } from '../src/app.js';

const date = '2026-12-20T00:00:00.000Z';
const makeId = () => randomBytes(12).toString('hex');
const organize = async () => ({
  summary:'The export needs testing.',
  tasks:[{ title:'Test export', owner:null, dueDate:null, priority:'normal', completed:false }],
});

async function fixture(t, overrides = {}) {
  const notes = [];
  const repository = {
    createNote:async (data) => {
      const id = makeId();
      const note = { ...data, id, createdAt:date, tasks:data.tasks.map((task) => ({
        ...task, id:makeId(), noteId:id, createdAt:date,
      })) };
      notes.unshift(note);
      return note;
    },
    listNotes:async () => notes,
    listTasks:async () => notes.flatMap((note) => note.tasks),
    updateTask:async (id, changes) => {
      const task = notes.flatMap((note) => note.tasks).find((task) => task.id === id);
      return task ? Object.assign(task, changes) : null;
    },
    ...overrides.repository,
  };
  const server = createApp({ repository, organize:overrides.organize ?? organize }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  return (path, method = 'GET', body) => fetch('http://127.0.0.1:' + server.address().port + path, {
    method, ...(body === undefined ? {} : { headers:{ 'Content-Type':'application/json' },
      body:typeof body === 'string' ? body : JSON.stringify(body) }),
  });
}

test('note + generated task flow and edits stay consistent across endpoints', async (t) => {
  const api = await fixture(t);
  const response = await api('/api/notes', 'POST', { text:'Test export.' });
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { note } = await response.json();
  const [task] = note.tasks;
  assert.equal(task.noteId, note.id);
  assert.equal(note.text, 'Test export.');
  assert.equal(note.summary, 'The export needs testing.');
  const path = '/api/tasks/' + task.id;
  const edits = { title:'Test CSV export', owner:'Mina', dueDate:'2028-02-29', priority:'high', completed:true };
  assert.equal((await api(path, 'PATCH', edits)).status, 200);
  const { tasks } = await (await api('/api/tasks')).json();
  const updatedNotes = (await (await api('/api/notes')).json()).notes;
  assert.deepEqual(tasks, [{ ...task, ...edits }]);
  assert.deepEqual(tasks, updatedNotes[0].tasks);
  assert.equal((await api(path, 'PATCH', { owner:null, dueDate:null })).status, 200);
  const cleared = (await (await api('/api/tasks')).json()).tasks[0];
  assert.equal(cleared.owner, null);
  assert.equal(cleared.dueDate, null);
  assert.equal(cleared.completed, true);
});

test('validation rejects invalid updates and body shapes without invoking AI', async (t) => {
  const api = await fixture(t, { organize:async () => assert.fail('AI should not be called') });
  for (const input of [{ text:' ' }, { text:'a'.repeat(10001) }, { text:'a', apiKey:'x' }, [], '{invalid']) {
    assert.equal((await api('/api/notes', 'POST', input)).status, 400);
  }
  assert.equal((await api('/api/notes', 'POST', { text:'a'.repeat(70000) })).status, 413);
  for (const input of [{ owner:' ' }, { completed:'true' }, { dueDate:'2026-02-29' }, { priority:'urgent' }, { noteId:makeId() }, {}]) {
    assert.equal((await api('/api/tasks/' + makeId(), 'PATCH', input)).status, 400);
  }
  assert.equal((await api('/api/tasks/invalid', 'PATCH', { completed:true })).status, 400);
  assert.equal((await api('/api/tasks/' + makeId(), 'PATCH', { completed:true })).status, 404);
  assert.deepEqual(await (await api('/nope')).json(), { error:'Not found.' });
});

test('AI outage is actionable, does not leak input, and does not persist a draft', async (t) => {
  const api = await fixture(t, {
    organize:async () => { throw new Error('private words'); },
    repository:{ createNote:async () => assert.fail('must not save on AI failure') },
  });
  const response = await api('/api/notes', 'POST', { text:'private words' });
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /Ollama/);
  assert.doesNotMatch(body.error, /private words/);
  assert.deepEqual(await (await api('/api/notes')).json(), { notes:[] });
});

test('persistence failure does not disclose private internals or send a false success', async (t) => {
  const api = await fixture(t, { repository:{ createNote:async () => { throw new Error('DB secret'); } } });
  const res = await api('/api/notes', 'POST', { text:'Test export.' });
  assert.equal(res.status, 500);
  assert.doesNotMatch((await res.json()).error, /DB secret/);
});
