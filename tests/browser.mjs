import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, copyFile, chmod, mkdir, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
const home = await mkdtemp(join(tmpdir(), 'hierophant-browser-'));
const port = String(40000 + (process.pid % 10000));
const url = 'http://127.0.0.1:' + port;
await mkdir(join(home, 'workspace'));
await mkdir(join(home, 'project'));
await writeFile(join(home, 'project/demo.js'), 'console.log("Read-only demo")');
const scenario = (v) => writeFile(join(home, 'workspace/scenario'), v);
await scenario('stream');
await copyFile('tests/codex-fake.mjs', join(home, 'codex'));
await chmod(join(home, 'codex'), 0o700);
const server = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port],
  {
    env: { ...process.env, PATH: home + ':' + process.env.PATH, HIEROPHANT_HOME: home },
    stdio: 'inherit',
  },
);
let browser;
try {
  for (let i = 0; i < 80; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(
    (await fetch(url + '/api/library', { headers: { Origin: 'https://invalid.example' } })).status,
    403,
  );
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const p = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  p.setDefaultTimeout(5500);
  const errors = [];
  const marker = crypto.randomUUID();
  p.on('console', (msg) => {
    if (msg.type() === 'error' && /hydrat/i.test(msg.text())) errors.push(msg.text());
  });
  p.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  // Simulate the root and SVG changes Dark Reader makes before React starts.
  await p.addInitScript(() => {
    new MutationObserver(() => {
      if (!document.documentElement) return;
      document.documentElement.dataset.darkreaderMode = 'dynamic';
      document.documentElement.dataset.darkreaderScheme = 'dark';
      for (const icon of document.querySelectorAll('svg:not([data-darkreader-inline-stroke])')) {
        icon.setAttribute('data-darkreader-inline-stroke', '');
        icon.style.setProperty('--darkreader-inline-stroke', 'currentColor');
      }
    }).observe(document, { subtree: true, childList: true });
  });
  await p.goto(url);
  assert.equal(await p.locator('html').getAttribute('data-darkreader-mode'), 'dynamic');
  const button = (name) => p.getByRole('button', { name, exact: true }).first();
  const click = (name) => button(name).click();
  await p.waitForTimeout(400);
  if (process.env.SNAPSHOT) await p.screenshot({ path: '/tmp/h-landing.png' });
  await click('Model and reasoning');
  await p.getByLabel('Save as library default').check();
  await click('Apply');
  await p.waitForFunction(
    async () =>
      (await (await fetch('/api/library')).json()).environment.preferred?.effort === 'low',
  );
  await p.reload();
  await p.getByText('Example 1.2 · Low', { exact: true }).waitFor();
  await click('Model and reasoning');
  await p.getByRole('combobox', { name: 'Model', exact: true }).selectOption('other');
  const effort = p.getByRole('combobox', { name: 'Reasoning level' });
  assert.equal(await effort.inputValue(), 'medium');
  await effort.selectOption('high');
  await click('Apply');
  await p.getByLabel('Message Hierophant').fill('Synthetic prompt');
  await click('Send');
  await p.getByText('Early text.', { exact: true }).waitFor();
  const selected = async () =>
    JSON.parse(await readFile(join(home, 'workspace/selection'), 'utf8'));
  assert.deepEqual(await selected(), ['other', 'high']);
  await writeFile(join(home, 'workspace/selection'), '[]');
  console.log('Simulated Codex turn received');
  await p.reload();
  await click('Synthetic prompt');
  await p.getByText('Early text.', { exact: true }).waitFor();
  await scenario('quiz');
  await click('Quiz me');
  await click('Send');
  const quiz = p.getByRole('dialog', { name: 'Quick quiz' });
  await quiz.waitFor();
  assert.deepEqual(await selected(), ['gpt-1.2-example', 'low']);
  assert.equal(await quiz.getByText('Count two pairs.').count(), 0);
  await quiz.getByLabel('Three').check();
  await p.keyboard.press('Escape');
  await quiz.waitFor({ state: 'hidden' });
  const composer = p.getByLabel('Message Hierophant');
  await composer.fill('Existing draft');
  await p.locator('.quiz-card').click();
  await click('Check answer');
  await quiz.getByText('Not quite').waitFor();
  await click('Try again');
  await quiz.getByLabel('Four').check();
  await click('Check answer');
  await quiz.getByText('Correct').waitFor();
  await click('Add to draft');
  assert.match(await composer.inputValue(), /^Existing draft[\s\S]*My answer: Four/);
  await scenario('recall');
  await composer.fill('Quiz me with free recall');
  await click('Send');
  await quiz.getByLabel('Your answer').fill('4');
  await click('Reveal answer');
  await quiz.getByText('Compare your answer').waitFor();
  await click('Close quiz');
  await scenario('auto');
  await composer.fill('Explain addition');
  await click('Send');
  await quiz.waitFor();
  await click('Close quiz');
  await p.locator('.turn.assistant strong').filter({ hasText: 'Addition' }).waitFor();
  assert.equal(await p.locator('.turn.assistant pre').count(), 0);
  await p.reload();
  await click('Synthetic prompt');
  await p.locator('.quiz-card').last().waitFor();
  assert.equal(await quiz.count(), 0);
  await scenario('stop');
  await click('Model and reasoning');
  await p.getByRole('combobox', { name: 'Model', exact: true }).selectOption('other');
  assert.equal(await effort.inputValue(), 'medium');
  await effort.selectOption('high');
  await click('Apply');
  await p.getByLabel('Message Hierophant').fill('Synthetic prompt');
  await click('Send');
  await p.getByText('Early', { exact: true }).waitFor();
  assert.deepEqual(await selected(), ['other', 'high']);
  await click('Stop');
  await p.getByText('Reply interrupted').waitFor();
  assert.match(await readFile(join(home, 'workspace/calls'), 'utf8'), /thread.resume/);
  await click('New conversation');
  assert.equal(await p.locator('.welcome h1').innerText(), "What's on your mind?");
  assert.equal(await p.locator('.welcome pre:visible, .welcome img').count(), 0);
  assert.equal(await p.locator('.welcome .pill:visible').count(), 0);
  await click('Memory & data');
  await click('Read an example');
  await p.locator('.katex').first().waitFor();
  await click('Open in scratchpad');
  await click('Run code');
  await p.waitForFunction(() => document.querySelector('.lab-output')?.value.includes('Lima'));
  await click('Share output');
  assert.match(await p.getByLabel('Message Hierophant').inputValue(), /Lima/);
  await click('Project tab');
  await p.locator('.project input').setInputFiles(join(home, 'project'));
  await p.locator('.project select').selectOption('0');
  await click('Read locally');
  await p.getByText('console.log("Read-only demo")').waitFor();
  await click('Revoke access');
  assert.equal(await p.locator('.project pre').count(), 0);
  await p.locator('.toolnav [title="Close workspace"]').click();
  await p.locator('[title="Save passage to Grimoire"]').first().click();
  if (!(await p.getByPlaceholder('Give the claim a short title').isVisible()))
    await click('Save selected passage');
  await p.getByPlaceholder('Give the claim a short title').fill('Shared data');
  await click('Save claim');
  await p.getByText('Shared data').first().waitFor();
  await click('Knowledge graph');
  await p.getByText('Shared data').first().waitFor();
  await click('Memory & data');
  await p.getByPlaceholder('Interests, preferences, or context to remember…').fill(marker);
  await p.getByText('Personalization', { exact: true }).click();
  await p.getByLabel('Private page').selectOption('profile/ambitions');
  await p.getByLabel('Ambitions', { exact: true }).fill('Study waves');
  await p.locator('.preferences summary').filter({ hasText: 'Knowledge sources' }).click();
  await p.getByLabel('Add document').setInputFiles({
    name: 'example.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('Ocean tides and currents'),
  });
  await p.getByLabel('Share excerpts').check();
  await click('Save memory');
  await p.locator('.overlay').waitFor({ state: 'hidden' });
  await click('New conversation');
  await composer.fill('What causes tides?');
  const stale = await p.evaluate(async () => {
    const post = (body) =>
      fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const { revision } = await (
      await post({ op: 'inspect', id: 'stale', text: 'Before', research: false })
    ).json();
    return (
      await post({
        op: 'send',
        id: 'stale',
        requestId: 'test',
        text: 'After',
        review: { revision, research: false, omit: [] },
      })
    ).status;
  });
  assert.equal(stale, 409);
  await click('Inspect context and research');
  await p.getByLabel('Include Shared profile').uncheck();
  await p.getByLabel('Include Ambitions').waitFor();
  await p.getByLabel(/Include example.md/).waitFor();
  await p.getByLabel('Research with live web search').check();
  await p.getByLabel('Include Ambitions').waitFor({ state: 'hidden' });
  await scenario('research');
  await click('Send for research');
  await p.getByText(/No completed web search was reported/).waitFor();
  await scenario('stream');
  console.log('Private pages, document retrieval and isolated research passed');
  await p.reload();
  await click('Memory & data');
  assert.equal(await p.locator('.settings:visible textarea').first().inputValue(), marker);
  await click('Close');
  await click('When copies share an address');
  await p.locator('[title="Exclude from future context and search"]').first().click();
  await p.getByText('Excluded', { exact: true }).waitFor();
  await click('Memory & data');
  const download = p.waitForEvent('download');
  await click('Export JSON');
  const exported = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(exported.notes.length, 0);
  assert.equal(exported.environment.sources.length, 0);
  assert.equal(exported.environment.pages['profile/ambitions'], 'Study waves');
  assert.equal(exported.threads.find((t) => t.id === 'sample').messages.length, 3);
  await p.getByLabel('Backup passphrase').fill('synthetic test password');
  const protectedDownload = p.waitForEvent('download');
  await click('Encrypted full backup');
  const sealed = await (await protectedDownload).path();
  assert.ok(!(await readFile(sealed, 'utf8')).includes(marker));
  const full = p.waitForEvent('download');
  await click('Full backup');
  const original = await (await full).path();
  await click('Close');
  await p.locator('[title="Include in future context"]').first().click();
  await p.locator('[title="Include in future context"]').waitFor({ state: 'hidden' });
  await click('Memory & data');
  p.once('dialog', (d) => d.accept());
  assert.equal(JSON.parse(await readFile(original, 'utf8')).environment.sources.length, 1);
  await p.getByLabel('Backup passphrase').fill('synthetic test password');
  await p.getByLabel('Restore backup').setInputFiles(sealed);
  await p.locator('.overlay .settings').waitFor({ state: 'hidden' });
  await click('Memory & data');
  await p.locator('.preferences summary').filter({ hasText: 'Knowledge sources' }).click();
  assert.equal(await p.getByLabel('Share excerpts').isChecked(), false);
  const file = {
    name: '000000012.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        time: new Date().toISOString(),
        turn: { after: 11, note: 'Synthetic checkpoint' },
      }),
    ),
  };
  await p.locator('.settings input[type=file]').last().setInputFiles(file);
  await click('Import 1 summaries');
  await click('Checkpoint 12 · Summary');
  await p.getByText('Synthetic checkpoint').waitFor();
  await click('Memory & data');
  await p.locator('.settings input[type=file]').last().setInputFiles(file);
  await p.getByText('Preview ready.', { exact: false }).waitFor();
  assert.equal(await button('Import 1 summaries').count(), 0);
  await click('Close');
  await p.reload();
  await p.waitForTimeout(300);
  assert.equal(await button('Checkpoint 12 · Summary').count(), 1);
  const { execFileSync } = await import('node:child_process');
  try {
    execFileSync('grep', ['-rlF', marker, 'app', 'components', 'lib', '.next/static'], {
      stdio: 'pipe',
    });
    throw Error('Marker in source or static output');
  } catch (e) {
    assert.equal(e.status, 1);
  }
  console.log('Redacted export, full restore, checkpoint retry and private marker checks passed');
  await p.setViewportSize({ width: 390, height: 800 });
  await p.reload();
  await p.waitForTimeout(300);
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= 390));
  assert.deepEqual(errors, []);
  console.log(
    'Resume, interrupt, Markdown, math, lab, project, claims, memory and mobile checks passed',
  );
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  await rm(home, { recursive: true, force: true });
}
