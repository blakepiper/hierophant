import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { keys, type DocumentKey } from './environment.ts';
import type { Library } from './model.ts';

export function digest(text: string) {
  return createHash('sha256').update(text).digest('hex');
}
export function atomic(file: string, text: string) {
  const tmp = file + '.' + randomUUID();
  writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' });
  renameSync(tmp, file);
}
export function pages(root: string) {
  const files = [...keys, 'profile/shared' as const];
  for (const folder of new Set(files.map((key) => key.split('/')[0]))) {
    const dir = join(root, folder);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (realpathSync(dir) !== dir) throw Error('Private folders must not be symlinks.');
    chmodSync(dir, 0o700);
  }
  function get(data: Library, key: DocumentKey | 'profile/shared') {
    return key === 'profile/shared' ? data.profile : (data.environment.pages[key] ?? '');
  }
  function path(key: string) {
    const file = join(root, key + '.md');
    if (realpathSync(dirname(file)) !== dirname(file)) throw Error('Invalid private folder');
    return file;
  }
  return {
    load(data: Library) {
      let changed = false;
      for (const key of files) {
        const file = path(key);
        if (!existsSync(file)) {
          atomic(file, get(data, key));
          continue;
        }
        const stat = lstatSync(file);
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > 50000)
          throw Error('Invalid private page');
        const text = readFileSync(file, 'utf8');
        if (text.length > 8000) throw Error('Private page exceeds 8000 characters');
        if (text === get(data, key)) continue;
        changed = true;
        if (key === 'profile/shared') data.profile = text;
        else data.environment.pages[key] = text;
      }
      return changed;
    },
    save(before: Library, after: Library) {
      const undo: (() => void)[] = [];
      const rollback = () => undo.reverse().forEach((fn) => fn());
      try {
        for (const key of files) {
          const previous = get(before, key),
            next = get(after, key);
          if (previous === next) continue;
          const file = path(key);
          if (readFileSync(file, 'utf8') !== previous) throw Error('Private page changed');
          atomic(file, next);
          undo.push(() => atomic(file, previous));
        }
        return rollback;
      } catch (e) {
        rollback();
        throw e;
      }
    },
  };
}

// Only the local CLI can grant a path. Browser requests and backups contain snapshots.
export function bindings(root: string): Record<string, string> {
  const file = join(root, 'sources.json');
  if (!existsSync(file)) return {};
  if (!lstatSync(file).isFile()) throw Error('Invalid source registry');
  return JSON.parse(readFileSync(file, 'utf8'));
}
export function sourceStatus(root: string, name: string, fingerprint: string) {
  try {
    const map = bindings(root);
    if (!Object.hasOwn(map, name)) return 'Unlinked';
    const path = map[name];
    if (realpathSync(path) !== path) return 'Unavailable';
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > 1200000) return 'Unavailable';
    return digest(readFileSync(path, 'utf8').trim()) === fingerprint ? 'Current' : 'Changed';
  } catch {
    return 'Unavailable';
  }
}
