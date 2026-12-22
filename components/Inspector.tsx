import { useState, useRef } from 'react';
import { ScanEye, X } from 'lucide-react';
import type { Preview, Review } from '../lib/environment';

export default function Inspector({
  id,
  text,
  send,
  disabled,
}: {
  id: string;
  text: string;
  send: (review: Review) => Promise<void>;
  disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const [research, setResearch] = useState(false);
  const [omit, setOmit] = useState<string[]>([]);
  const [error, setError] = useState(false);
  async function open(web: boolean) {
    if (!dialog.current?.open) dialog.current?.showModal();
    setResearch(web);
    setOmit([]);
    setPreview(undefined);
    setError(false);
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'inspect', id, text, research: web }),
      });
      if (!res.ok) throw Error();
      setPreview(await res.json());
    } catch {
      setError(true);
    }
  }
  return (
    <>
      <button
        className="icon"
        title="Inspect context and research"
        aria-label="Inspect context and research"
        onClick={() => open(false)}
      >
        <ScanEye />
      </button>
      <dialog className="settings inspector" aria-label="Context inspector" ref={dialog}>
        <button
          className="icon float"
          aria-label="Close inspector"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>Context inspector</h2>
        <p>
          Preview a fresh Codex turn. Uncheck anything you want left out this time. Ordinary sends
          can resume the existing Codex session.
        </p>
        <label>
          <input
            type="checkbox"
            checked={research}
            disabled={!preview && !error}
            onChange={(e) => open(e.target.checked)}
          />{' '}
          Research with live web search
        </label>
        {research && (
          <p>
            Only the question below and the app instructions go to Codex. Search queries may go to
            external providers. Leave private information out of the question.
          </p>
        )}
        {error ? (
          <p role="alert">Preview unavailable. Reopen to try again.</p>
        ) : !preview ? (
          <p>Loading context…</p>
        ) : (
          <>
            <details>
              <summary>Application instructions</summary>
              <pre>{preview.instructions}</pre>
            </details>
            {preview.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            {preview.sections.map((s) => (
              <div className="context-row" key={s.id}>
                <input
                  aria-label={'Include ' + s.label}
                  type="checkbox"
                  checked={!omit.includes(s.id)}
                  onChange={(e) =>
                    setOmit(e.target.checked ? omit.filter((k) => k !== s.id) : [...omit, s.id])
                  }
                />
                <details>
                  <summary>
                    {s.label}
                    <small>{s.reason}</small>
                  </summary>
                  <pre>{s.text}</pre>
                </details>
              </div>
            ))}
            <h3>Your question</h3>
            <pre>{text.trim() || 'Write a message to see relevant excerpts.'}</pre>
            <button
              className="solid"
              disabled={disabled || !text.trim()}
              onClick={() => {
                dialog.current?.close();
                void send({ research, omit, revision: preview.revision });
              }}
            >
              {research ? 'Send for research' : 'Send with selected context'}
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
