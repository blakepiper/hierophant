import { useState, useEffect } from 'react';
import {
  documents,
  keys,
  safeDocument,
  environment,
  evidenceLabels,
  type Environment,
} from '../lib/environment';
import type { Library } from '../lib/model';

export default function Personalization({
  value,
  onChange,
  data,
  notes,
  setNotes,
}: {
  value: Environment;
  onChange: (next: Environment) => void;
  data: Library;
  notes: Library['notes'];
  setNotes: (next: Library['notes']) => void;
}) {
  const [page, setPage] = useState(keys[0]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    fetch('/api/library?sources')
      .then((r) => r.json())
      .then(setStatuses)
      .catch(() => setNotice('Could not check registered files.'));
  }, []);
  async function importFile(file: File) {
    try {
      if (
        file.size > 1200000 ||
        !/\.(txt|mdx?|rst|csv|html|py|tsx?|jsx?|go|rs|java|c|cpp|sql)$/i.test(file.name)
      )
        throw Error();
      const text = await file.text();
      if (!safeDocument(file.name, text)) throw Error();
      const next = environment.parse({
        ...value,
        sources: [
          ...value.sources,
          { name: file.name, text, date: new Date().toISOString(), enabled: false },
        ],
      });
      onChange(next);
      setNotice('Snapshot ready. Review before enabling excerpts.');
    } catch {
      setNotice(
        'Choose a unique, non-sensitive text document up to 300,000 characters. Check the 50 file and 3 million character limits.',
      );
    }
  }
  const suggestions = data.threads
    .filter((t) => !t.example)
    .flatMap((t) =>
      t.messages.filter(
        (m) =>
          m.role === 'user' &&
          !m.excluded &&
          !m.status &&
          !notes.some((n) => n.source === m.id) &&
          /my answer:|i (learned|understand|realized|figured out|solved|struggle|want to learn)/i.test(
            m.text,
          ),
      ),
    )
    .slice(0, 6);
  return (
    <>
      <details className="preferences">
        <summary>Personalization</summary>
        <p>
          Standing pages go to Codex with new chats. Knowledge pages, open questions and
          observations supply matching excerpts only. Save memory to apply changes.
        </p>
        <label>
          Private page
          <select value={page} onChange={(e) => setPage(keys[e.target.selectedIndex])}>
            {keys.map((k) => (
              <option value={k} key={k}>
                {documents[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {documents[page]}
          <textarea
            rows={6}
            maxLength={8000}
            value={value.pages[page] ?? ''}
            onChange={(e) =>
              onChange({ ...value, pages: { ...value.pages, [page]: e.target.value } })
            }
          />
        </label>
        <label>
          Popup quizzes
          <select
            value={value.quizzes}
            onChange={(e) =>
              onChange({ ...value, quizzes: e.target.value as Environment['quizzes'] })
            }
          >
            <option value="adaptive">When useful</option>
            <option value="requested">Only when requested</option>
            <option value="off">Off</option>
          </select>
        </label>
      </details>
      <details className="preferences">
        <summary>Learning & recall</summary>
        <label>
          <input
            type="checkbox"
            checked={value.recall}
            onChange={(e) => onChange({ ...value, recall: e.target.checked })}
          />{' '}
          Share matching history and source-linked claims with Codex
        </label>
        <p>
          Local suggestions come from phrases in your messages. Review the passage and edit the
          observation before saving. Manage saved evidence in the Grimoire.
        </p>
        {!suggestions.length && (
          <small>No suggestions yet. Bookmark a passage in chat to record evidence.</small>
        )}
        {suggestions.map((m) => (
          <Suggestion
            key={m.id}
            text={m.text}
            save={(title, text, evidence) =>
              setNotes([
                ...notes,
                { id: crypto.randomUUID(), title, text, source: m.id, evidence, links: [] },
              ])
            }
          />
        ))}
      </details>
      <details className="preferences">
        <summary>Knowledge sources · {value.sources.length}</summary>
        <p>
          Add a text snapshot or register a file with <code>npm run source</code>. Check for
          confidential material yourself. Sharing sends matching passages and the display name to
          OpenAI. Changed linked files are skipped.
        </p>
        {value.sources.map((s, index) => (
          <div className="source-item" key={s.name}>
            <details>
              <summary>
                {s.name}{' '}
                <small>
                  {s.date.slice(0, 10)} ·{' '}
                  {s.fingerprint
                    ? (statuses[data.environment.sources.findIndex((t) => t.name === s.name)] ??
                      'Checking')
                    : 'Snapshot'}
                </small>
              </summary>
              <pre>{s.text}</pre>
            </details>
            <label>
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={(e) =>
                  onChange({
                    ...value,
                    sources: value.sources.map((item, i) =>
                      i === index ? { ...item, enabled: e.target.checked } : item,
                    ),
                  })
                }
              />{' '}
              Share excerpts
            </label>
            <button
              className="pill"
              onClick={() =>
                onChange({ ...value, sources: value.sources.filter((item) => item !== s) })
              }
            >
              Remove snapshot
            </button>
          </div>
        ))}
        <label className="pill">
          Add document
          <input
            type="file"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importFile(file);
              e.target.value = '';
            }}
          />
        </label>
        <p role="status">{notice}</p>
      </details>
    </>
  );
}
function Suggestion({
  text,
  save,
}: {
  text: string;
  save: (title: string, value: string, evidence: keyof typeof evidenceLabels) => void;
}) {
  const [title, setTitle] = useState(''),
    [body, setBody] = useState(text.slice(0, 500)),
    [level, setLevel] = useState<keyof typeof evidenceLabels>('unknown');
  return (
    <details>
      <summary>{text.slice(0, 80)}</summary>
      <pre>{text}</pre>
      <label>
        Capability
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Observation
        <textarea value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label>
        Evidence
        <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
          {Object.entries(evidenceLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <button
        className="pill"
        disabled={!title.trim() || !body.trim()}
        onClick={() => save(title, body, level)}
      >
        Add to pending changes
      </button>
    </details>
  );
}
