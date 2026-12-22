# Implementation plan

Work one milestone at a time. Demonstrate the observable behavior, document limitations and review before moving on. Use synthetic records until the privacy and recovery checks pass.

| Stage | Deliverable | Acceptance check |
| --- | --- | --- |
| [H00](docs/H00.md) | Source audit and local transport probe | Initialize Codex in disposable state without model use. Identify reusable UI boundaries and outstanding risks. |
| H01 | Conversation-first shell | A clean install followed by `npm run dev` serves only on loopback. Read, search and switch synthetic conversations. Render Markdown, math and code. Toggle panes with keyboard and preserve drafts and reading position on narrow and wide screens. Clearly label fixture mode. |
| H02 | Codex conversation | Test a fake stdio server first, including failure, reconnect, cancellation and duplicate events. Verify authentication, provider, account usage and sandbox before an authorized live turn. Stream a reply, interrupt it, restart, reopen and resume without duplicate input. Confirm offline reading. |
| H03 | Private memory | Create isolated storage, edit a profile, save a journal entry, exclude a passage, export and restore. Test with a unique synthetic marker and check Git, built assets and logs for leaks. Preview a read-only legacy import, preserve checkpoint IDs, label summaries and verify repeat imports are idempotent. |
| H04 | Scratchpad | Run disposable JavaScript in an isolated, terminable browser environment with network and host access blocked. Test infinite loops and denied access. Preserve edits, reset, and explicitly share selected code or output with Hierophant. |
| H05 | Grimoire and graph | Link two claims to source passages. Navigate both directions, edit an edge, remove a source and verify stale links are flagged. Provide a keyboard-accessible list alongside the visualization. |
| H06 | Interactive explanations | Open a constrained diagram or simulation beside a message. Save and replay it. Test isolation from the parent page and private APIs. |
| H07 | Reflection | Generate a readable, source-linked report on request. Separate guided work, independent evidence and unknowns. |
| H08 | Optional project access | Pick a specific local project and demonstrate scoped read access and revocation. Require separate consent for writes or execution. |
| [H09](docs/Personalization.md) | Private pages | Migrate existing profiles and verify direct edits and permissions. |
| H10 | Teaching preferences | Display explanations with optional quizzes and preserve a user-selected model default. |
| H11 | Knowledge sources | Register a document, approve excerpts and skip changed files. |
| H12 | Learning evidence | Retrieve relevant claims and history while respecting exclusions. |
| H13 | Research | Isolate live search from personal context. |
| H14 | Context and recovery | Reject stale previews and restore encrypted backups without path grants. |

The first usable conversation is the priority. Defer plugin infrastructure, automatic knowledge extraction and additional runtimes until specific use cases justify them.

## First release review

H00 through H08 have a working first implementation. [Start here](README.md) for the operating guide, limitations and chapter links. The development server and production build both rendered the library in Chromium. The live adapter passed a two-turn synthetic check across separate CLI processes. The production route retained partial output after a live stop. The repeatable checks use synthetic fixtures and a fake CLI.

Scope decisions for this version include a local SQLite snapshot, search in the browser, manual journal entries and explicit claim links. The visual lab has two built-in simulations. The project reader grants no execution or write capability. Automated knowledge extraction, multi-user access and host execution are outside this release.
