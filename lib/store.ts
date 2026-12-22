import { pages } from './private-files.ts';
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { mkdirSync, realpathSync, chmodSync, statSync } from 'node:fs';
import { type Library, blank, library } from './model.ts';
export type State = { data: Library; remote: Record<string, string> };
export function openStore(path = process.env.HIEROPHANT_HOME || join(homedir(), '.hierophant')) {
  const dir = resolve(/* turbopackIgnore: true */ path);
  function check(p: string) {
    const rel = relative(process.cwd(), p);
    if (!rel || (!rel.startsWith('..' + '/') && rel !== '..' && !isAbsolute(rel)))
      throw Error('Choose a data directory outside the project.');
  }
  check(dir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  check(realpathSync(dir));
  if (process.platform !== 'win32' && (statSync(dir).mode & 0o077) !== 0)
    throw Error('Use an owner-only directory for the private library.');
  const documents = pages(realpathSync(dir));
  const workspace = join(dir, 'workspace');
  mkdirSync(workspace, { recursive: true, mode: 0o700 });
  const file = join(dir, 'library.sqlite');
  const db = new DatabaseSync(file);
  chmodSync(file, 0o600);
  db.exec(
    'PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS library (id INTEGER PRIMARY KEY, data TEXT NOT NULL)',
  );
  const query = db.prepare('SELECT data FROM library WHERE id=1');
  const save = db.prepare('INSERT OR REPLACE INTO library (id,data) VALUES(1,?)');
  function read(): State {
    const row = query.get();
    const state: State = row ? JSON.parse(String(row.data)) : { data: blank(), remote: {} };
    state.data = library.parse(state.data);
    if (documents.load(state.data)) state.remote = {};
    return state;
  }
  function edit(fn: (s: State) => void) {
    db.exec('BEGIN IMMEDIATE');
    let undo: (() => void) | undefined;
    try {
      const state = read();
      const before = {
        ...state.data,
        environment: { ...state.data.environment, pages: { ...state.data.environment.pages } },
      };
      fn(state);
      undo = documents.save(before, state.data);
      save.run(JSON.stringify(state));
      db.exec('COMMIT');
      return state;
    } catch (e) {
      db.exec('ROLLBACK');
      undo?.();
      throw e;
    }
  }
  return { dir, read, edit, workspace, close: () => db.close() };
}
