import { useEffect, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import type { Message } from '../lib/model';
import { X } from 'lucide-react';

const field = z.string().trim().min(1).max(2000);
const schema = z
  .strictObject({
    question: field,
    answer: field,
    explanation: field,
    options: z.array(field).min(2).max(6).optional(),
  })
  .refine(
    ({ options, answer }) =>
      !options || (options.includes(answer) && new Set(options).size === options.length),
  );

function parseQuiz(text: string) {
  if (text.length > 20000) return;
  const body = /^```quiz\s+([\s\S]+?)\s+```$/.exec(text.trim())?.[1];
  if (!body) return;
  try {
    return schema.safeParse(JSON.parse(body)).data;
  } catch {
    return;
  }
}

export default function QuizReply({
  message,
  share,
  children,
}: {
  message: Message;
  share: (text: string) => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = message.status === 'pending';
  const wasPending = useRef(false);
  const quiz =
    !message.status && !message.excluded && message.role === 'assistant'
      ? parseQuiz(message.text)
      : undefined;
  const [choice, choose] = useState('');
  const [thoughts, write] = useState('');
  const [checked, check] = useState(false);
  useEffect(() => {
    if (wasPending.current && dialog.current && !document.querySelector('dialog[open]'))
      dialog.current.showModal();
    wasPending.current = pending;
  }, [pending]);
  if (pending && message.text.trimStart().startsWith('```quiz'))
    return <span>Preparing a question…</span>;
  if (!quiz) return children;
  const { question, options, answer, explanation } = quiz;
  const response = options ? choice : thoughts.trim();
  return (
    <>
      <button className="quiz-card" onClick={() => dialog.current?.showModal()}>
        <strong>{checked ? 'Review quiz' : 'Open quiz'} →</strong>
        {question}
      </button>
      <dialog className="model-dialog quiz" ref={dialog} aria-label="Quick quiz">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (response) check(true);
          }}
        >
          <header>
            {options ? 'Multiple choice' : 'Free recall'}
            <button type="button" aria-label="Close quiz" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </header>
          <h3>{question}</h3>
          {options?.map((option) => (
            <label key={option} className="option">
              <input
                type="radio"
                name="choice"
                checked={choice === option}
                disabled={checked}
                onChange={() => choose(option)}
              />
              {option}
            </label>
          ))}
          <label>
            {options ? 'Your reasoning (optional)' : 'Your answer'}
            <textarea
              rows={3}
              maxLength={4000}
              readOnly={checked}
              value={thoughts}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {checked ? (
            <section role="status">
              <strong>
                {options ? (choice === answer ? 'Correct' : 'Not quite') : 'Compare your answer'}
              </strong>
              <p>{answer}</p>
              {explanation}
            </section>
          ) : (
            <small>Your response stays here unless you add it to chat.</small>
          )}
          <footer>
            {checked ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    choose('');
                    write('');
                    check(false);
                  }}
                >
                  Try again
                </button>
                <button
                  type="button"
                  className="quiz-main"
                  onClick={() => {
                    dialog.current?.close();
                    share(
                      [
                        'Give me feedback on this quiz response.',
                        question,
                        'My answer: ' + response,
                        options && thoughts.trim() && 'My reasoning: ' + thoughts.trim(),
                      ]
                        .filter(Boolean)
                        .join('\n'),
                    );
                  }}
                >
                  Add to draft
                </button>
              </>
            ) : (
              <button className="quiz-main" disabled={!response}>
                {options ? 'Check answer' : 'Reveal answer'}
              </button>
            )}
          </footer>
        </form>
      </dialog>
    </>
  );
}
