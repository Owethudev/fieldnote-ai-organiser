import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { createRepository } from '../src/repository.js';

const uri = process.env.TEST_MONGODB_URI;
test('local Mongo atomically stores a note with tasks and updates just the selected task', {
  skip:!uri && 'Set TEST_MONGODB_URI to enable disposable loopback Mongo integration',
}, async () => {
  if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::[0-9]+)?\/?$/.test(uri)) {
    throw new Error('TEST_MONGODB_URI must be a loopback MongoDB URI without credentials, options, or a database name.');
  }
  const dbName = 'innoverse_test_' + randomUUID().replaceAll('-', '');
  const connection = mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS:5000 });
  try {
    await connection.asPromise();
    const repo = createRepository(connection);
    const note = await repo.createNote({ text:'Test export and review access.', summary:'Two actions.', tasks:[
      { title:'Test export' }, { title:'Review access' },
    ] });
    assert.equal(note.tasks.length, 2);
    assert.equal(note.tasks[0].noteId, note.id);
    const [first, second] = note.tasks;
    const results = await Promise.all([
      repo.updateTask(first.id, { dueDate:'2028-02-29', completed:true }),
      repo.updateTask(second.id, { title:'Review team access', owner:'Mina' }),
    ]);
    assert.equal(results[0].completed, true);
    assert.equal(results[1].owner, 'Mina');
    const [updated] = await repo.listNotes();
    assert.deepEqual(updated.tasks.map((task) => task.title), ['Test export','Review team access']);
    assert.equal(updated.tasks[0].dueDate, '2028-02-29');
    assert.equal(updated.tasks[1].completed, false);
    assert.equal((await repo.listTasks()).length, 2);
    assert.equal(await repo.updateTask('f'.repeat(24), { completed:true }), null);
  } finally {
    if (connection.readyState === 1) await connection.dropDatabase();
    await connection.close();
  }
});
