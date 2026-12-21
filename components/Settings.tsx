'use client';
import { useState } from 'react';
import { legacy, library, type Library, type Action, type Conversation } from '../lib/model';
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
  const [profile, setProfile] = useState(data.profile),
    [journal, setJournal] = useState(data.journal),
    [entry, setEntry] = useState(''),
    [preview, setPreview] = useState<Conversation[]>([]),
    [status, setStatus] = useState('');
  async function load(files: File[], restore = false) {
    try {
      if (!files.length) return;
      if (files.reduce((s, f) => s + f.size, 0) > 22e6) throw Error();
      if (restore) {
        const backup = library.parse(JSON.parse(await files[0].text()));
        if (
          confirm(
            'Replace this library with ' +
              backup.threads.length +
              ' conversations and ' +
              backup.notes.length +
              ' notes? This cannot be undone.',
          ) &&
          (await save({ op: 'restore', data: backup }))
        )
          close();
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
      setStatus('Choose valid JSON records totaling under 22 MB.');
    }
  }
  function backup(full = false) {
    const excluded = new Set(
      data.threads.flatMap((t) => t.messages.filter((m) => m.excluded).map((m) => m.id)),
    );
    const copy = full
      ? data
      : {
          ...data,
          threads: data.threads.map((t) => ({
            ...t,
            messages: t.messages.filter((m) => !m.excluded),
          })),
          notes: data.notes.filter((n) => !excluded.has(n.source)),
        };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' }),
    );
    link.download = 'hierophant-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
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
          Your library lives in a local SQLite database. Messages, the profile and up to three
          recent journal entries can be sent to OpenAI. Codex manages its own history separately.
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
                profile,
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
          Exports omit excluded messages and their attached claims. Full backups include them.
          Review manually copied content and keep files private. Restoring starts fresh Codex
          sessions from the saved reading copies.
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
