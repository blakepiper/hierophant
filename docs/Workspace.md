# Conversation, memory and project access

[Technical glossary](glossary.md) · [Milestone plan](../IMPLEMENTATION_PLAN.md)

The web app pairs a conversation reader with optional tools. A single loopback server stores a local reading copy and connects to Codex when the model picker opens or a message is sent. A user-selected folder is a separate browser resource. Its files stay out of the transcript until the user adds text to a draft and sends it.

## H01 · Reading and working

[The main page](../app/page.tsx) owns navigation, scroll positions and drafts. Search with Ctrl+K or Command+K. Toggle navigation with Ctrl+B or Command+B. Escape closes a workspace or dialog. Enter sends and Shift+Enter adds a line. The example is explicitly labeled and can be explored without sign-in. Following a saved claim opens its linked message.

A scratchpad is saved with an existing conversation shortly after edits. On the opening screen its code stays in memory until a conversation exists. Closing the browser before a save may discard drafts or recent changes. Simulations keep their own working state and saved steps in browser storage.

## H03 · Private library

[The server route](../app/api/library/route.ts) accepts same-origin mutations from the loopback UI. [The store](../lib/store.ts) writes a versioned JSON snapshot and internal Codex thread associations inside a SQLite transaction. A fresh server treats unfinished replies as interrupted. The UI searches the local reading copy in memory. This design favors a personal library. Large histories will eventually need incremental queries and updates.

The user controls the editable profile, journal and saved claims. New remote threads receive the profile, up to three recent journal entries within a 4,000-character budget and up to 16,000 characters of eligible thread history. Existing remote threads use Codex continuation. Exclusion severs that association for the conversation. Partial or failed replies remain readable. Previously transmitted context cannot be recalled by exclusion.

**Full backup** includes excluded passages. **Export JSON** omits them and directly attached claims. Both carry personal records. Browser simulation state, drafts, Codex associations and account credentials are outside the JSON format. Restore replaces the active library after confirmation. Stop active turns and back up first. The file picker accepts inputs totaling up to 22 MB. For larger libraries, stop the app and copy the entire private directory to a separate private location.

## H08 · Folder reader

[Project](../components/Project.tsx) uses the browser directory picker. It lists selected text and source formats up to 100 KB and skips hidden paths, dependencies and common build directories. Reading a file shows a local preview. Add to draft copies a file up to the displayed limit. Review its contents before sending. Revoke access drops the file list and preview. Existing copies remain in drafts and sent conversations. This version offers no host command, edit or write permission.

## Exercises

Run from the repository root after installing the dependencies in the [quick start](../README.md#run-locally). Use a disposable directory for verification.

```sh
lab="$(mktemp -d)"
echo "$lab"
HIEROPHANT_HOME="$lab" npm run dev
```

1. Open the example. Write a draft, navigate to the graph and return. The draft should remain. Search for Oslo and open the matching message. Narrow the window and reopen navigation.
2. Save a profile and journal entry using synthetic text. Exclude a message with the eye button. Compare the two JSON downloads and verify the excluded message appears only in the full backup. Restore the full backup to this disposable library. Refresh and verify the entry.
3. Select a folder with a synthetic JavaScript file in **Workspace → Project**. Read it locally and revoke access. Confirm that the viewer is empty. Reopen it and add the text to a draft. Verify that no message has been sent.
4. Stop the server, restart using the same directory and check the history. For a failure exercise set `HIEROPHANT_HOME="$PWD"` before starting a disposable server. The library request should fail because the directory is inside the public checkout. Stop it and restart with the lab path to recover. Remove only the disposable folder and synthetic downloads when done.

## Import earlier material

The browser previews individual numbered checkpoint files under **Memory & data**. For a whole legacy game directory, stop the server and use the [migration command](../scripts/import.ts). Substitute the path to your own checkout.

```sh
npm run import:legacy -- ../reference/thegame
npm run import:legacy -- ../reference/thegame --apply
```

The first command only counts records. The second reads the numbered JSON files and player profile, preserving checkpoint IDs in summary conversations. The [converter](../lib/migrate.ts) also imports saved pages and the latest recorded observation per evidence topic. Initial links indicate topics assessed together. They are editable associations. Only explicit unaided success at independent or integrated stage counts as independent evidence. Repeating the command skips already imported IDs. The source remains unchanged. This standard import skips the older archive. The optional historical import below preserves earlier material without activating game mechanics.

## Verification evidence

The Chromium test exercised simulated streaming, restart of the browser page, interrupted continuation, code output, a project read and revocation, a linked claim, saved profile, redacted export, full restore and repeat checkpoint import. A synthetic marker was absent from app source and built static files. Store tests independently verified reopening the database, transaction rollback, private file permissions and rejection of an in-checkout library. The tests use disposable records.

### Fill gaps in an existing migration

The optional historical import adds searchable local archive entries. Preview first. Back up the private library with the app stopped before applying changes.

```sh
npm run import:legacy -- ../reference/thegame --history-only
npm run import:legacy -- ../reference/thegame --history-only --apply
```

Search for **Archive** to browse earlier Q&A, assessment responses, the baseline profile and historical documents. **Learning history** collects baseline observations, checkpoint insights and individual evidence records. The importer uses the source IDs to skip records already present. It does not change the current profile, journal, claims or Codex associations. It reads the original game archive, baseline and turns plus the historical report card, learning path and preassessment when present. The older records have no recorded timestamp and sort before numbered conversations.

Archive messages stay out of the model prompt, even when you send a follow-up from that view. To discuss a passage, deliberately copy the relevant text into a message. Backups and exports may include archived content. Protect them as you would the library itself.
