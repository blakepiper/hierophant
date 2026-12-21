import assert from 'node:assert/strict';
import { chmod, copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { runCodex } from '../lib/codex.ts';

async function fixture(t: TestContext, scenario: string, opts: { threadId?: string } = {}) {
  const workspace = await mkdtemp(join(tmpdir(), 'hierophant-test-'));
  const executable = join(workspace, 'codex');
  await copyFile(new URL('./codex-fake.mjs', import.meta.url), executable);
  await chmod(executable, 0o700);
  await writeFile(join(workspace, 'scenario'), scenario);
  const prior = process.env.PATH;
  process.env.PATH = workspace + delimiter + prior;
  t.after(async () => {
    if (prior === undefined) delete process.env.PATH;
    else process.env.PATH = prior;
    await rm(workspace, { recursive: true, force: true });
  });
  const threads: string[] = [];
  const deltas: string[] = [];
  const controller = new AbortController();
  const turn = runCodex({
    workspace,
    signal: controller.signal,
    prompt: 'Synthetic prompt',
    threadId: opts.threadId,
    onThread: (id) => threads.push(id),
    onDelta: (delta) => {
      deltas.push(delta);
      if (scenario === 'stop') controller.abort();
    },
  });
  const calls = async () => JSON.parse(await readFile(join(workspace, 'calls'), 'utf8'));
  return { turn, calls, threads, deltas };
}

test('streams early deltas and ignores stale or repeated completion events', async (t) => {
  const { turn, calls, threads, deltas } = await fixture(t, 'stream');
  await turn;
  assert.deepEqual(threads, ['local-thread']);
  assert.deepEqual(deltas, ['Early', ' text', '.']);
  assert.deepEqual(await calls(), [
    'initialize',
    'initialized',
    'config/read',
    'account/read',
    'account/rateLimits/read',
    'thread/start',
    'turn/start',
  ]);
});

test('resumes only the caller’s saved thread ID in a new process', async (t) => {
  const { turn, calls } = await fixture(t, 'stream', { threadId: 'local-thread' });
  await turn;
  assert.deepEqual((await calls()).slice(-2), ['thread/resume', 'turn/start']);
});

test('stops the active turn and keeps only the partial response', async (t) => {
  const { turn, calls, deltas } = await fixture(t, 'stop');
  await assert.rejects(turn, { name: 'AbortError' });
  assert.deepEqual(deltas, ['Early']);
  assert.equal((await calls()).at(-1), 'turn/interrupt');
});

for (const [scenario, error] of [
  ['provider', /required provider and sandbox/],
  ['auth', /Sign in/],
  ['capacity', /included usage/],
  ['credits', /included usage/],
  ['sandbox', /required permissions/],
] as const) {
  test(`blocks a model request when preflight fails for ${scenario}`, async (t) => {
    const { turn, calls } = await fixture(t, scenario);
    await assert.rejects(turn, error);
    assert.ok(!(await calls()).includes('turn/start'));
  });
}

for (const [scenario, error] of [
  ['exit', /exited before/],
  ['rpc', /Codex turn\/start failed/],
  ['failed', /reported that the turn failed/],
] as const) {
  test(`does not resubmit after ${scenario}`, async (t) => {
    const { turn, calls } = await fixture(t, scenario);
    await assert.rejects(turn, error);
    assert.equal((await calls()).filter((method: string) => method === 'turn/start').length, 1);
  });
}
