import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrganizer, parseOrganization } from '../src/organizer.js';

const source = 'Mina will test the export by 2026-12-22. This is high priority.';
const draft = (changes = {}) => ({
  title:'Test the export', taskQuote:source, owner:'Mina', ownerQuote:'Mina will test',
  dueDate:'2026-12-22', dueDateQuote:'by 2026-12-22', priority:'high', priorityQuote:'high priority',
  ...changes,
});
const output = (...tasks) => JSON.stringify({ summary:'The export needs testing.', tasks });

test('local Ollama request uses a JSON schema and sends only the current note', async () => {
  const organize = createOrganizer({ fetchImpl:async (url, request) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat');
    assert.equal(request.redirect, 'error');
    const body = JSON.parse(request.body);
    assert.equal(body.model, 'qwen2.5:3b');
    assert.equal(body.stream, false);
    assert.equal(body.format.type, 'object');
    assert.deepEqual(body.messages.map((message) => message.role), ['system','user']);
    assert.equal(body.messages[1].content, source);
    return Response.json({ message:{ content:output(draft()) } });
  } });
  assert.deepEqual(await organize(source), { summary:'The export needs testing.', tasks:[{
    title:'Test the export', owner:'Mina', dueDate:'2026-12-22', priority:'high', completed:false,
  }] });
});

test('removes date and owner without task-local evidence', () => {
  const altered = draft({ owner:'Jules', ownerQuote:'Jules owns reporting', dueDate:'2026-12-25',
    dueDateQuote:'Reporting is due 2026-12-25', priority:'low', priorityQuote:'low priority' });
  const result = parseOrganization(output(altered, altered), source + ' Jules owns reporting. Reporting is due 2026-12-25.');
  assert.deepEqual(result.tasks, [{
    title:'Test the export', owner:null, dueDate:null, priority:'normal', completed:false,
  }]);
});

test('rejects fabricated task quote, invalid JSON, oversized/invalid output, and preserves zero tasks', () => {
  assert.throws(() => parseOrganization(output(draft({ taskQuote:'invented' })), source));
  assert.throws(() => parseOrganization('not JSON', source));
  assert.throws(() => parseOrganization(JSON.stringify({ summary:'x'.repeat(1201), tasks:[] }), source));
  assert.throws(() => parseOrganization(output(draft({ priority:'impossible' })), source));
  assert.deepEqual(parseOrganization(output(), source).tasks, []);
});

test('invalid calendar values and owner substrings are not stored', () => {
  const newSource = 'Mina will export by 2026-02-30.';
  const task = parseOrganization(output(draft({ taskQuote:newSource, owner:'Min', ownerQuote:'Mina will export',
    dueDate:'2026-02-30', dueDateQuote:'by 2026-02-30', priority:'normal', priorityQuote:null })), newSource).tasks[0];
  assert.equal(task.owner, null);
  assert.equal(task.dueDate, null);
});

test('rejects HTTP errors, truncated output, and cloud-tagged model configurations', async () => {
  await assert.rejects(createOrganizer({ fetchImpl:async () => new Response('', { status:500 }) })(source));
  await assert.rejects(createOrganizer({
    fetchImpl:async () => Response.json({ message:{ content:output(draft()) }, done_reason:'length' }),
  })(source));
  assert.throws(() => createOrganizer({ model:'qwen3.5:cloud' }));
});

test('urgent wording maps to high priority only when quoted within the exact task source', () => {
  const taskQuote = 'Mina will test the export. URGENT.';
  const urgent = draft({ taskQuote, ownerQuote:'Mina will test', priorityQuote:'URGENT' });
  const unsupportedUrgency = draft({ taskQuote:'Mina will test the export.', priorityQuote:'URGENT' });
  assert.equal(parseOrganization(output(urgent), taskQuote).tasks[0].priority, 'high');
  assert.equal(parseOrganization(output(unsupportedUrgency), taskQuote).tasks[0].priority, 'normal');
  assert.equal(parseOrganization(output(draft({ taskQuote, priorityQuote:'URGENT', priority:'low' })), taskQuote).tasks[0].priority, 'normal');
});
