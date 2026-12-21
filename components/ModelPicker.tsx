'use client';
import { useState, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Generation, ModelChoice } from '../lib/model';

export default function ModelPicker({
  value,
  onChange,
}: {
  value?: Generation;
  onChange: (v?: Generation) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [models, setModels] = useState<ModelChoice[]>([]);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState<Generation>();
  const model = models.find((m) => m.model === draft?.model);
  async function open() {
    setDraft(value);
    setError(false);
    setModels([]);
    dialog.current?.showModal();
    try {
      const response = await fetch('/api/library?models', { cache: 'no-store' });
      if (!response.ok) throw Error();
      const list: ModelChoice[] = await response.json();
      if (!list.length) throw Error();
      setModels(list);
      const initial =
        list.find((m) => m.model === value?.model) ?? list.find((m) => m.isDefault) ?? list[0];
      setDraft({
        model: initial.model,
        effort:
          value?.model === initial.model && initial.efforts.includes(value.effort ?? '')
            ? value.effort
            : initial.defaultEffort,
      });
    } catch {
      setError(true);
    }
  }
  return (
    <>
      <button
        className="model"
        aria-label="Model and reasoning"
        aria-haspopup="dialog"
        onClick={open}
      >
        <span>
          {value ? [value.model, value.effort].filter(Boolean).join(' · ') : 'Model & reasoning'}
        </span>
        <ChevronDown size={14} />
      </button>
      <dialog
        className="model-dialog"
        ref={dialog}
        aria-label="Model and reasoning"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <form method="dialog">
          <h3>Model & reasoning</h3>
          {error ? (
            <p role="alert">
              Couldn’t load available models. Check that Codex is installed and signed in.
            </p>
          ) : !model ? (
            <p role="status">Loading available models…</p>
          ) : (
            <>
              <label>
                Model
                <select
                  value={model.model}
                  onChange={(e) => {
                    const next = models.find((m) => m.model === e.target.value)!;
                    setDraft({ model: next.model, effort: next.defaultEffort });
                  }}
                >
                  {models.map((m) => (
                    <option key={m.model} value={m.model}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reasoning level
                <select
                  disabled={!model.efforts.length}
                  value={draft?.effort ?? ''}
                  onChange={(e) => setDraft({ model: model.model, effort: e.target.value })}
                >
                  {model.efforts.length ? (
                    model.efforts.map((e) => (
                      <option key={e} value={e}>
                        {e === 'xhigh' ? 'Extra high' : e[0].toUpperCase() + e.slice(1)}
                      </option>
                    ))
                  ) : (
                    <option value="">Automatic</option>
                  )}
                </select>
              </label>
              <p>Applies to your next messages until you change it or reload the page.</p>
            </>
          )}
          <div>
            <button className="pill">Cancel</button>
            <button className="solid" disabled={!model} onClick={() => onChange(draft)}>
              Apply
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
