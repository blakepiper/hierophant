import { spawn } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { createInterface } from 'node:readline';

import type { Generation, ModelChoice } from './model.ts';
type Options = {
  generation?: Generation;
  prompt: string;
  threadId?: string;
  onThread: (id: string) => void;
  onDelta: (text: string) => void;
  signal: AbortSignal;
  workspace: string;
};

type Fields = Record<string, unknown>;

function fields(value: unknown): Fields {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Fields)
    : {};
}

const chatgptBase = 'https://chatgpt.com/backend-api/';
const instructions = [
  'You are Hierophant. Reply without a speaker label.',
  'Follow the user’s question and curiosity. Offer lessons, practice, or assessment when asked.',
  'Only when asked for an interactive quiz or to quiz the user, ask one question at a time. Respond solely with a fenced quiz block (opening line ```quiz, closing line ```) containing valid JSON with plain text fields question, options, answer and explanation. Use 2–6 distinct plausible options as strings and copy the correct string exactly into answer. Explain why in explanation. For free recall omit options and give a reference answer. Never reveal the solution in the question. Follow explicit requests for other formats.',
  'Keep this a conversation. Do not use tools or access local files.',
].join(' ');

const config = [
  'model_provider="openai"',
  `chatgpt_base_url="${chatgptBase}"`,
  'approval_policy="never"',
  'sandbox_mode="read-only"',
  'web_search="disabled"',
  'analytics.enabled=false',
  'allow_login_shell=false',
];
const disabledFeatures = [
  'shell_tool',
  'unified_exec',
  'apps',
  'hooks',
  'plugins',
  'browser_use',
  'computer_use',
  'image_generation',
  'multi_agent',
  'multi_agent_v2',
  'memories',
];

function stopped() {
  return new DOMException('The Codex turn was stopped.', 'AbortError');
}

type CatalogRequest = { workspace: string; signal: AbortSignal; catalog: true };
export function listModels(workspace: string) {
  return connect({ workspace, signal: AbortSignal.timeout(12000), catalog: true });
}
export function runCodex(opts: Options) {
  return connect(opts);
}
function connect(opts: CatalogRequest): Promise<ModelChoice[]>;
function connect(opts: Options): Promise<void>;
async function connect(opts: Options | CatalogRequest): Promise<void | ModelChoice[]> {
  if (opts.signal.aborted) throw stopped();
  const cwd = await realpath(opts.workspace);
  if (opts.signal.aborted) throw stopped();
  const child = spawn(
    'codex',
    [
      'app-server',
      '--listen',
      'stdio://',
      ...config.flatMap((value) => ['-c', value]),
      ...disabledFeatures.flatMap((feature) => ['--disable', feature]),
    ],
    { cwd, stdio: ['pipe', 'pipe', 'ignore'] },
  );
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));

  let nextId = 0;
  let threadId: string | undefined;
  let turnId: string | undefined;
  let turnRequested = false;
  let interruptTimeout: ReturnType<typeof setTimeout> | undefined;
  let onNotification: ((wire: Fields) => void) | undefined;
  type Request = { resolve: (result: Fields) => void; reject: (error: Error) => void };
  const pending = new Map<number, Request>();
  let failTurn: ((error: Error) => void) | undefined;
  let failure: Error | undefined;

  function fail(error: Error) {
    failure ??= error;
    for (const request of pending.values()) request.reject(failure);
    pending.clear();
    failTurn?.(failure);
  }

  function send(message: Fields) {
    if (!failure) child.stdin.write(JSON.stringify(message) + '\n');
  }

  function request(method: string, params: Fields = {}) {
    if (failure) return Promise.reject(failure);
    const id = ++nextId;
    return new Promise<Fields>((resolve, reject) => {
      pending.set(id, {
        resolve,
        reject: () => reject(new Error(`Codex ${method} failed.`)),
      });
      send({ id, method, params });
    }).catch((error) => {
      throw failure ?? error;
    });
  }

  function interrupt() {
    if (!turnRequested) {
      fail(stopped());
      return;
    }
    interruptTimeout ??= setTimeout(() => fail(stopped()), 1500);
    if (threadId && turnId) {
      // The completion event, rather than the RPC acknowledgment, closes the turn.
      void request('turn/interrupt', { threadId, turnId }).catch(() => fail(stopped()));
    }
  }

  child.on('error', () => fail(new Error('Could not launch the installed Codex CLI.')));
  child.stdin.on('error', () => fail(new Error('Codex closed its input.')));
  lines.on('error', () => fail(new Error('Codex closed its output.')));
  child.once('close', () => fail(new Error('Codex exited before the turn completed.')));
  lines.on('line', (line) => {
    if (failure) return;
    try {
      const wire = fields(JSON.parse(line));
      if (typeof wire.method === 'string') {
        if (typeof wire.id === 'string' || typeof wire.id === 'number') {
          send({ id: wire.id, error: { code: -32601, message: 'Server requests are disabled.' } });
        } else {
          onNotification?.(wire);
        }
      } else if (typeof wire.id === 'number') {
        const request = pending.get(wire.id);
        if (!request) return;
        pending.delete(wire.id);
        if (wire.error || !('result' in wire)) request.reject(new Error('Codex RPC failed.'));
        else request.resolve(fields(wire.result));
      }
    } catch {
      fail(new Error('Could not process Codex output.'));
    }
  });
  opts.signal.addEventListener('abort', interrupt, { once: true });
  const deadline = setTimeout(
    () => fail(new Error('Codex did not complete within five minutes.')),
    300_000,
  );
  try {
    await request('initialize', {
      clientInfo: { name: 'hierophant', title: 'Hierophant', version: '0.0.0' },
    });
    send({ method: 'initialized', params: {} });
    const effective = fields((await request('config/read', { cwd })).config);
    if (
      effective.model_provider !== 'openai' ||
      effective.chatgpt_base_url !== chatgptBase ||
      effective.approval_policy !== 'never' ||
      effective.sandbox_mode !== 'read-only'
    ) {
      throw new Error('Codex did not apply the required provider and sandbox settings.');
    }
    if (
      Object.values(fields(effective.mcp_servers)).some(
        (server) => fields(server).enabled !== false,
      )
    ) {
      throw new Error('Disable configured Codex MCP servers before opening a live turn.');
    }

    if ('catalog' in opts || opts.generation) {
      const models: ModelChoice[] = [];
      let cursor: string | undefined;
      do {
        const result = await request('model/list', {
          modelProvider: 'openai',
          cursor,
          includeHidden: false,
        });
        if (!Array.isArray(result.data)) throw Error('Unable to read the model list.');
        for (const row of result.data) {
          const m = fields(row);
          if (m.hidden || typeof m.model !== 'string') continue;
          const efforts: string[] = Array.isArray(m.supportedReasoningEfforts)
            ? m.supportedReasoningEfforts
                .map((e) => fields(e).reasoningEffort)
                .filter((v): v is string => typeof v === 'string')
            : [];
          models.push({
            model: m.model,
            label: typeof m.displayName === 'string' ? m.displayName : m.model,
            efforts,
            defaultEffort: efforts.find((e) => e === m.defaultReasoningEffort) ?? efforts[0],
            isDefault: m.isDefault === true,
          });
        }
        cursor = typeof result.nextCursor === 'string' ? result.nextCursor : undefined;
      } while (cursor);
      if ('catalog' in opts) return models;
      const selected = models.find((m) => m.model === opts.generation?.model);
      if (
        !selected ||
        (selected.efforts.length
          ? !selected.efforts.includes(opts.generation?.effort ?? '')
          : opts.generation?.effort !== undefined)
      )
        throw Error('Choose an available model and reasoning level.');
    }
    const account = fields((await request('account/read', { refreshToken: false })).account);
    if (account.type !== 'chatgpt') {
      throw new Error('Sign in to the installed Codex CLI with ChatGPT to use live conversation.');
    }
    const usage = await request('account/rateLimits/read');
    const buckets = [usage.rateLimits, ...Object.values(fields(usage.rateLimitsByLimitId))];
    const credits = buckets.map((bucket) => fields(fields(bucket).credits));
    if (
      usage.ordinaryUsageAllowed === false ||
      !credits.some((bucket) => bucket.hasCredits === false) ||
      credits.some((bucket) => bucket.hasCredits === true || bucket.unlimited === true)
    ) {
      throw new Error('Codex could not verify included usage without paid credit fallback.');
    }

    const settings = {
      cwd,
      approvalPolicy: 'never',
      sandbox: 'read-only',
      modelProvider: 'openai',
      serviceTier: 'default',
      developerInstructions: instructions,
    };
    const opened = opts.threadId
      ? await request('thread/resume', { ...settings, threadId: opts.threadId, excludeTurns: true })
      : await request('thread/start', settings);
    const thread = fields(opened.thread);
    const sandbox = fields(opened.sandbox);
    if (
      opened.modelProvider !== 'openai' ||
      opened.approvalPolicy !== 'never' ||
      opened.cwd !== cwd ||
      sandbox.type !== 'readOnly' ||
      sandbox.networkAccess !== false ||
      typeof thread.id !== 'string' ||
      !thread.id ||
      (opts.threadId && opts.threadId !== thread.id) ||
      fields(thread.status).type !== 'idle'
    ) {
      throw new Error('Codex did not return an idle thread with the required permissions.');
    }
    threadId = thread.id;
    opts.onThread(threadId);
    const onDelta = opts.onDelta;
    if (opts.signal.aborted) throw stopped();

    await new Promise<void>((resolve, reject) => {
      failTurn = reject;
      if (failure) return reject(failure);
      const early: Fields[] = [];
      const items = new Map<string, { text: string; completed: boolean }>();

      function append(id: string, delta: string, completed: boolean) {
        const item = items.get(id);
        if (item?.completed) return;
        items.set(id, { text: (item?.text ?? '') + delta, completed });
        if (delta) onDelta(delta);
      }

      function completeItem(value: unknown) {
        const item = fields(value);
        if (
          item.type !== 'agentMessage' ||
          typeof item.id !== 'string' ||
          typeof item.text !== 'string'
        )
          return;
        const streamed = items.get(item.id);
        if (streamed?.completed) return;
        const prefix = streamed?.text ?? '';
        if (!item.text.startsWith(prefix)) {
          fail(new Error('Codex output did not match the completed assistant message.'));
          return;
        }
        append(item.id, item.text.slice(prefix.length), true);
      }

      onNotification = (wire) => {
        const params = fields(wire.params);
        if (params.threadId !== threadId) return;
        if (!turnId) {
          if (early.length >= 256)
            fail(new Error('Codex sent too many events before acknowledging the turn.'));
          else early.push(wire);
          return;
        }
        const turn = fields(params.turn);
        if (wire.method === 'turn/completed' && turn.id === turnId) {
          onNotification = undefined;
          if (opts.signal.aborted || turn.status === 'interrupted') reject(stopped());
          else if (turn.status !== 'completed')
            reject(new Error('Codex reported that the turn failed.'));
          else {
            if (Array.isArray(turn.items)) turn.items.forEach(completeItem);
            resolve();
          }
          return;
        }
        if (params.turnId !== turnId || opts.signal.aborted) return;
        if (
          wire.method === 'item/agentMessage/delta' &&
          typeof params.itemId === 'string' &&
          typeof params.delta === 'string'
        )
          append(params.itemId, params.delta, false);
        if (wire.method === 'item/completed') completeItem(params.item);
      };

      turnRequested = true;
      void request('turn/start', {
        threadId,
        cwd,
        approvalPolicy: 'never',
        sandboxPolicy: { type: 'readOnly', networkAccess: false },
        ...opts.generation,
        serviceTierForTurn: 'default',
        input: [{ type: 'text', text: opts.prompt, text_elements: [] }],
      })
        .then((started) => {
          const turn = fields(started.turn);
          if (typeof turn.id !== 'string' || !turn.id)
            throw new Error('Codex did not return a turn ID.');
          turnId = turn.id;
          if (opts.signal.aborted) interrupt();
          for (const event of early) onNotification?.(event);
        })
        .catch(reject);
    });
  } catch (error) {
    throw opts.signal.aborted ? stopped() : error;
  } finally {
    clearTimeout(deadline);
    clearTimeout(interruptTimeout);
    opts.signal.removeEventListener('abort', interrupt);
    lines.close();
    child.stdin.end();
    const terminate = setTimeout(() => child.kill('SIGTERM'), 250);
    const kill = setTimeout(() => child.kill('SIGKILL'), 1000);
    await closed;
    clearTimeout(terminate);
    clearTimeout(kill);
  }
}
