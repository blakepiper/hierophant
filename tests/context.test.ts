import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { blank, library } from '../lib/model.ts';
import { openStore } from '../lib/store.ts';
import { digest, sourceStatus } from '../lib/private-files.ts';
import { inspect, assemble } from '../lib/context.ts';
import { safeDocument } from '../lib/environment.ts';
import { seal, unpack, serialize } from '../lib/backup.ts';

test('private pages migrate, round trip, and invalidate stale continuation after external edits', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pages-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const db = openStore(root);
  t.after(() => db.close());
  db.edit(({ data, remote }) => {
    data.profile = 'Synthetic background';
    data.environment.pages['profile/ambitions'] = 'Understand tides';
    remote.topic = 'session';
  });
  const file = join(root, 'profile/ambitions.md');
  assert.equal(readFileSync(file, 'utf8'), 'Understand tides');
  assert.equal(statSync(file).mode & 0o077, 0);
  assert.equal(db.read().remote.topic, 'session');
  writeFileSync(file, 'Understand waves');
  assert.deepEqual(db.read().remote, {});
  assert.equal(db.read().data.environment.pages['profile/ambitions'], 'Understand waves');
  const { environment, ...legacy } = blank();
  assert.deepEqual(library.parse(legacy).environment, environment);
});
test('retrieval honors scope, exclusions, provenance, review and isolated research', () => {
  const data = blank();
  data.profile = 'Personal note';
  data.threads.push({
    id: 'other',
    title: 'earlier',
    updated: 0,
    messages: [
      { id: 'a', role: 'user', text: 'Waves move water' },
      { id: 'b', role: 'assistant', excluded: true, text: 'waves private' },
      { id: 'c', role: 'archive', text: 'waves archive' },
      { id: 'd', role: 'assistant', status: 'pending', text: 'waves pending' },
    ],
  });
  data.notes.push(
    { id: 'one', source: 'a', title: 'Waves', text: 'Observation', links: [], evidence: 'applied' },
    { id: 'two', source: 'b', title: 'Waves', text: 'hidden', links: [] },
  );
  const preview = () => inspect(data, '', 'new', 'Waves?', false);
  assert.equal(preview().sections.length, 1);
  data.environment.recall = true;
  const p = preview();
  assert.deepEqual(
    p.sections.map((s) => s.id),
    ['shared', 'message/a', 'claim/one'],
  );
  assert.equal(
    assemble(
      p.sections,
      'Waves?',
      p.sections.map((s) => s.id),
    ),
    'Waves?',
  );
  data.threads[0].messages[0].excluded = true;
  assert.notEqual(preview().revision, p.revision);
  assert.equal(preview().sections.length, 1);
  assert.deepEqual(inspect(data, '', 'new', 'Waves?', true).sections, []);
});
test('linked source changes require approval and sensitive text is rejected', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'linked-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, 'lesson.md'),
    text = 'A tide pool',
    name = 'Ocean';
  writeFileSync(file, text);
  writeFileSync(join(root, 'sources.json'), JSON.stringify({ [name]: file }));
  const data = blank();
  data.environment.sources.push({
    name,
    text,
    fingerprint: digest(text),
    date: '2026-01-01',
    enabled: true,
  });
  const preview = () => inspect(data, root, 'thread', 'tide', false);
  assert.equal(preview().sections.length, 1);
  assert.equal(sourceStatus(root, name, digest(text)), 'Current');
  writeFileSync(file, 'Different tide');
  assert.equal(preview().sections.length, 0);
  assert.equal(preview().warnings.length, 1);
  assert.equal(safeDocument('.env', 'ignored'), false);
  assert.equal(safeDocument('sample.md', 'password=synthetic-value'), false);
});
test('portable backup authentication, old format and redaction', async () => {
  const data = blank();
  data.environment.pages['profile/identity'] = 'synthetic marker';
  data.environment.sources.push({ name: 'lesson', text: 'waves', date: 'today', enabled: true });
  const encrypted = await seal(JSON.stringify(data), 'test-only phrase');
  assert.ok(!encrypted.includes('synthetic marker'));
  await assert.rejects(unpack(encrypted, 'different phrase'));
  assert.deepEqual((await unpack(encrypted, 'test-only phrase')).data, data);
  assert.equal((await unpack(serialize(data, false), '')).data.environment.sources.length, 0);
});
