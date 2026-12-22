import { readFileSync, realpathSync, lstatSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { openStore } from '../lib/store.ts';
import { atomic, bindings, digest } from '../lib/private-files.ts';
import { environment, safeDocument } from '../lib/environment.ts';

const [name, path] = process.argv.slice(2);
if (!name || !path || ['__proto__', 'constructor', 'prototype'].includes(name))
  throw Error('Usage: npm run source -- "Display name" /absolute/path/to/file');
const store = openStore();
try {
  const map = bindings(store.dir);
  let text = '';
  if (path === '--remove') delete map[name];
  else {
    const file = resolve(path);
    const stat = lstatSync(file);
    if (
      file !== realpathSync(file) ||
      !stat.isFile() ||
      stat.size > 1200000 ||
      !/\.(mdx?|txt|rst|csv|html|py|tsx?|jsx?|go|rs|java|c|cpp|sql)$/i.test(file)
    )
      throw Error('Select a small plain text file without symlinks.');
    text = readFileSync(file, 'utf8').trim();
    if (!safeDocument(basename(file), text) || !safeDocument(name, text))
      throw Error('Check file for private data.');
    map[name] = file;
  }
  store.edit((state) => {
    const sources = state.data.environment.sources.filter((s) => s.name !== name);
    if (path !== '--remove') {
      sources.push({
        name,
        text,
        date: new Date().toISOString(),
        fingerprint: digest(text),
        enabled: false,
      });
    }
    const parsed = environment.safeParse({ ...state.data.environment, sources });
    if (!parsed.success) throw Error('Check name, document and library size limits.');
    state.data.environment = parsed.data;
    state.remote = {};
    atomic(join(store.dir, 'sources.json'), JSON.stringify(map, null, 2));
  });
  console.log(
    path === '--remove'
      ? 'Removed.'
      : 'Snapshot saved locally. Review and enable sharing under Memory & data.',
  );
} finally {
  store.close();
}
