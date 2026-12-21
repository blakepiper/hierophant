import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { blank, legacy, library, type Library } from './model.ts';
const fields = z.object({
  turn: z.object({
    page: z.string().optional(),
    topics: z.array(z.string()).default([]),
    evidence: z
      .record(
        z.string(),
        z.object({
          note: z.string(),
          assisted: z.boolean(),
          result: z.string(),
          stage: z.string(),
        }),
      )
      .default({}),
  }),
});
export function readLegacy(root: string) {
  const path = join(root, 'player', 'turns');
  const data = blank();
  const latest = new Map<string, Library['notes'][number]>();
  const seen = new Map<string, Set<string>>();
  for (const file of readdirSync(path)
    .filter((f) => /^\d{9}\.json$/.test(f))
    .sort()) {
    const raw = JSON.parse(readFileSync(join(path, file), 'utf8'));
    const { turn } = fields.parse(raw);
    const t = legacy(raw);
    if (t.id !== 'checkpoint-' + parseInt(file, 10))
      throw Error('Checkpoint ID and filename disagree');
    const source = t.messages[0].id;
    const topics = turn.topics.map((v) =>
      v.replace(/^js\./, 'JavaScript · ').replaceAll('.', ' · '),
    );
    if (topics.length)
      t.title = (t.title.split(' · ')[0] + ' · ' + topics.join(', ')).slice(0, 250);
    data.threads.push(t);
    const keys = Object.keys(turn.evidence);
    for (const [topic, e] of Object.entries(turn.evidence)) {
      const links = seen.get(topic) ?? new Set<string>();
      for (const other of keys) if (other !== topic) links.add(other);
      seen.set(topic, links);
      latest.set(topic, {
        id: 'legacy-' + topic,
        title: topic.replace(/^js\./, 'JavaScript · ').replaceAll('.', ' · '),
        text: e.note,
        source,
        links: [],
        evidence: e.assisted
          ? 'guided'
          : e.result === 'shown' && ['independent', 'integrated'].includes(e.stage)
            ? 'independent'
            : 'unknown',
      });
    }
    if (turn.page) {
      const [head, ...body] = turn.page.split('\n');
      data.notes.push({
        id: t.id + '-page',
        title: head.replace(/^#+\s*/, ''),
        text: body.join('\n').trim() || head,
        source,
        links: [],
        evidence: 'unknown',
      });
    }
  }
  for (const [key, note] of latest) {
    note.links = [...(seen.get(key) ?? [])]
      .filter((other) => other > key)
      .map((other) => 'legacy-' + other);
    data.notes.push(note);
  }
  data.profile = readFileSync(join(root, 'player.md'), 'utf8')
    .replace(/\[([^\]]+)\]\(player\/turns\/\d+.json\)/g, '$1')
    .trim();
  if (data.profile.length > 8000) throw Error('Profile exceeds the editor limit.');
  return library.parse(data);
}
export function mergeLegacy(data: Library, source: Library) {
  const fresh = source.threads.filter((t) => !data.threads.some((e) => e.id === t.id));
  data.threads.push(...fresh);
  const notes = source.notes.filter(
    (n) =>
      !data.notes.some((e) => e.id === n.id) && fresh.some((t) => t.messages[0].id === n.source),
  );
  data.notes.push(...notes);
  if (!data.profile && fresh.length) data.profile = source.profile;
  return { summaries: fresh.length, notes: notes.length };
}
