'use client';
import { seal, unpack, serialize } from '../lib/backup';
import Personalization from './Personalization';
import { useState } from 'react';
import { legacy, type Library, type Action, type Conversation } from '../lib/model';
import { X, Trash2 } from 'lucide-react';
export default function Settings({
  data,
  save,
  close,
}: {
  data: Library;
  save: (a: Action) => Promise<boolean>;
  close: () => void;
}) {
  const [password, setPassword] = useState('');
  const [environment, setEnvironment] = useState(data.environment),
    [notes, setNotes] = useState(data.notes);
  const [profile, setProfile] = useState(data.profile),
    [journal, setJournal] = useState(data.journal),
    [entry, setEntry] = useState(''),
    [preview, setPreview] = useState<Conversation[]>([]),
    [status, setStatus] = useState('');
  async function load(files: File[], restore = false) {
    try {
      if (!files.length) return;
      if (files.reduce((s, f) => s + f.size, 0) > (restore ? 32e6 : 22e6)) throw Error();
      if (restore) {
        const { data: backup, artifacts } = await unpack(await files[0].text(), password);
        if (
          confirm(
            'Replace this library with ' +
              backup.threads.length +
              ' conversations and ' +
              backup.notes.length +
              ' notes? This replaces personal pages and local simulations. Source sharing and recall will be disabled.',
          ) &&
          (await save({ op: 'restore', data: backup }))
        ) {
          for (const key of Object.keys(localStorage))
            if (key.startsWith('hierophant.lab.visual.')) localStorage.removeItem(key);
          for (const item of artifacts) localStorage.setItem(item.key, JSON.stringify(item.value));
          close();
        }
      } else {
        const items = await Promise.all(files.map(async (f) => legacy(JSON.parse(await f.text()))));
        setPreview(
          items.filter(
            (t, i) =>
              items.findIndex((v) => v.id === t.id) === i &&
              !data.threads.some((v) => v.id === t.id),
          ),
        );
        setStatus('Preview ready. Existing checkpoints were skipped.');
      }
    } catch {
      setStatus(
        restore
          ? 'Check backup format, passphrase and size (32 MB maximum).'
          : 'Choose valid JSON records totaling under 22 MB.',
      );
    }
  }
  async function backup(full = false, encrypt = false) {
    try {
      const raw = serialize(data, full);
      if (new Blob([raw]).size > 22000000) {
        setStatus('Backup exceeds the 22 MB portable limit. Use a private filesystem backup.');
        return;
      }
      const content = encrypt ? await seal(raw, password) : raw;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
      link.download = encrypt ? 'hierophant-backup-encrypted.json' : 'hierophant-backup.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    } catch {
      setStatus('Could not create backup. Check local simulation data and browser support.');
    }
  }
  return (
    <div className="overlay" onClick={close}>
      <section
        className="settings"
        role="dialog"
        aria-modal="true"
        aria-label="Memory and data"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="icon float" onClick={close} aria-label="Close">
          <X />
        </button>
        <h2>Memory & data</h2>
        <p>
          Your library and Markdown pages live on this machine. Messages, preferences, up to three
          journal entries and selected context can go to OpenAI. Use the eye in the composer to
          inspect a turn. Codex keeps its own history.
        </p>
        <label>
          Shared profile
          <textarea
            maxLength={8000}
            value={profile}
            onChange={(e) => setProfile(e.target.value)}
            placeholder="Interests, preferences, or context to remember…"
          />
        </label>
        <Personalization
          value={environment}
          onChange={setEnvironment}
          data={data}
          notes={notes}
          setNotes={setNotes}
        />
        <label>
          Journal
          <textarea
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            placeholder="What’s worth carrying forward?"
          />
        </label>
        {journal
          .slice()
          .reverse()
          .map((j) => (
            <div className="entry" key={j.id}>
              <button
                className="icon float"
                aria-label="Remove journal entry"
                onClick={() => setJournal(journal.filter((v) => v.id !== j.id))}
              >
                <Trash2 />
              </button>
              <small>{j.date.slice(0, 10)}</small>
              <p>{j.text}</p>
            </div>
          ))}
        <button
          className="solid"
          onClick={async () => {
            if (
              await save({
                op: 'memory',
                before: {
                  environment: data.environment,
                  profile: data.profile,
                  journal: data.journal,
                  notes: data.notes,
                },
                profile,
                environment,
                notes,
                journal: entry.trim()
                  ? [
                      ...journal,
                      {
                        id: crypto.randomUUID(),
                        date: new Date().toISOString(),
                        text: entry.trim(),
                      },
                    ]
                  : journal,
              })
            )
              close();
          }}
        >
          Save memory
        </button>
        <hr />
        <h3>Sample conversation</h3>
        <button
          className="pill"
          onClick={async () => {
            if (await save({ op: 'example' })) close();
          }}
        >
          Read an example
        </button>
        <hr />
        <h3>Local backup</h3>
        <p>
          Exports omit excluded messages, their attached claims and source snapshots. Full backups
          include them. Restore disables recall and source sharing and drops file links. Review
          manually copied content and keep files private. Restoring starts fresh Codex sessions from
          the saved reading copies.
        </p>
        <button className="pill" onClick={() => backup()}>
          Export JSON
        </button>{' '}
        <button className="pill" onClick={() => backup(true)}>
          Full backup
        </button>{' '}
        <label className="pill">
          Restore backup
          <input
            hidden
            type="file"
            accept=".json"
            onChange={(e) => load(Array.from(e.target.files || []), true)}
          />
        </label>
        <hr />
        <label>
          Backup passphrase
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="pill" disabled={password.length < 12} onClick={() => backup(true, true)}>
          Encrypted full backup
        </button>
        <p>
          Use at least 12 characters. Enter the same passphrase before choosing Restore backup. No
          recovery is available. The two export buttons above save plaintext.
        </p>
        <hr />
        <h3>Import earlier checkpoints</h3>
        <p>
          Select numbered JSON files from the old player/turns directory. These are summaries.
          Nothing is sent to a model on import.
        </p>
        <label className="pill">
          Preview files
          <input
            hidden
            type="file"
            multiple
            accept=".json"
            onChange={(e) => load(Array.from(e.target.files || []))}
          />
        </label>
        <p role="status">{status}</p>
        {preview.map((t) => (
          <details key={t.id}>
            <summary>{t.title}</summary>
            <p>{t.messages[0].text}</p>
          </details>
        ))}
        {!!preview.length && (
          <button
            className="solid"
            onClick={async () => {
              if (await save({ op: 'import', threads: preview })) close();
            }}
          >
            Import {preview.length} summaries
          </button>
        )}
      </section>
    </div>
  );
}
