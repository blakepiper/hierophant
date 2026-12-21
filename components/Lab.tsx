'use client';

import {
  ArrowDown,
  ArrowRight,
  Bookmark,
  Braces,
  Check,
  FlaskConical,
  Play,
  RotateCcw,
  Send,
  Terminal,
  Workflow,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { runScratchpad, type ScratchpadResult } from './scratchpad-runner';
import './lab.css';

export const DEFAULT_LAB_CODE = `const original = ["draft"];
const alias = original;
const copy = [...original];

alias.push("revision");

console.log("Original:", original);
console.log("Alias:", alias);
console.log("Copy:", copy);`;

type LabProps = {
  mode: 'scratchpad' | 'visual';
  code: string;
  onChange: (code: string) => void;
  onShare: (text: string) => void;
  threadId?: string;
};

function Scratchpad({ code, onChange, onShare }: Omit<LabProps, 'mode'>) {
  const [output, setOutput] = useState<string[]>([]);
  const [status, setStatus] = useState<ScratchpadResult | 'ready' | 'running'>('ready');
  const [shared, setShared] = useState('');
  const cleanup = useRef<(() => void) | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const consoleOutput = useRef<HTMLTextAreaElement>(null);
  const lineNumbers = useRef<HTMLDivElement>(null);
  const [codeLine, setCodeLine] = useState(1);

  useEffect(() => () => cleanup.current?.(), []);

  function run() {
    cleanup.current?.();
    setOutput([]);
    setShared('');
    setStatus('running');
    cleanup.current = runScratchpad(
      code,
      (line) => setOutput((previous) => [...previous, line]),
      setStatus,
    );
  }

  function reset() {
    cleanup.current?.();
    onChange(DEFAULT_LAB_CODE);
    setOutput([]);
    setShared('');
    setStatus('ready');
    setCodeLine(1);
  }

  function share(field: HTMLTextAreaElement | null, heading: string) {
    if (!field) return;
    const selected = field.value.slice(field.selectionStart, field.selectionEnd);
    const text = selected || field.value;
    if (!text.trim()) return;
    onShare(heading + '\n\n' + text);
    setShared(selected ? 'Selection added to composer.' : heading + ' added to composer.');
  }

  const statuses = {
    ready: 'Ready',
    running: 'Running',
    complete: 'Complete',
    error: 'Error',
    timeout: 'Timed out',
  };

  return (
    <div className="hierophant-lab">
      <div className="lab-heading">
        <div className="lab-heading-icon">
          <FlaskConical size={20} aria-hidden="true" />
        </div>
        <h2>JavaScript scratchpad</h2>
        <p>Change the example and see what happens.</p>
      </div>
      <section className="lab-card" aria-label="Code editor">
        <header className="lab-card-header">
          <span>
            <Braces size={15} aria-hidden="true" /> experiment.js
          </span>
          <button
            type="button"
            className="lab-quiet"
            onClick={reset}
            title="Restore the example and clear output"
          >
            <RotateCcw size={14} aria-hidden="true" /> Reset
          </button>
        </header>
        <div className="lab-editor">
          <div className="lab-lines" ref={lineNumbers} aria-hidden="true">
            {code
              .split('\n')
              .slice(0, 1000)
              .map((_, index) => (
                <div key={index}>{index + 1}</div>
              ))}
          </div>
          <textarea
            ref={editor}
            aria-label="JavaScript code"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            wrap="off"
            maxLength={100000}
            value={code}
            onChange={(event) => {
              onChange(event.target.value);
              setShared('');
            }}
            onSelect={(event) =>
              setCodeLine(
                event.currentTarget.value.slice(0, event.currentTarget.selectionStart).split('\n')
                  .length,
              )
            }
            onScroll={(event) => {
              if (lineNumbers.current)
                lineNumbers.current.scrollTop = event.currentTarget.scrollTop;
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                run();
              }
            }}
          />
        </div>
        <footer className="lab-card-footer">
          <span className="lab-muted">Line {codeLine}</span>
          <button
            type="button"
            className="lab-primary"
            onClick={run}
            disabled={status === 'running'}
          >
            <Play size={14} aria-hidden="true" /> Run code
          </button>
        </footer>
      </section>
      <section className="lab-card" aria-label="Console">
        <header className="lab-card-header">
          <span>
            <Terminal size={15} aria-hidden="true" /> Console
          </span>
          <span className="lab-status" data-tone={status} aria-live="polite">
            {statuses[status]}
          </span>
        </header>
        <textarea
          className="lab-output"
          ref={consoleOutput}
          aria-label="Console output"
          readOnly
          spellCheck={false}
          placeholder="Output will appear here."
          value={output.join('\n')}
        />
      </section>
      <div className="lab-share">
        <p>Share the selected text or the full field with the composer.</p>
        <div className="lab-share-buttons">
          <button
            type="button"
            className="lab-secondary"
            disabled={!code.trim()}
            onClick={() => share(editor.current, 'Scratchpad code')}
          >
            <Send size={14} aria-hidden="true" /> Share code
          </button>
          <button
            type="button"
            className="lab-secondary"
            disabled={output.length === 0}
            onClick={() => share(consoleOutput.current, 'Scratchpad output')}
          >
            <Send size={14} aria-hidden="true" /> Share output
          </button>
        </div>
        <div className="lab-feedback" role="status">
          {shared}
        </div>
      </div>
    </div>
  );
}

type Demo = 'references' | 'queue';
type ReferenceAction = 'Alias' | 'Copy' | 'Append';
type QueueAction = 'Enqueue' | 'Process';
type DemoAction = ReferenceAction | QueueAction;

const actions = {
  references: ['Alias', 'Copy', 'Append'],
  queue: ['Enqueue', 'Process'],
} as const satisfies Record<Demo, readonly DemoAction[]>;

type Experiment = {
  demo: Demo;
  steps: DemoAction[];
};

const initialExperiment: Experiment = { demo: 'references', steps: [] };

function readExperiment(key: string, kind: 'working' | 'saved'): Experiment | null {
  try {
    const raw = localStorage.getItem(key + '.' + kind);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.demo !== 'references' && parsed.demo !== 'queue') return null;
    const demo: Demo = parsed.demo;
    if (!Array.isArray(parsed.steps) || parsed.steps.length > 24) return null;
    const allowed: readonly string[] = actions[demo];
    if (!parsed.steps.every((step: unknown) => typeof step === 'string' && allowed.includes(step)))
      return null;
    return { demo, steps: parsed.steps };
  } catch {
    return null;
  }
}

function ReferenceDiagram({ steps }: { steps: DemoAction[] }) {
  let alias = false;
  let copy: string[] | null = null;
  const original = ['draft'];

  for (const step of steps) {
    if (step === 'Alias') alias = true;
    if (step === 'Copy') copy = [...original];
    if (step === 'Append') original.push('revision');
  }

  return (
    <div className="lab-diagram">
      <div className="lab-diagram-row">
        <div className="lab-diagram-sources">
          <code>original</code>
          {alias && <code>alias</code>}
        </div>
        <ArrowRight size={18} aria-label="points to" role="img" />
        <code className="lab-array">{JSON.stringify(original)}</code>
      </div>
      <div className="lab-diagram-row">
        <div className="lab-diagram-sources">
          <code>copy</code>
        </div>
        <ArrowRight size={18} aria-label="points to" role="img" />
        {copy ? (
          <code className="lab-array">{JSON.stringify(copy)}</code>
        ) : (
          <span className="lab-muted">Click Copy to create a snapshot.</span>
        )}
      </div>
    </div>
  );
}

function QueueDiagram({ steps }: { steps: DemoAction[] }) {
  const pending: number[] = [];
  const completed: number[] = [];
  let next = 1;

  for (const step of steps) {
    if (step === 'Enqueue') pending.push(next++);
    if (step === 'Process') {
      const job = pending.shift();
      if (job !== undefined) completed.push(job);
    }
  }

  return (
    <div className="lab-diagram">
      <div>
        <span className="lab-diagram-label">Waiting</span>
        <div className="lab-tokens">
          {pending.length ? (
            pending.map((job) => <code key={job}>Job {job}</code>)
          ) : (
            <span className="lab-muted">Queue is empty.</span>
          )}
        </div>
      </div>
      <ArrowDown size={16} aria-hidden="true" className="lab-flow-arrow" />
      <div>
        <span className="lab-diagram-label">Processed</span>
        <div className="lab-tokens">
          {completed.length ? (
            completed.map((job) => <code key={job}>Job {job}</code>)
          ) : (
            <span className="lab-muted">No jobs processed yet.</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Visual({ threadId }: { threadId?: string }) {
  const selectId = useId();
  const key = 'hierophant.lab.visual.' + (threadId ?? 'default');
  const [experiment, setExperiment] = useState(initialExperiment);
  const [saved, setSaved] = useState<Experiment | null>(null);
  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setExperiment(readExperiment(key, 'working') ?? initialExperiment);
    setSaved(readExperiment(key, 'saved'));
  }, [key]);

  useEffect(() => {
    if (!playing || visibleCount === null) return;
    const timer = window.setTimeout(() => {
      const nextCount = visibleCount + 1;
      setVisibleCount(nextCount);
      if (nextCount >= experiment.steps.length) {
        setPlaying(false);
        setVisibleCount(null);
        setStatus('Replay complete.');
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [playing, visibleCount, experiment.steps.length]);

  function write(next: Experiment, kind: 'working' | 'saved') {
    try {
      localStorage.setItem(key + '.' + kind, JSON.stringify(next));
      return true;
    } catch {
      setStatus('Browser storage is unavailable. Changes last until this pane closes.');
      return false;
    }
  }

  function update(next: Experiment) {
    setExperiment(next);
    setVisibleCount(null);
    setPlaying(false);
    setStatus('');
    write(next, 'working');
  }

  const steps = experiment.steps.slice(0, visibleCount ?? experiment.steps.length);
  const isReferences = experiment.demo === 'references';

  return (
    <div className="hierophant-lab">
      <div className="lab-heading">
        <div className="lab-heading-icon">
          <Workflow size={20} aria-hidden="true" />
        </div>
        <h2>Interactive explanations</h2>
        <p>Follow each change as it happens.</p>
      </div>
      <section className="lab-card" aria-label="Interactive simulation">
        <div className="lab-visual-body">
          <div className="lab-select-label">
            <label htmlFor={selectId}>Simulation</label>
            <select
              id={selectId}
              value={experiment.demo}
              disabled={playing}
              onChange={(event) =>
                update({ demo: event.target.value === 'queue' ? 'queue' : 'references', steps: [] })
              }
            >
              <option value="references">Array references</option>
              <option value="queue">First-in, first-out queue</option>
            </select>
          </div>
          <p>
            {isReferences
              ? 'Alias points to the original array. Copy creates a new array with the current elements. Append adds a revision to the original.'
              : 'Enqueue puts a job at the back of the queue. Process takes the oldest waiting job.'}
          </p>
          <div aria-live="polite">
            {isReferences ? <ReferenceDiagram steps={steps} /> : <QueueDiagram steps={steps} />}
          </div>
          <div className="lab-share-buttons">
            {actions[experiment.demo].map((action) => (
              <button
                className="lab-secondary"
                key={action}
                type="button"
                disabled={playing || experiment.steps.length >= 24}
                onClick={() => update({ ...experiment, steps: [...experiment.steps, action] })}
              >
                {action}
              </button>
            ))}
          </div>
        </div>
        <footer className="lab-card-footer">
          <span className="lab-muted">Step {steps.length} of 24</span>
          <button
            type="button"
            className="lab-quiet"
            disabled={!experiment.steps.length}
            onClick={() => update({ ...experiment, steps: [] })}
          >
            <RotateCcw size={14} aria-hidden="true" /> Reset
          </button>
        </footer>
      </section>
      <div className="lab-share-buttons">
        <button
          className="lab-primary"
          type="button"
          disabled={playing || !experiment.steps.length}
          onClick={() => {
            if (write(experiment, 'saved')) {
              setSaved(experiment);
              setStatus('Saved experiment.');
            }
          }}
        >
          <Bookmark size={14} aria-hidden="true" /> Save
        </button>
        <button
          className="lab-secondary"
          type="button"
          disabled={playing || !saved}
          onClick={() => {
            if (!saved) return;
            update(saved);
            setVisibleCount(0);
            setPlaying(true);
          }}
        >
          <Play size={14} aria-hidden="true" /> Replay saved
        </button>
      </div>
      <div className="lab-feedback" role="status">
        {status && (
          <>
            <Check size={14} aria-hidden="true" /> {status}
          </>
        )}
      </div>
    </div>
  );
}

export default function Lab({ mode, ...props }: LabProps) {
  return mode === 'scratchpad' ? (
    <Scratchpad key={props.threadId} {...props} />
  ) : (
    <Visual key={props.threadId} threadId={props.threadId} />
  );
}
