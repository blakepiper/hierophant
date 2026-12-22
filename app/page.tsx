'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import QuizReply from '../components/Quiz';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import math from 'remark-math';
import katex from 'rehype-katex';
import highlight from 'rehype-highlight';
import {
  SquarePen,
  Search,
  Network,
  BookOpen,
  ChartNoAxesColumn,
  Settings2,
  PanelLeft,
  CodeXml,
  Orbit,
  FolderOpen,
  ArrowUp,
  Square,
  X,
  Trash2,
  Copy,
  BookmarkPlus,
  EyeOff,
  Eye,
  ChevronRight,
  Check,
  ArrowLeft,
  BookMarked,
} from 'lucide-react';
import Inspector from '../components/Inspector';
import type { Review } from '../lib/environment';
import ModelPicker from '../components/ModelPicker';
import { type Library, type Action, type Generation, blank } from '../lib/model';
import { Seal } from '../components/Art';
import Knowledge from '../components/Knowledge';
import Lab, { DEFAULT_LAB_CODE } from '../components/Lab';
import Settings from '../components/Settings';
import Project from '../components/Project';
type View = 'chat' | 'graph' | 'grimoire' | 'reflection';
type Tool = 'scratchpad' | 'visual' | 'project';
const tools = [
  ['scratchpad', 'Scratchpad', CodeXml],
  ['visual', 'Visual lab', Orbit],
  ['project', 'Project', FolderOpen],
] as const;
const pages = [
  ['graph', 'Knowledge graph', Network],
  ['grimoire', 'Grimoire', BookOpen],
  ['reflection', 'Reflection', ChartNoAxesColumn],
] as const;
const fresh = () => crypto.randomUUID();
function extract(node: HTMLPreElement | null) {
  return node?.textContent?.trimEnd() || '';
}
export default function Home() {
  const [data, setData] = useState<Library>(blank),
    [ready, setReady] = useState(false),
    [id, setId] = useState(''),
    [view, setView] = useState<View>('chat'),
    [tool, setTool] = useState<Tool>(),
    [sidebar, setSidebar] = useState(true),
    [settings, setSettings] = useState(false),
    [query, setQuery] = useState(''),
    [error, setError] = useState(''),
    [sending, setSending] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({}),
    [codes, setCodes] = useState<Record<string, string>>({}),
    [copied, setCopied] = useState(''),
    [selection, setSelection] = useState<{ id: string; text: string }>();
  const [override, setGeneration] = useState<Generation>();
  const generation = override ?? data.environment.preferred;
  const area = useRef<HTMLTextAreaElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null),
    positions = useRef<Record<string, number>>({}),
    seq = useRef(0),
    stick = useRef(true);
  const current = data.threads.find((t) => t.id === id),
    pending = current?.messages.at(-1)?.status === 'pending',
    anyPending = data.threads.some((t) => t.messages.at(-1)?.status === 'pending');
  const draft = drafts[id] || '',
    code = codes[id] ?? current?.code ?? DEFAULT_LAB_CODE;
  const request = useCallback(async (a?: Action) => {
    const ticket = ++seq.current;
    try {
      const response = await fetch(
        '/api/library',
        a
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(a),
            }
          : { cache: 'no-store' },
      );
      const body = await response.json();
      if (!response.ok) throw Error(typeof body === 'string' ? body : 'Could not save changes');
      if (ticket === seq.current) {
        setData(body);
        setReady(true);
        setError('');
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open library');
      return false;
    }
  }, []);
  useEffect(() => {
    setId(fresh());
    setSidebar(window.innerWidth > 800);
    void request();
  }, [request]);
  useEffect(() => {
    if (!anyPending) return;
    const timer = setInterval(() => void request(), 400);
    return () => clearInterval(timer);
  }, [anyPending, request]);
  useEffect(() => {
    if (!current || codes[id] === undefined || current.code === codes[id]) return;
    const timer = setTimeout(() => void request({ op: 'code', id, code: codes[id] }), 450);
    return () => clearTimeout(timer);
  }, [codes, id, current?.code, !!current, request]);
  useEffect(() => {
    const el = area.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 180) + 'px';
    }
  }, [draft, id, view, !!current]);
  useEffect(() => {
    if (scroll.current) {
      scroll.current.scrollTop = positions.current[id] ?? scroll.current.scrollHeight;
      stick.current =
        scroll.current.scrollHeight - scroll.current.scrollTop - scroll.current.clientHeight < 120;
    }
  }, [id, view, !!current]);
  useEffect(() => {
    if (stick.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [current?.messages.at(-1)?.text, pending]);
  function go(next: string, target?: string) {
    if (current && codes[id] !== undefined && current.code !== codes[id])
      void request({ op: 'code', id, code: codes[id] });
    if (scroll.current) positions.current[id] = scroll.current.scrollTop;
    setId(next);
    setView('chat');
    setSelection(undefined);
    setQuery('');
    setTool(undefined);
    if (innerWidth <= 800) setSidebar(false);
    if (target)
      setTimeout(
        () => document.getElementById('msg-' + target)?.scrollIntoView({ block: 'center' }),
        80,
      );
  }
  function navigate(v: View) {
    if (scroll.current) positions.current[id] = scroll.current.scrollTop;
    setView(v);
    setSelection(undefined);
    setTool(undefined);
    if (innerWidth <= 800) setSidebar(false);
  }
  function toggle(t: Tool) {
    setView('chat');
    setTool(tool === t ? undefined : t);
    if (innerWidth < 1150) setSidebar(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSidebar(true);
        setTimeout(() => search.current?.focus(), 20);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault();
        setSidebar((v) => !v);
      }
      if (e.key === 'Escape') {
        setSettings(false);
        setTool(undefined);
        setQuery('');
        if (innerWidth <= 800) setSidebar(false);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  function write(text: string) {
    setDrafts((old) => ({ ...old, [id]: text }));
  }
  function share(text: string) {
    write((draft ? draft + '\n\n' : '') + text);
    if (innerWidth < 800) setTool(undefined);
    setTimeout(() => area.current?.focus(), 20);
  }
  function editCode(value: string) {
    setCodes((old) => ({ ...old, [id]: value }));
  }
  function runCode(value: string) {
    editCode(value);
    setTool('scratchpad');
    if (innerWidth < 1150) setSidebar(false);
  }
  async function send(review?: Review) {
    if (!draft.trim() || pending || sending || !ready) return;
    setSending(true);
    stick.current = true;
    if (
      await request({ op: 'send', review, generation, id, requestId: fresh(), text: draft.trim() })
    ) {
      write('');
      setTimeout(() => area.current?.focus(), 50);
    }
    setSending(false);
  }
  function findSource(mid: string) {
    const t = data.threads.find((t) => t.messages.some((m) => m.id === mid));
    if (t) go(t.id, mid);
  }
  const filtered = data.threads
    .filter(
      (t) =>
        !query ||
        [
          t.messages[0]?.excluded ? '' : t.title,
          ...t.messages.filter((m) => !m.excluded).map((m) => m.text),
        ].some((s) => s.toLowerCase().includes(query.toLowerCase())),
    )
    .sort((a, b) => b.updated - a.updated);
  // Mount the SVG-rich workspace once the browser has created the local draft ID.
  // Extensions can recolor these icons without changing server-rendered markup.
  if (!id) return <main className="app" aria-busy="true" aria-label="Opening Hierophant" />;
  const composer = (
    <div className="composer-wrap">
      <div className="composer">
        <textarea
          aria-label="Message Hierophant"
          ref={area}
          value={draft}
          onChange={(e) => write(e.target.value)}
          rows={1}
          placeholder="Ask Hierophant anything…"
          maxLength={60000}
          disabled={sending}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div className="compose-actions">
          {tools.map(([key, label, Icon]) => (
            <button
              key={key}
              className={'icon ' + (key === tool ? 'on' : '')}
              onClick={() => toggle(key)}
              title={label}
              aria-label={label}
            >
              <Icon />
            </button>
          ))}
          <Inspector
            key={id}
            id={id}
            text={draft}
            send={send}
            disabled={!!pending || sending || !ready}
          />
          <ModelPicker
            value={generation}
            onChange={setGeneration}
            onRemember={(generation) => request({ op: 'preferred', generation })}
          />
          {pending ? (
            <button aria-label="Stop" className="send" onClick={() => request({ op: 'stop', id })}>
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              aria-label="Send"
              className="send"
              disabled={!draft.trim() || sending || !ready}
              onClick={() => send()}
            >
              <ArrowUp size={20} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
  return (
    <main className="app">
      {sidebar && (
        <>
          <button
            className="backdrop"
            aria-label="Close navigation"
            onClick={() => setSidebar(false)}
          />
          <aside className="sidebar">
            <div className="brand">
              <Seal />
              Hierophant
              <button
                className="icon"
                title="Collapse navigation"
                onClick={() => setSidebar(false)}
              >
                <PanelLeft />
              </button>
            </div>
            <button
              className="new"
              onClick={() => {
                go(fresh());
                setTimeout(() => area.current?.focus(), 20);
              }}
            >
              <SquarePen />
              New conversation
            </button>
            <label className="search">
              <Search />
              <input
                value={query}
                ref={search}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search history"
                aria-label="Search history"
              />
              {query ? (
                <button onClick={() => setQuery('')}>
                  <X />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </label>
            <nav>
              {pages.map(([v, label, Icon]) => (
                <button key={v} className={view === v ? 'active' : ''} onClick={() => navigate(v)}>
                  <Icon />
                  {label}
                </button>
              ))}
            </nav>
            <div className="recent">{query ? 'Search results' : 'Recent'}</div>
            <div className="history">
              {filtered.map((t) => (
                <button
                  className={id === t.id && view === 'chat' ? 'active' : ''}
                  key={t.id}
                  title={t.title}
                  onClick={() =>
                    go(
                      t.id,
                      query
                        ? t.messages.find(
                            (m) =>
                              !m.excluded && m.text.toLowerCase().includes(query.toLowerCase()),
                          )?.id
                        : undefined,
                    )
                  }
                >
                  {t.title}
                </button>
              ))}
              {!filtered.length && (
                <p>
                  {query ? 'No matching conversations.' : 'Your conversations will appear here.'}
                </p>
              )}
            </div>
            <button className="prefs" onClick={() => setSettings(true)}>
              <Settings2 />
              Memory & data
            </button>
          </aside>
        </>
      )}
      <section className="center">
        <header className="topbar">
          {!sidebar && (
            <button className="icon" title="Open navigation" onClick={() => setSidebar(true)}>
              <PanelLeft />
            </button>
          )}
          {view !== 'chat' ? (
            <button className="back" onClick={() => navigate('chat')}>
              <ArrowLeft />
              Conversation
            </button>
          ) : (
            <>
              <span className="title">{current?.title || 'New conversation'}</span>
              {current?.example && <small>Example</small>}
              <span className="spacer" />
              {current && (
                <button
                  title="Delete local conversation"
                  className="icon"
                  onClick={async () => {
                    if (
                      confirm(
                        'Delete this local conversation? Saved notes and Codex history are separate.',
                      ) &&
                      (await request({ op: 'delete', id }))
                    ) {
                      for (const kind of ['working', 'saved'])
                        localStorage.removeItem('hierophant.lab.visual.' + id + '.' + kind);
                      setId(fresh());
                      setTool(undefined);
                    }
                  }}
                >
                  <Trash2 />
                </button>
              )}
              <button className="workspace" onClick={() => toggle(tool || 'scratchpad')}>
                <CodeXml />
                {tool ? 'Close workspace' : 'Workspace'}
              </button>
            </>
          )}
        </header>
        {view !== 'chat' ? (
          <div className="knowledge-host">
            <Knowledge
              key={view + selection?.id}
              mode={view}
              notes={data.notes}
              selection={selection}
              onChange={async (notes) => {
                if (!(await request({ op: 'notes', notes }))) throw Error('Save failed');
              }}
              onJump={findSource}
              messages={data.threads.flatMap((t) => t.messages.filter((m) => !m.excluded))}
            />
          </div>
        ) : !current ? (
          <div className="welcome">
            <div>
              <h1>What&apos;s on your mind?</h1>
              {composer}
            </div>
          </div>
        ) : (
          <>
            <div
              className="transcript"
              ref={scroll}
              onScroll={(e) => {
                const el = e.currentTarget;
                stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
              }}
            >
              <div className="measure">
                {current.messages.map((m) => (
                  <article
                    id={'msg-' + m.id}
                    key={m.id}
                    className={'turn ' + m.role + (m.excluded ? ' omitted' : '')}
                  >
                    {m.role === 'assistant' && <Seal size={26} />}
                    {m.role === 'summary' && <small>Imported summary</small>}
                    {m.role === 'archive' && (
                      <small>Local archive · Excluded from model context</small>
                    )}
                    <div className="prose">
                      {m.role === 'assistant' || m.role === 'archive' ? (
                        <QuizReply mode={data.environment.quizzes} message={m} share={share}>
                          {(text) => (
                            <Markdown
                              remarkPlugins={[gfm, math]}
                              rehypePlugins={[katex, highlight]}
                              components={{
                                img: ({ alt }) => <em>{alt || 'Image omitted'}</em>,
                                a: ({ href, children }) => (
                                  <a
                                    href={href && /^https?:/.test(href) ? href : undefined}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {children}
                                  </a>
                                ),
                                pre: ({ children }) => (
                                  <div className="snippet">
                                    <pre>{children}</pre>
                                    <button
                                      onClick={(e) =>
                                        runCode(
                                          extract(
                                            e.currentTarget
                                              .previousElementSibling as HTMLPreElement,
                                          ),
                                        )
                                      }
                                    >
                                      Open in scratchpad <ChevronRight />
                                    </button>
                                  </div>
                                ),
                              }}
                            >
                              {text}
                            </Markdown>
                          )}
                        </QuizReply>
                      ) : (
                        m.text
                      )}
                    </div>
                    {m.status && (
                      <small className="state">
                        {m.status === 'pending' ? 'Thinking…' : m.error || 'Reply interrupted'}
                      </small>
                    )}
                    {m.status !== 'pending' && (
                      <div className="message-actions">
                        {data.environment.quizzes !== 'off' &&
                          m === current.messages.at(-1) &&
                          m.role === 'assistant' &&
                          !m.excluded &&
                          !m.status &&
                          !current.example && (
                            <button onClick={() => share('Quiz me on what we just discussed.')}>
                              Quiz me
                            </button>
                          )}
                        <button
                          title="Copy message"
                          onClick={async () => {
                            await navigator.clipboard.writeText(m.text);
                            setCopied(m.id);
                            setTimeout(() => setCopied(''), 1300);
                          }}
                        >
                          {copied === m.id ? <Check /> : <Copy />}
                        </button>
                        {!m.excluded && (
                          <button
                            title="Save passage to Grimoire"
                            onClick={() => {
                              const sel = window.getSelection();
                              const text =
                                sel?.anchorNode &&
                                document.getElementById('msg-' + m.id)?.contains(sel.anchorNode)
                                  ? sel.toString()
                                  : '';
                              navigate('grimoire');
                              setSelection({ id: m.id, text: text || m.text });
                            }}
                          >
                            <BookmarkPlus />
                          </button>
                        )}
                        {data.notes.some((n) => n.source === m.id) && (
                          <button
                            title="View linked ideas"
                            onClick={() => {
                              navigate('graph');
                              setSelection({ id: m.id, text: m.text });
                            }}
                          >
                            <BookMarked />
                          </button>
                        )}
                        <button
                          title={
                            m.excluded
                              ? 'Include in future context'
                              : 'Exclude from future context and search'
                          }
                          onClick={() => request({ op: 'exclude', id, mid: m.id })}
                        >
                          {m.excluded ? (
                            <>
                              <Eye />
                              Excluded
                            </>
                          ) : (
                            <EyeOff />
                          )}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
            {composer}
          </>
        )}
      </section>
      {tool && (
        <aside className="workspace-pane">
          <div className="toolnav">
            {tools.map(([v, label, Icon]) => (
              <button
                title={label}
                aria-label={label + ' tab'}
                key={v}
                className={v === tool ? 'active' : ''}
                onClick={() => setTool(v)}
              >
                <Icon />
                {v === tool && label}
              </button>
            ))}
            <span className="spacer" />
            <button title="Close workspace" onClick={() => setTool(undefined)}>
              <X />
            </button>
          </div>
          {tool === 'project' ? (
            <Project share={share} />
          ) : (
            <Lab
              key={id}
              threadId={id}
              mode={tool}
              code={code}
              onChange={editCode}
              onShare={share}
            />
          )}
        </aside>
      )}
      {settings && (
        <Settings
          data={data}
          close={() => setSettings(false)}
          save={async (a) => {
            const ok = await request(a);
            if (ok && a.op === 'example') go('sample');
            if (ok && a.op === 'restore') {
              setGeneration(undefined);
              setDrafts({});
              setCodes({});
              setId(fresh());
              navigate('chat');
            }
            return ok;
          }}
        />
      )}
      {error && (
        <button className="toast" onClick={() => setError('')}>
          {error} <X />
        </button>
      )}
    </main>
  );
}
