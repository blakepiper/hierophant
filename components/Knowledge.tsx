'use client';

import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleAlert,
  FileText,
  GitFork,
  Link,
  Network,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import './knowledge.css';

export type Note = {
  id: string;
  title: string;
  text: string;
  source: string;
  links: string[];
  evidence?: 'guided' | 'independent' | 'unknown';
};

type Passage = { id: string; text: string };
type Mode = 'graph' | 'grimoire' | 'reflection';
type Props = {
  mode: Mode;
  notes: Note[];
  onChange: (notes: Note[]) => void | Promise<void>;
  onJump: (id: string) => void;
  messages: (Passage & { role: string })[];
  selection?: Passage;
};

const evidenceLabels = {
  guided: 'Guided work',
  independent: 'Independent evidence',
  unknown: 'Unknown',
};

const viewContent = {
  graph: {
    title: 'Knowledge graph',
    description: 'Explore the connections between saved claims.',
    Icon: Network,
  },
  grimoire: {
    title: 'Grimoire',
    description: 'Keep a record of claims and the passages that support them.',
    Icon: BookOpen,
  },
  reflection: {
    title: 'Reflection',
    description: 'Review what your saved passages show about your work.',
    Icon: FileText,
  },
};

function newNote(passage?: Passage): Note {
  return {
    id: crypto.randomUUID(),
    title: '',
    text: passage?.text ?? '',
    source: passage?.id ?? '',
    links: [],
    evidence: 'unknown',
  };
}

function ClaimGraph({
  notes,
  selected,
  onSelect,
}: {
  notes: Note[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const nodes = notes.map((note, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / notes.length;
    if (notes.length === 1) return { note, x: 50, y: 50 };
    if (notes.length === 2) return { note, x: 30 + index * 40, y: 50 };
    if (notes.length <= 8) {
      return { note, x: 50 + Math.cos(angle) * 34, y: 50 + Math.sin(angle) * 30 };
    }
    const columns = Math.min(4, Math.ceil(Math.sqrt(notes.length)));
    return {
      note,
      x: 13 + (74 * (index % columns)) / (columns - 1),
      y: 12 + (76 * Math.floor(index / columns)) / (Math.ceil(notes.length / columns) - 1),
    };
  });
  const positions = new Map(nodes.map((node) => [node.note.id, node]));
  const lines = nodes.flatMap((origin) =>
    origin.note.links.flatMap((id) => {
      const target = positions.get(id);
      return target ? [{ origin, target }] : [];
    }),
  );
  const height = Math.max(250, 85 * Math.ceil(notes.length / 4));
  return (
    <div className="knowledge-graph" style={{ minHeight: height }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {lines.map(({ origin, target }) => (
          <line
            key={origin.note.id + '/' + target.note.id}
            x1={origin.x}
            y1={origin.y}
            x2={target.x}
            y2={target.y}
            className={
              origin.note.id === selected || target.note.id === selected
                ? 'knowledge-edge-active'
                : ''
            }
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {nodes.map((node) => (
        <button
          key={node.note.id}
          title={node.note.title}
          className="knowledge-node"
          style={{ left: node.x + '%', top: node.y + '%' }}
          aria-pressed={node.note.id === selected}
          onClick={() => onSelect(node.note.id)}
        >
          <span />
          {node.note.title}
        </button>
      ))}
    </div>
  );
}

export default function Knowledge({ mode, notes, onChange, onJump, messages, selection }: Props) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>();
  const [draft, setDraft] = useState<Note>();
  const [report, setReport] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const fieldId = useId();
  const { title, description, Icon } = viewContent[mode];

  const sources = new Map(messages.map((message) => [message.id, message]));
  const claim =
    notes.find((note) => note.id === selected) ??
    notes.find((note) => note.source && note.source === selection?.id) ??
    notes[0];
  const search = query.trim().toLowerCase();
  const visible = notes.filter(
    (note) =>
      !search ||
      ((!note.source || sources.has(note.source)) &&
        (note.title + ' ' + note.text).toLowerCase().includes(search)),
  );
  const inbound = notes.filter((note) => note.links.includes(claim?.id ?? ''));
  const edgeCount = notes.reduce(
    (sum, note) => sum + note.links.filter((id) => notes.some((target) => target.id === id)).length,
    0,
  );
  const sourceCount = new Set(
    notes.map((note) => note.source).filter((id) => id && sources.has(id)),
  ).size;
  const bucket = (note: Note) =>
    sources.has(note.source) ? (note.evidence ?? 'unknown') : 'unknown';

  function choose(id: string) {
    setSelected(id);
    setDraft(undefined);
    setConfirmDelete(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !draft?.title.trim() || !draft.text.trim()) return;
    const value = { ...draft, title: draft.title.trim(), text: draft.text.trim() };
    setSaving(true);
    setFeedback('');
    try {
      await onChange(
        notes.some((note) => note.id === value.id)
          ? notes.map((note) => (note.id === value.id ? value : note))
          : [...notes, value],
      );
      choose(value.id);
      setFeedback('Claim saved.');
    } catch {
      setFeedback('The claim could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (saving) return;
    setSaving(true);
    setFeedback('');
    try {
      await onChange(
        notes
          .filter((note) => note.id !== id)
          .map((note) => ({
            ...note,
            links: note.links.filter((link) => link !== id),
          })),
      );
      setSelected(undefined);
      setConfirmDelete(false);
      setFeedback('Claim removed.');
    } catch {
      setFeedback('The claim could not be removed.');
    } finally {
      setSaving(false);
    }
  }

  function openNew() {
    setDraft(newNote(selection));
    setFeedback('');
  }

  function sourceButton(note: Note) {
    const message = sources.get(note.source);
    if (!message) {
      return (
        <span className="knowledge-warning">
          <CircleAlert size={15} />
          {note.source ? 'Source passage unavailable' : 'No source passage attached'}
        </span>
      );
    }
    return (
      <button type="button" className="knowledge-link" onClick={() => onJump(note.source)}>
        <ArrowUpRight size={16} /> View source passage
      </button>
    );
  }

  function reportTitle(note: Note) {
    return note.source && !sources.has(note.source)
      ? 'Claim with an unavailable source'
      : note.title;
  }

  function reportText(note: Note) {
    return note.source && !sources.has(note.source) ? '' : note.text;
  }

  function downloadReport() {
    const content = [
      '# Reflection',
      ...Object.entries(evidenceLabels).flatMap(([key, label]) => [
        '',
        '## ' + label,
        ...notes
          .filter((note) => bucket(note) === key)
          .flatMap((note) => [
            '',
            '### ' + reportTitle(note),
            reportText(note),
            '',
            sources.has(note.source)
              ? 'Source message ID: ' + note.source
              : 'Source passage unavailable.',
          ]),
      ]),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'hierophant-reflection.md';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="knowledge">
      <header className="knowledge-heading">
        <div className="knowledge-heading-copy">
          <span className="knowledge-heading-icon">
            <Icon size={22} strokeWidth={1.7} />
          </span>
          <div>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
        </div>
        {mode === 'reflection' ? (
          <button className="knowledge-primary" onClick={() => setReport(true)}>
            <FileText size={16} /> Generate report
          </button>
        ) : (
          <button className="knowledge-primary" onClick={openNew}>
            <Plus size={17} /> {selection ? 'Save selected passage' : 'New claim'}
          </button>
        )}
      </header>
      <div className="knowledge-feedback" role="status">
        {feedback}
      </div>

      {mode === 'reflection' ? (
        report ? (
          <div className="knowledge-report">
            <div className="knowledge-report-header">
              <div>
                <h2>Evidence review</h2>
                <p>
                  Based on {notes.length} {notes.length === 1 ? 'saved claim' : 'saved claims'} and{' '}
                  {sourceCount} available {sourceCount === 1 ? 'source passage' : 'source passages'}
                  .
                </p>
              </div>
              {notes.length > 0 && (
                <button className="knowledge-secondary" onClick={downloadReport}>
                  <ArrowDownToLine size={16} /> Download Markdown
                </button>
              )}
            </div>
            {Object.entries(evidenceLabels).map(([key, label]) => {
              const entries = notes.filter((note) => bucket(note) === key);
              return (
                <section key={key} className="knowledge-report-section">
                  <h3>
                    {label} <span>{entries.length}</span>
                  </h3>
                  {entries.length === 0 ? (
                    <p className="knowledge-muted">No recorded claims in this category.</p>
                  ) : (
                    entries.map((note) => (
                      <article key={note.id} className="knowledge-report-entry">
                        <h4>{reportTitle(note)}</h4>
                        {reportText(note) && <p>{reportText(note)}</p>}
                        {sourceButton(note)}
                      </article>
                    ))
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="knowledge-empty">
            <span>
              <FileText size={25} strokeWidth={1.6} />
            </span>
            <h2>Review your evidence</h2>
            <p>
              A report groups saved claims into guided work, independent evidence, and unknowns.
              Each available source opens its original message.
            </p>
          </div>
        )
      ) : draft ? (
        <form className="knowledge-form" onSubmit={save}>
          <div className="knowledge-form-heading">
            <button
              type="button"
              className="knowledge-link"
              disabled={saving}
              onClick={() => setDraft(undefined)}
            >
              <ArrowLeft size={16} /> Back to claims
            </button>
            <h2>{notes.some((note) => note.id === draft.id) ? 'Edit claim' : 'New claim'}</h2>
          </div>
          <div className="knowledge-field">
            <label htmlFor={fieldId + '-title'}>Title</label>
            <input
              id={fieldId + '-title'}
              autoFocus
              required
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="Give the claim a short title"
            />
          </div>
          <div className="knowledge-field">
            <label htmlFor={fieldId + '-text'}>Claim</label>
            <textarea
              id={fieldId + '-text'}
              required
              value={draft.text}
              onChange={(event) => setDraft({ ...draft, text: event.target.value })}
              rows={4}
              placeholder="Write the idea in your own words"
            />
          </div>
          <div className="knowledge-field">
            <label htmlFor={fieldId + '-source'}>Source passage</label>
            <select
              id={fieldId + '-source'}
              value={draft.source}
              onChange={(event) => setDraft({ ...draft, source: event.target.value })}
            >
              <option value="">Choose a message</option>
              {draft.source && !sources.has(draft.source) && (
                <option value={draft.source}>Unavailable source</option>
              )}
              {messages.map((message) => (
                <option key={message.id} value={message.id}>
                  {message.role} · {message.text.replace(/\s+/g, ' ').slice(0, 90)}
                </option>
              ))}
            </select>
          </div>
          <div className="knowledge-field">
            <label htmlFor={fieldId + '-evidence'}>Evidence classification</label>
            <select
              id={fieldId + '-evidence'}
              value={draft.evidence ?? 'unknown'}
              onChange={(event) =>
                setDraft({ ...draft, evidence: event.target.value as Note['evidence'] })
              }
            >
              {Object.entries(evidenceLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <p className="knowledge-muted knowledge-form-help">
            Choose independent evidence only when the source shows work done independently.
          </p>
          {notes.some((note) => note.id !== draft.id) && (
            <fieldset>
              <legend>Link to claims</legend>
              {notes
                .filter((note) => note.id !== draft.id)
                .map((note) => (
                  <label className="knowledge-check" key={note.id}>
                    <input
                      type="checkbox"
                      checked={draft.links.includes(note.id)}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          links: event.target.checked
                            ? [...draft.links, note.id]
                            : draft.links.filter((id) => id !== note.id),
                        })
                      }
                    />
                    {note.title}
                  </label>
                ))}
            </fieldset>
          )}
          <div className="knowledge-form-actions">
            <button
              type="button"
              className="knowledge-secondary"
              disabled={saving}
              onClick={() => setDraft(undefined)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="knowledge-primary"
              disabled={saving || !draft.title.trim() || !draft.text.trim()}
            >
              <Check size={16} /> {saving ? 'Saving claim' : 'Save claim'}
            </button>
          </div>
        </form>
      ) : notes.length > 0 ? (
        <>
          <div className="knowledge-stats">
            <span>
              {notes.length} {notes.length === 1 ? 'claim' : 'claims'}
            </span>
            <span>
              {edgeCount} {edgeCount === 1 ? 'connection' : 'connections'}
            </span>
            <span>
              {sourceCount} {sourceCount === 1 ? 'source' : 'sources'}
            </span>
          </div>
          {mode === 'graph' && <ClaimGraph notes={notes} selected={claim?.id} onSelect={choose} />}
          <div className="knowledge-columns">
            <div className="knowledge-list">
              <label className="knowledge-search">
                <Search size={17} />
                <input
                  aria-label="Search claims"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Find a claim"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear claim search"
                  >
                    <X size={15} />
                  </button>
                )}
              </label>
              {visible.length === 0 && (
                <p className="knowledge-muted knowledge-no-results">No matching claims.</p>
              )}
              <ul aria-label="Saved claims">
                {visible.map((note) => (
                  <li key={note.id}>
                    <button
                      aria-current={claim?.id === note.id ? 'true' : undefined}
                      onClick={() => choose(note.id)}
                    >
                      <Link size={15} />
                      <span>{note.title}</span>
                      {!sources.has(note.source) && (
                        <CircleAlert size={14} aria-label="Source unavailable" />
                      )}
                      <ArrowRight size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {claim && (
              <article className="knowledge-claim">
                <div className="knowledge-claim-top">
                  <h2>{claim.title}</h2>
                  <button
                    className="knowledge-secondary"
                    onClick={() => {
                      setDraft({ ...claim });
                      setConfirmDelete(false);
                    }}
                  >
                    Edit claim
                  </button>
                </div>
                <p className="knowledge-text">{claim.text}</p>
                {sourceButton(claim)}
                {sources.has(claim.source) && (
                  <blockquote>{sources.get(claim.source)?.text}</blockquote>
                )}
                {(claim.links.length > 0 || inbound.length > 0) && (
                  <div className="knowledge-connections">
                    <h3>
                      <GitFork size={16} /> Connections
                    </h3>
                    {claim.links.map((id) => {
                      const target = notes.find((note) => note.id === id);
                      return target ? (
                        <button key={id} className="knowledge-link" onClick={() => choose(id)}>
                          <ArrowRight size={15} />
                          {target.title}
                        </button>
                      ) : (
                        <span key={id} className="knowledge-warning">
                          <CircleAlert size={15} /> Linked claim unavailable
                        </span>
                      );
                    })}
                    {inbound.map((note) => (
                      <button
                        key={note.id}
                        className="knowledge-link"
                        title="Links to this claim"
                        onClick={() => choose(note.id)}
                      >
                        <ArrowLeft size={15} />
                        {note.title}
                      </button>
                    ))}
                  </div>
                )}
                <div className="knowledge-claim-actions">
                  {confirmDelete ? (
                    <>
                      <span>Remove this claim and its connections?</span>
                      <button
                        className="knowledge-secondary"
                        disabled={saving}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Cancel
                      </button>
                      <button
                        className="knowledge-danger"
                        disabled={saving}
                        onClick={() => remove(claim.id)}
                      >
                        Remove claim
                      </button>
                    </>
                  ) : (
                    <button className="knowledge-danger" onClick={() => setConfirmDelete(true)}>
                      <Trash2 size={15} /> Remove claim
                    </button>
                  )}
                </div>
              </article>
            )}
          </div>
        </>
      ) : (
        <div className="knowledge-empty">
          <span>
            <Icon size={26} strokeWidth={1.6} />
          </span>
          <h2>{mode === 'graph' ? 'Connect your first ideas' : 'Save your first claim'}</h2>
          <p>Select a passage in a conversation or create a claim here and attach its source.</p>
        </div>
      )}
    </section>
  );
}
