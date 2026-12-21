# Technical glossary

## H02 Codex conversation

Return to [H02 Codex conversation](H02.md).

### App Server

The Codex process that exposes a protocol for authentication checks, thread controls, and turn events. Hierophant runs a child process for each live reply using the installed `codex` executable. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

### Standard input and output

A program’s input and output streams, often called stdin and stdout. Hierophant writes requests to the App Server’s stdin and reads replies and notifications from its stdout. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

### JSON Lines

A text format with one JSON value per line. App Server’s standard streams use this framing so the client can process each complete message as it arrives. A reply to a request carries the same request ID. Notifications omit it. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

### Remote procedure call

A request to invoke a named operation on another process. Some App Server operations have names such as `thread/resume` and take parameters such as a thread ID. The browser sends named library actions through the local HTTP route. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

### Thread, turn, and item

A thread is a Codex conversation that can span multiple requests. A turn is the request and response cycle within a thread. Items are separately identified entries in the turn, such as assistant messages. Hierophant pairs its local conversation ID with a server-side Codex thread ID and accepts text for the current turn. See [Streaming and recovery](H02.md#streaming-and-recovery).

### Approval policy and sandbox

The approval policy controls whether Codex can ask to run an action outside its normal permissions. The sandbox controls what sandboxed commands can read, write, or connect to. Hierophant checks the `never` approval policy and read-only policy with command network access disabled before starting a turn. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

### Model provider

The service selected by Codex to run a model request. Hierophant checks that Codex selects the OpenAI provider with ChatGPT sign-in before a live turn. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

### Transaction

A group of database changes that either commit together or roll back together. The library route uses a transaction to record a user message and make a pending assistant reply visible together. See [From the composer to Codex](H02.md#from-the-composer-to-codex).

## Workspace

- **Loopback** means this machine's own network interface. The [local server](Workspace.md) listens at 127.0.0.1.
- **SQLite transaction** groups an update so that either all its changes take effect or the earlier state survives. See [private library](Workspace.md#h03--private-library).
- **Checkpoint** is a numbered account of a past discussion. An [imported summary](Workspace.md#import-earlier-material) is not a transcript.
- **Draft** is unsent text in the composer. [Project access](Workspace.md#h08--folder-reader) lets the user copy selected file content into one.
- [Scratchpad isolation](H04-H06.md) and [claim and evidence definitions](H05-H07.md#technical-glossary) describe the optional tools.
