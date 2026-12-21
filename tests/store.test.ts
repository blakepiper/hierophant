import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../lib/store.ts';
import { example, legacy, library } from '../lib/model.ts';
test('store survives restart and rolls back a failed update', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hierophant-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const first = openStore(dir);
  first.edit(({ data }) => {
    data.threads.push(example());
    data.profile = 'Example';
  });
  assert.throws(() =>
    first.edit(({ data }) => {
      data.profile = 'bad';
      throw Error('abort');
    }),
  );
  const backup = JSON.stringify(first.read().data);
  first.close();
  const second = openStore(dir);
  assert.equal(second.read().data.profile, 'Example');
  assert.deepEqual(library.parse(JSON.parse(backup)), second.read().data);
  assert.equal(statSync(join(dir, 'library.sqlite')).mode & 0o077, 0);
  second.close();
});
test('disallows private storage in checkout', () =>
  assert.throws(() => openStore(process.cwd()), /outside/));
test('checkpoint identity is stable and summaries stay labeled', () => {
  const record = {
    time: new Date().toISOString(),
    turn: { after: 7, user: 'A question', reply: 'An answer' },
  };
  assert.deepEqual(legacy(record), legacy(record));
  assert.equal(legacy(record).id, 'checkpoint-8');
  assert.equal(legacy(record).messages[0].role, 'summary');
  assert.throws(() => legacy({ time: 'bad', turn: { after: 1 } }));
});
import { mergeLegacy, readLegacy } from '../lib/migrate.ts';
import { blank } from '../lib/model.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
test('legacy migration imports only specified records and survives retries', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hierophant-migration-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'player/turns'), { recursive: true });
  writeFileSync(join(dir, 'player.md'), 'Example profile');
  const evidence = { note: 'With a hint', assisted: true, result: 'shown', stage: 'understood' };
  writeFileSync(
    join(dir, 'player/turns/000000001.json'),
    JSON.stringify({
      time: new Date().toISOString(),
      turn: {
        after: 0,
        user: 'Example',
        reply: 'Response',
        topics: ['one', 'two'],
        evidence: { one: evidence, two: evidence },
      },
    }),
  );
  const data = blank(),
    source = readLegacy(dir);
  assert.deepEqual(mergeLegacy(data, source), { summaries: 1, notes: 2 });
  assert.equal(data.notes[0].evidence, 'guided');
  assert.deepEqual(data.notes[0].links, ['legacy-two']);
  data.profile = 'Updated';
  assert.deepEqual(mergeLegacy(data, source), { summaries: 0, notes: 0 });
  assert.equal(data.profile, 'Updated');
});

import { mergeHistory, readHistory } from '../lib/history.ts';
test('history backfill preserves active memory and includes earlier observations once', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hierophant-history-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'player/turns'), { recursive: true });
  const put = (file: string, v: unknown) =>
    writeFileSync(join(dir, 'player', file), JSON.stringify(v));
  put('start.json', {
    context: 'Old profile',
    skills: { light: { stage: 'recognized', note: 'Found the prism', source: 'q1' } },
  });
  put('archive.json', [
    { id: 'q1', question: 'Why?', answer: 'Dispersion' },
    { id: 'js1', question: 'Prediction?', user: 'Blue', reply: 'Look again' },
  ]);
  put('turns/000000001.json', {
    time: new Date().toISOString(),
    turn: {
      after: 0,
      insight: 'Rainbows',
      evidence: { light: { stage: 'applied', note: 'Tried two angles', assisted: true } },
    },
  });
  const data = blank();
  data.profile = 'Current';
  data.journal = [{ id: 'one', date: 'today', text: 'Keep' }];
  const history = readHistory(dir);
  assert.equal(mergeHistory(data, history), 3);
  assert.equal(mergeHistory(data, history), 0);
  assert.equal(data.profile, 'Current');
  assert.equal(data.journal[0].text, 'Keep');
  assert.ok(data.threads.every((t) => t.messages.every((m) => m.role === 'archive')));
  const text = data.threads.flatMap((t) => t.messages.map((m) => m.text)).join(' ');
  for (const term of [
    'Old profile',
    'Found the prism',
    'Dispersion',
    'Blue',
    'Look again',
    'Rainbows',
    'Tried two angles',
  ])
    assert.ok(text.includes(term));
});
