import { readLegacy, mergeLegacy } from '../lib/migrate.ts';
import { openStore } from '../lib/store.ts';
const path = process.argv[2];
if (!path || path.startsWith('--'))
  throw Error('Pass a legacy game directory, optionally followed by --apply.');
const historyOnly = process.argv.includes('--history-only');
if (historyOnly) {
  const { readHistory, mergeHistory } = await import('../lib/history.ts');
  const history = readHistory(path);
  console.log('Historical conversations available:', history.length);
  if (process.argv.includes('--apply')) {
    const store = openStore();
    try {
      store.edit(({ data }) =>
        console.log('Added historical conversations:', mergeHistory(data, history)),
      );
    } finally {
      store.close();
    }
  }
} else {
  const records = readLegacy(path);
  console.log(
    'Available summaries:',
    records.threads.length,
    'Notes:',
    records.notes.length,
    'Profile:',
    Boolean(records.profile),
  );
  if (process.argv[3] === '--apply') {
    const store = openStore();
    try {
      store.edit(({ data }) => console.log('Imported', mergeLegacy(data, records)));
    } finally {
      store.close();
    }
  } else console.log('Preview only. No changes made.');
}
