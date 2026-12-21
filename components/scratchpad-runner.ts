const workerSource = String.raw`
"use strict";
const send = self.postMessage.bind(self);
self.onmessage = async ({ data: code }) => {
  let lines = 0;
  const write = (...values) => {
    if (lines++ >= 60) return;
    const line = values.map((value) => {
      if (typeof value === "string") return value.slice(0, 1000);
      try { return (JSON.stringify(value) ?? String(value)).slice(0, 1000); }
      catch { return "[unserializable value]"; }
    }).join(" ").slice(0, 2000);
    send({ kind: "line", value: line });
  };
  const output = Object.freeze({ log: write, info: write, warn: write, error: write, table: write });
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const run = new AsyncFunction("console", '"use strict";\n' + code);
    const result = await run(output);
    if (result !== undefined) write(result);
    send({ kind: "done" });
  } catch (error) {
    send({ kind: "error", value: String(error).slice(0, 1000) });
  }
};

// The worksheet needs one worker. Its CSP permits the enclosing frame to
// create this worker; remove worker creation globals inside the worksheet.
for (const name of ["Worker", "SharedWorker", "postMessage"]) {
  for (let scope = self; scope; scope = Object.getPrototypeOf(scope)) {
    if (Object.hasOwn(scope, name)) {
      Object.defineProperty(scope, name, { value: undefined, writable: false, configurable: false });
    }
  }
}
`;

const frameSource = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<script>
addEventListener("message", (event) => {
  if (event.source !== parent || event.ports.length !== 1 || typeof event.data !== "string") return;
  const port = event.ports[0];
  try {
    const url = URL.createObjectURL(new Blob([${JSON.stringify(workerSource)}], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (message) => port.postMessage(message.data);
    worker.onerror = () => port.postMessage({ kind: "error", value: "The isolated worker could not start." });
    worker.postMessage(event.data);
  } catch {
    port.postMessage({ kind: "error", value: "This browser could not start the isolated worker." });
  }
}, { once: true });
</script>`;

export type ScratchpadResult = 'complete' | 'error' | 'timeout';

export function runScratchpad(
  code: string,
  onLine: (line: string) => void,
  onEnd: (result: ScratchpadResult) => void,
): () => void {
  const frame = document.createElement('iframe');
  const channel = new MessageChannel();
  frame.hidden = true;
  frame.title = 'Isolated JavaScript runner';
  frame.sandbox.add('allow-scripts');
  frame.srcdoc = frameSource;

  let closed = false;
  let lines = 0;
  const close = () => {
    closed = true;
    window.clearTimeout(deadline);
    channel.port1.close();
    frame.remove();
  };

  const deadline = window.setTimeout(() => {
    close();
    onLine('Execution stopped after 1.5 seconds.');
    onEnd('timeout');
  }, 1500);

  channel.port1.onmessage = ({ data }) => {
    if (closed || !data || typeof data !== 'object') return;
    if (data.kind === 'line' && typeof data.value === 'string' && lines++ < 60) {
      onLine(data.value.slice(0, 2000));
    } else if (data.kind === 'done') {
      close();
      onEnd('complete');
    } else if (data.kind === 'error' && typeof data.value === 'string') {
      close();
      onLine(data.value.slice(0, 1000));
      onEnd('error');
    }
  };

  frame.addEventListener(
    'load',
    () => {
      if (!closed) frame.contentWindow?.postMessage(code, '*', [channel.port2]);
    },
    { once: true },
  );
  document.body.append(frame);

  return close;
}
