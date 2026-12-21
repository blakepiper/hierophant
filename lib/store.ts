import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { mkdirSync, realpathSync, chmodSync } from 'node:fs';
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
    if (!row) return { data: blank(), remote: {} };
    const state = JSON.parse(String(row.data));
    return { data: library.parse(state.data), remote: state.remote };
  }
  function edit(fn: (s: State) => void) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const state = read();
      fn(state);
      save.run(JSON.stringify(state));
      db.exec('COMMIT');
      return state;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return { read, edit, workspace, close: () => db.close() };
}
