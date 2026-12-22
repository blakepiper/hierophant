# Hierophant

A local web app for conversations with Hierophant through OpenAI Codex. Read a thread, run JavaScript beside it, save a passage, or follow a connection back to its original source.

## Run locally

Use Node.js 26, npm and the Codex CLI. Tested on Linux with Node 26.13.1, npm 11.20.0 and Codex 0.179.0. From the repository root run

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). If the shell does not have npm on PATH, `./dev` also recognizes the optional reference lab Node cache. Stop the server with Ctrl+C. For a production build, run `npm run build` followed by `npm start`.

Choose **Memory & data → Read an example** for a local walkthrough without a model call. Open the code in the scratchpad, run it, and share the output into a draft. Select a passage and click its bookmark to save a claim. Open **Knowledge graph** to review its links or **Reflection** to generate a report.

Use **Model & reasoning** in the composer to choose a model from the installed CLI and one of its supported effort levels. Check **Save as library default** to display and reuse the selection after a reload. Otherwise Apply changes the current tab until reload. Without an override, Codex uses its own settings or resumes the existing thread settings.

For live conversation sign in to the installed CLI with ChatGPT. Sending a message uses your account allowance. Hierophant checks the OpenAI provider, sandbox and usage before starting a turn. Accounts reporting paid credits or unavailable allowance data, API-key sessions and enabled MCP servers may block sending. Review [Codex checks](docs/H02.md) if a turn fails. Local reading remains available.

## Personalization

Open **Memory & data** to edit private Markdown pages, review learning evidence or connect a document. Use the eye beside the composer to inspect a turn, omit context or ask a standalone research question with web search. See the [private environment guide](docs/Personalization.md) for source permissions, retrieval limits and encrypted backups.

## Popup quizzes

Hierophant may automatically add a short quiz when a new idea is worth practicing. You can dismiss it or ask Hierophant to skip quizzes.

Choose **Quiz me** under the latest reply to draft a request, or ask for a quiz in chat. Specify “free recall” to answer in your own words. Send the request to generate one question. Multiple choice checks your pick against the model’s key. Free recall reveals a reference answer for self-review.

Press Escape to return to chat. Reopen the question from its card, even offline. The transcript includes the question, answer key and explanation, so copying or exporting the message can reveal the solution. Your attempt stays in page memory while the conversation is open. **Add to draft** lets you review your response before sending it for feedback.

## What stays where

| Record | Location |
| --- | --- |
| Markdown pages and machine-local file links | Private root under `~/.hierophant/` |
| Transcript, page snapshot, journal, claims, source snapshots and saved thread code | `~/.hierophant/library.sqlite` |
| Simulation steps | Browser local storage for the current origin |
| Unsent drafts, console output and unsaved standalone scratchpad | Current page memory |
| Model thread history and authentication | Managed separately by Codex |
| Exported backups and reports | Browser download directory |

Use a single server and editing tab per library. Set `HIEROPHANT_HOME` to a dedicated directory outside the checkout for a separate library. Keep the app bound to loopback on a trusted machine. It does not provide multi-user authentication or encrypted storage. Do not expose it through a public tunnel.

Messages and selected context go to OpenAI when you send. Read the profile and journal under **Memory & data**. Editing memory resets remote continuity so future turns use the updated context. Excluding a message removes it from future context, search and ordinary exports. Text you copied elsewhere, earlier model requests and full backups are separate. Deleting a local conversation does not delete a Codex thread. Use synthetic examples in the public repository.

## Guides

- [Project specification](PROJECT_SPEC.md) and [milestones](IMPLEMENTATION_PLAN.md)
- [H00 · Source audit](docs/H00.md)
- [H01, H03 and H08 · Reader, private library, migration and project access](docs/Workspace.md)
- [H02 · Codex conversation](docs/H02.md)
- [H04 and H06 · JavaScript and simulations](docs/H04-H06.md)
- [H05 and H07 · Grimoire, graph and reflection](docs/H05-H07.md)
- [Technical glossary](docs/glossary.md)

## Verify

```sh
npm run check:codex
npm run typecheck
npm test
npm run build
npm run test:browser
```

The transport probe needs the CLI and makes no model request. The automated tests use disposable data and a fake provider. The browser suite needs Chromium at `/usr/bin/chromium` or `CHROMIUM_PATH` set to its executable. The tests exercise the production build. Never point tests at a real library.

The implementation draws design inspiration from [LearnHarness](https://github.com/amosblomqvist/learnharness). The UI and runtime here were implemented independently. No LearnHarness code or assets were vendored.
