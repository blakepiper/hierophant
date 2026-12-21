import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { conversation, type Conversation, type Library } from './model.ts';

const archiveEntry = z.object({
  id: z.string(),
  topic: z.string().optional(),
  question: z.string(),
  answer: z.string().optional(),
  user: z.string().optional(),
  reply: z.string().optional(),
});
const observation = z.object({
  stage: z.string(),
  note: z.string(),
  source: z.string().optional(),
  result: z.string().optional(),
  assisted: z.boolean().optional(),
  dimension: z.string().optional(),
});
const baseline = z.object({
  skills: z.record(z.string(), observation),
  context: z.string().optional(),
});
const turn = z.object({
  after: z.number().int(),
  insight: z.string().optional(),
  context: z.string().optional(),
  evidence: z.record(z.string(), observation).default({}),
  related: z.array(z.union([z.number(), z.string()])).optional(),
});
function record(
  id: string,
  title: string,
  updated: number,
  items: { id: string; text: string }[],
): Conversation {
  return conversation.parse({
    id: 'archive-' + id,
    title: title.replace(/\s+/g, ' ').slice(0, 250),
    updated,
    messages: items.map((m) => ({ ...m, id: 'archive-' + m.id, role: 'archive' })),
  });
}

// Historical material is discoverable locally, separate from the profile and journal.
export function readHistory(root: string) {
  const player = join(root, 'player');
  const read = (name: string) => JSON.parse(readFileSync(join(player, name), 'utf8'));
  const entries = z.array(archiveEntry).parse(read('archive.json'));
  const seed = baseline.parse(read('start.json'));
  const files = readdirSync(join(player, 'turns'))
    .filter((f) => /^\d{9}\.json$/.test(f))
    .sort();
  const turns = files.map((file) =>
    z.object({ turn, time: z.string() }).parse(read(join('turns', file))),
  );
  // The old archive has no timestamps. Sort it before the numbered sessions.
  const before = turns.length ? Date.parse(turns[0].time) - 1000 : 0;
  const result = entries.map((e, i) => {
    const text = [
      e.question,
      e.answer,
      e.user && '**Learner answer**\n\n' + e.user,
      e.reply && '**Feedback**\n\n' + e.reply,
    ]
      .filter(Boolean)
      .join('\n\n');
    return record(
      e.id,
      'Archive · ' + e.id + ' · ' + e.question.split('\n')[0],
      before - entries.length + i,
      [{ id: e.id, text }],
    );
  });
  const items = [];
  if (seed.context)
    items.push({ id: 'context', text: '### Original learner context\n\n' + seed.context });
  for (const [topic, v] of Object.entries(seed.skills)) {
    items.push({
      id: 'baseline-' + topic,
      text:
        '### ' +
        topic +
        ' · Baseline\n\n' +
        v.note +
        '\n\n' +
        [v.stage, v.source].filter(Boolean).join(' · '),
    });
  }
  for (const { turn: t } of turns) {
    const number = t.after + 1;
    const parts = [t.insight, t.context];
    for (const [topic, v] of Object.entries(t.evidence))
      parts.push(
        '**' +
          topic +
          '** · ' +
          [
            v.stage,
            v.dimension,
            v.result,
            v.assisted === undefined ? '' : v.assisted ? 'assisted' : 'unassisted',
          ]
            .filter(Boolean)
            .join(' · ') +
          '\n\n' +
          v.note,
      );
    if (t.related?.length) parts.push('Related records · ' + t.related.join(', '));
    if (parts.some(Boolean))
      items.push({
        id: 'observations-' + number,
        text: '### Checkpoint ' + number + '\n\n' + parts.filter(Boolean).join('\n\n'),
      });
  }
  if (items.length)
    result.push(record('observations', 'Learning history · Insights and evidence', before, items));
  for (const [id, title, file] of [
    ['report', 'Historical report card', join(root, 'reportcard.md')],
    ['path', 'Original learning path', join(root, '../docs/learning/learning-path.md')],
    ['assessment', 'Original preassessment', join(root, '../docs/learning/preassessment.md')],
  ]) {
    if (existsSync(file))
      result.push(
        record(id, 'Archive · ' + title, before - 1, [{ id, text: readFileSync(file, 'utf8') }]),
      );
  }
  return result;
}
export function mergeHistory(data: Library, records: Conversation[]) {
  const ids = new Set(data.threads.map((t) => t.id));
  const messageIds = new Set(data.threads.flatMap((t) => t.messages.map((m) => m.id)));
  let added = 0;
  for (const t of records) {
    if (ids.has(t.id)) continue;
    for (const m of t.messages) {
      if (messageIds.has(m.id)) throw Error('Duplicate archive message ID');
      messageIds.add(m.id);
    }
    ids.add(t.id);
    data.threads.push(t);
    added++;
  }
  return added;
}
