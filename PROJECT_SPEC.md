# Hierophant project specification

## The experience

The user talks to and works with Hierophant. A new conversation opens to a readable transcript and composer. No speaker prefix in the response text. A collapsible history pane supports search and returning to an earlier passage. A second optional pane holds the work being discussed. Both can close without losing drafts, scroll position or the current thread.

Start with the user's actual question. Memory can suggest a connection or remind Hierophant of a preference. It should never silently turn the conversation into a scheduled lesson. Hierophant may add an occasional, dismissible quiz when it helps understanding. Respect requests to skip quizzes. Practice, reflection and assessment also remain available on request. Leave room for uncertainty, disagreement and tangents.

## Local application

```text
Browser on loopback
  └─ Next.js / React / TypeScript
       └─ Node server
            ├─ Codex App Server child process over stdio → OpenAI
            └─ ~/.hierophant/ → SQLite, profile, grimoire, artifacts
```

Use one local process owner for Codex and persistence. No Electron, separate database service, provider selection or remote hosting. Bind to loopback only. Validate Host and Origin for browser requests and keep credentials and raw protocol access server-side. The browser gets narrowly scoped operations and display events. Treat messages, imported documents and model output as untrusted input. Never forward arbitrary browser RPC to Codex.

Use the installed Codex CLI and its supported authentication. Verify the active provider before a live turn. Start in a dedicated workspace with read-only sandboxing and no automatic escalation. Opening a conversation grants no access to a project. Host execution and repository editing require a separate, explicit design and authorization.

## Conversations and continuity

- Assign each conversation a local ID and associate it with a Codex thread ID. Store ordered user-visible messages with stable IDs. Codex owns model continuation. SQLite owns the searchable reading copy. Avoid a second copy of internal reasoning, credentials or raw tool traffic.
- Persist user input before submission. Stream output, mark interruptions and reconcile on reconnect using stable turn and item IDs. Never repeat a model request automatically after an uncertain failure.
- Save only the threads created here or explicitly imported. Never enumerate or import unrelated Codex sessions at startup. Codex may retain its own records separately. Explain retention and deletion boundaries in the UI.
- Use an editable Markdown profile and a small recent journal for continuity. Retrieve older material when relevant. Keep summaries distinguishable from verbatim chat. Respect exclusions when summarizing, indexing, exporting and sending context.
- Link an idea to its source passage. Store observations about the learner separately from claims about the subject. A discussed idea alone gives no evidence of independent proficiency. Make corrections and removal possible.
- Keep the application usable without graph extraction. Start with user-selected passages and explicit links. Any future automated extraction must disclose model use and permit review.

## Privacy and portability

Resolve data paths from the user's home directory, independently of the working directory. Use owner-only permissions where supported. Keep personal data out of Git, static assets, browser build output, test fixtures and diagnostics. Never auto-push learner data. Store message metadata and links in SQLite, editable documents as Markdown and larger artifacts as files. Use stable identifiers for links and rebuildable search indexes. Plan export, backup and restore before importing personal records.

## Example acceptance journey

Ask why editing a draft changed the original record. Select a sentence, open a scratchpad beside it, change a synthetic example and run it. Return later through history, reopen the saved experiment, then follow a graph link back to the sentence. Reading history must work with Codex offline. No step requires a score or a quiz.
