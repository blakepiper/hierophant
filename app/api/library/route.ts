import { inspect, assemble } from '../../../lib/context';
import { sourceStatus } from '../../../lib/private-files';
import { action, example, type Message } from '../../../lib/model';
import { openStore } from '../../../lib/store';
import { runCodex, listModels } from '../../../lib/codex';
import { after } from 'next/server';
import { randomUUID } from 'node:crypto';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;
const shared = globalThis as typeof globalThis & {
  hierophant?: {
    factory: typeof openStore;
    store: ReturnType<typeof openStore>;
    running: Map<string, AbortController>;
  };
};
function context() {
  // Reload the store after a development schema change once active turns finish.
  if (
    shared.hierophant &&
    shared.hierophant.factory !== openStore &&
    !shared.hierophant.running.size
  ) {
    shared.hierophant.store.close();
    delete shared.hierophant;
  }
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
    shared.hierophant = { factory: openStore, store, running: new Map() };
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
  const { store } = context();
  const { data } = store.read();
  if (new URL(req.url).searchParams.has('sources'))
    return json(
      data.environment.sources.map((s) =>
        s.fingerprint ? sourceStatus(store.dir, s.name, s.fingerprint) : 'Snapshot',
      ),
    );
  return json(data);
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
    if (a.op === 'inspect')
      return json(inspect(store.read().data, store.dir, a.id, a.text, a.research));
    const result = store.edit((state) => {
      const { data, remote } = state;
      if (a.op === 'preferred') {
        data.environment.preferred = a.generation;
        return;
      }
      if (a.op === 'notes') {
        data.notes = a.notes;
        return;
      }
      if (a.op === 'memory') {
        if (running.size)
          throw new Conflict('Wait for active replies before changing shared memory.');
        if (
          a.before &&
          JSON.stringify(a.before) !==
            JSON.stringify({
              environment: data.environment,
              profile: data.profile,
              journal: data.journal,
              notes: data.notes,
            })
        )
          throw new Conflict('Memory changed elsewhere. Reload before saving.');
        if (a.environment) data.environment = a.environment;
        if (a.notes) data.notes = a.notes;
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
        for (const s of a.data.environment.sources) {
          s.enabled = false;
          delete s.fingerprint;
        }
        a.data.environment.recall = false;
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
      const research = a.review?.research ?? false;
      const preview = inspect(data, store.dir, id, a.text, research);
      if (a.review && a.review.revision !== preview.revision)
        throw new Conflict('Context changed. Review the message again.');
      // Never carry previously retrieved passages or one-turn exclusions into a resumed session.
      const isolated = !!a.review || preview.retrieved;
      const threadId = !isolated && Object.hasOwn(remote, id) ? remote[id] : undefined;
      if (isolated) delete remote[id];
      const prompt = threadId ? a.text : assemble(preview.sections, a.text, a.review?.omit);
      const reply: Message = { id: randomUUID(), role: 'assistant', text: '', status: 'pending' };
      t.messages.push({ id: a.requestId, role: 'user', text: a.text }, reply);
      const environmentSnapshot = JSON.stringify(data.environment),
        profileSnapshot = data.profile;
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
                if (
                  newThread &&
                  !isolated &&
                  JSON.stringify(data.environment) === environmentSnapshot &&
                  data.profile === profileSnapshot
                )
                  remote[id] = newThread;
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
            research,
            quizzes: data.environment.quizzes,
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
