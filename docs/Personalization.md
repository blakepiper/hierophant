# Private learning environment

Use **Memory & data** to personalize a library. Changes apply after **Save memory**. Everything works with a blank profile. Each library has its own pages, source permissions, history, observations and optional model default. Settings and drafts stay out of the public checkout.

## H09 · Pages

The default root is `~/.hierophant/`. Set `HIEROPHANT_HOME` before starting the server or running the CLI to use another private directory. Existing installations keep their shared profile, journal, conversations and claims. The first read creates missing Markdown files from the SQLite snapshot. To clear a page, save empty text. Deleting the file alone regenerates it.

| Location under the private root | Use |
| --- | --- |
| `profile/shared.md` | Original shared profile |
| `profile/{identity,ambitions,background,interests,preferences}.md` | Standing background |
| `instructions/personal.md` | Individual preferences within the app's permissions |
| `learning/capabilities.md` | Provisional learning priorities |
| `learning/{open-questions,observations}.md` | Topic-specific learning history |
| `knowledge/{architecture,professional-context,development-environment}.md` | Topic-specific reference pages |
| `library.sqlite` | Library, journal, source snapshots, linked evidence, page snapshot and Codex associations |
| `sources.json` | Machine-local paths for explicitly linked files |

Use the page selector under **Personalization** or edit a Markdown file directly. Each page accepts up to 8,000 characters. Use one editing tab and avoid simultaneous edits. Reload after editing externally. The server reads the files on each library read and synchronizes the snapshot on writes. Saving memory resets Codex continuation. Individual file replacements are atomic, but a machine crash during a multi-file write can require recovery from backup. Keep the entire directory private.

## H10 · Teaching preferences

[Teaching instructions](../lib/prompts.ts) are shared across installations. Personal material is labeled as reference data. The user can choose adaptive quizzes, requested quizzes or no popups. The model decides when to ask, so timing and format can vary. A valid completed quiz appears as a card and can open after the explanation. Escape dismisses it. The quiz response reaches chat only after **Add to draft** and Send.

For example, a learner could enter “I study ecology and want to understand how changes in salinity affect small organisms” in Ambitions. A preference could ask for predictions before experiments. A separate knowledge page could describe a synthetic tide pool dataset.

## H11 · Knowledge sources

**Add document** saves a local text snapshot. Expand its name to read the exact text. To register a specific file in a repository with change detection, run the following in the app checkout using the same private root as the server.

```sh
npm run source -- "Tide pool guide" "$HOME/example-lab/docs/tides.md"
```

Refresh the page, review the snapshot and enable **Share excerpts**. The name and matching excerpts can then reach OpenAI. A source may be disabled or removed in settings. Linked files are checked against the approved text before retrieval. If the file changes, run the command again and reapprove the refreshed snapshot. Reusing a name replaces its snapshot. Remove both snapshot and local binding with the following command.

```sh
npm run source -- "Tide pool guide" --remove
```

The browser cannot grant a server path. The CLI accepts individual text and source files without symlinks. For a PDF or textbook, export the relevant pages to plain text locally and review the result first. Each snapshot has a 300,000 character limit. A library accepts up to 50 files and three million source characters. Basic secret checks are incomplete. Only select material you have permission to share. No repository code is run. The temporary Project reader remains separate.

## H12 · Recall and evidence

**Learning & recall** optionally searches eligible messages, checkpoint summaries and linked Grimoire claims across the library. Other installations start with recall off. Local suggestions identify phrases such as “I learned” and quiz responses sent through chat. Edit the observation, classify the evidence, add it to pending changes and save memory. Use the Grimoire to review, correct or remove a claim. Reflection groups claims by evidence level. No background grading calls run.

[Retrieval](../lib/context.ts) ranks passages by distinct shared terms in the question. It selects at most two excerpts each from knowledge pages, other conversations, claims and enabled documents, up to 1,300 characters apiece. Exact word matches can miss synonyms or select incidental mentions. Current history is bounded to the latest 16,000 eligible characters. Each of the three latest journal entries contributes up to 1,300 characters. Local archive messages, unfinished replies, excluded messages and claims with missing sources are ineligible for recall. Manually copied material can still appear elsewhere.

## H13 · Research

Write a self-contained public question. Select the eye in the composer and enable **Research with live web search**. Verify the question and choose **Send for research**. Hierophant starts a separate Codex thread with live web search enabled. It omits personal records, documents, journal and conversation history. Search queries may reach external providers. The question and answer remain in the local conversation. Future turns can use them like other messages.

Research instructions ask for primary sources, dates, uncertainty and links near claims. Check the actual sources before relying on the answer. The app flags a missing search completion event. Ordinary turns disable web search. The read-only sandbox and provider checks still apply.

## H14 · Inspection and recovery

The eye shows the app instructions, selected records, selection reasons and question for a fresh turn. Expand an item to inspect it. Uncheck any item to omit it from that send. Reopen the inspector if the preview becomes stale. Reviewed sends and retrieval use fresh threads to avoid reusing previously supplied private material. Ordinary sends may resume an existing Codex thread. The preview covers app-provided context, not provider-internal prompts. Omission cannot retract earlier sends or remove information repeated in other records.

Save pending changes first. **Export JSON** omits excluded passages, directly attached claims, document snapshots and browser simulations. The export still contains personal pages and other private records. **Full backup** adds omitted content and simulations for the current browser origin. Both buttons produce plaintext. **Encrypted full backup** uses the browser's Web Crypto API with PBKDF2 and AES-GCM. Use a unique passphrase and keep it safe. There is no recovery service.

Enter the passphrase when applicable, select **Restore backup** and confirm replacement. Restore replaces local simulations and the library including personal pages. Restore disables history recall and document sharing. File paths stay on the original machine. Re-register linked files as needed. Check the preferred model on a different installation. Drafts, credentials, unsent quiz attempts and Codex thread associations are outside portable backups. The portable export limit is 22 MB before encryption. For larger libraries stop the app and copy the private directory. Browser simulations live separately.
