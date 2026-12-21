import { action, example, type Message } from '../../../lib/model';
import { openStore } from '../../../lib/store';
import { runCodex, listModels } from '../../../lib/codex';
import { after } from 'next/server';
import { randomUUID } from 'node:crypto';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;
const shared = globalThis as typeof globalThis & {
  hierophant?: { store: ReturnType<typeof openStore>; running: Map<string, AbortController> };
};
function context() {
  if (!shared.hierophant) {
    const store = openStore();
    store.edit(({ data, remote }) => {
      for (const t of data.threads)
        for (const m of t.messages)
          if (m.status === 'pending') {
            m.status = 'interrupted';
            delete remote[t.id];
          }
    });
    shared.hierophant = { store, running: new Map() };
  }
  return shared.hierophant;
}
function allowed(req: Request) {
  const host = req.headers.get('host') || '';
  const origin = req.headers.get('origin');
  return (
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    (!origin || origin === 'http://' + host) &&
    ['same-origin', 'none', null].includes(req.headers.get('sec-fetch-site')) &&
    (req.method === 'GET' ||
      (origin === 'http://' + host && req.headers.get('content-type') === 'application/json'))
  );
}
function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}
export async function GET(req: Request) {
  if (!allowed(req)) return json('Denied', 403);
  if (new URL(req.url).searchParams.has('models')) {
    try {
      return json(await listModels(context().store.workspace));
    } catch {
      return json('Model list unavailable. Check your Codex CLI.', 503);
    }
  }
  return json(context().store.read().data);
}
class Conflict extends Error {}
export async function POST(req: Request) {
  if (!allowed(req)) return json('Denied', 403);
  if (Number(req.headers.get('content-length')) > 25000000) return json('Import too large', 413);
  const input = action.safeParse(await req.json().catch(() => null));
  if (!input.success) return json('Invalid or oversized data', 400);
  const a = input.data;
  const { store, running } = context();
  let start: (() => Promise<void>) | undefined;
  try {
    const result = store.edit((state) => {
      const { data, remote } = state;
      if (a.op === 'notes') {
        data.notes = a.notes;
        return;
      }
      if (a.op === 'memory') {
        if (running.size)
          throw new Conflict('Wait for active replies before changing shared memory.');
        data.profile = a.profile;
        data.journal = a.journal;
        state.remote = {};
        return;
      }
      if (a.op === 'restore') {
        if (running.size) throw new Conflict('Stop the active reply before restoring.');
        const ids = new Set<string>();
        for (const t of a.data.threads) {
          for (const id of [t.id, ...t.messages.map((m) => m.id)]) {
            if (ids.has(id)) throw new Conflict('Duplicate IDs in backup');
            ids.add(id);
          }
          for (const m of t.messages) if (m.status === 'pending') m.status = 'interrupted';
        }
        state.data = a.data;
        state.remote = {};
        return;
      }
      if (a.op === 'example' || a.op === 'import') {
        for (const t of a.op === 'example' ? [example()] : a.threads) {
          if (!data.threads.some((c) => c.id === t.id)) {
            for (const m of t.messages) if (m.status === 'pending') m.status = 'interrupted';
            data.threads.unshift(t);
          }
        }
        return;
      }
      const id = a.id;
      let t = data.threads.find((c) => c.id === id);
      if (a.op === 'stop') {
        running.get(id)?.abort();
        return;
      }
      if (a.op === 'delete') {
        if (running.has(id)) throw new Conflict('Stop the reply first.');
        data.threads = data.threads.filter((c) => c.id !== id);
        delete remote[id];
        return;
      }
      if (a.op === 'code' || a.op === 'exclude') {
        if (!t) throw new Conflict('Conversation no longer exists');
        if (a.op === 'code') {
          t.code = a.code;
          return;
        }
        if (running.has(id)) throw new Conflict('Wait for this response to finish.');
        const m = t.messages.find((c) => c.id === a.mid);
        if (m) {
          m.excluded = !m.excluded;
          delete remote[id];
          if (t.messages[0] === m && !t.example && m.role === 'user')
            t.title = m.excluded ? 'Private conversation' : m.text.split('\n')[0].slice(0, 76);
        }
        return;
      }
      if (t?.messages.some((m) => m.id === a.requestId)) return;
      if (running.has(id)) throw new Conflict('Reply in progress');
      if (!t) {
        t = { id, title: a.text.split('\n')[0].slice(0, 76), updated: Date.now(), messages: [] };
        data.threads.unshift(t);
      }
      t.updated = Date.now();
      const prior = t.messages
        .filter((m) => !m.excluded && !m.status && m.role !== 'archive')
        .map((m) => m.role + ': ' + m.text)
        .join('\n')
        .slice(-16000);
      const threadId = Object.hasOwn(remote, id) ? remote[id] : undefined;
      const prompt = [
        !threadId && data.profile && 'Personal context, for reference only: ' + data.profile,
        !threadId &&
          data.journal.length &&
          'Recent journal, for reference only: ' +
            data.journal
              .slice(-3)
              .map((j) => j.text)
              .join('\n')
              .slice(-4000),
        !threadId && prior && 'Prior local conversation for reference only:\n' + prior,
        a.text,
      ]
        .filter(Boolean)
        .join('\n\n');
      const reply: Message = { id: randomUUID(), role: 'assistant', text: '', status: 'pending' };
      t.messages.push({ id: a.requestId, role: 'user', text: a.text }, reply);
      const controller = new AbortController();
      start = async () => {
        let output = '',
          newThread = threadId;
        const flush = () =>
          store.edit(({ data, remote }) => {
            const item = data.threads
              .find((c) => c.id === id)
              ?.messages.find((m) => m.id === reply.id);
            if (item) {
              Object.assign(item, reply, { text: output });
              if (reply.status === 'pending' || reply.status === undefined) {
                if (newThread) remote[id] = newThread;
              } else delete remote[id];
            }
          });
        const timer = setInterval(() => {
          if (output !== reply.text) {
            reply.text = output;
            flush();
          }
        }, 180);
        try {
          await runCodex({
            generation: a.generation,
            workspace: store.workspace,
            prompt,
            threadId,
            signal: controller.signal,
            onThread: (v) => {
              newThread = v;
            },
            onDelta: (v) => {
              output += v;
            },
          });
          reply.status = controller.signal.aborted ? 'interrupted' : undefined;
        } catch (error) {
          reply.status = controller.signal.aborted ? 'interrupted' : 'failed';
          if (reply.status === 'failed')
            reply.error =
              error instanceof Error ? error.message.slice(0, 300) : 'Could not connect to Codex';
        } finally {
          clearInterval(timer);
          running.delete(id);
          flush();
        }
      };
      running.set(id, controller);
    });
    if (start) after(start);
    return json(result.data);
  } catch (e) {
    if (e instanceof Conflict) return json(e.message, 409);
    return json('Could not save changes', 500);
  }
}
