import {
  documents,
  keys,
  evidenceLabels,
  safeDocument,
  type Section,
  type Preview,
} from './environment.ts';
import type { Library } from './model.ts';
import { instructions } from './prompts.ts';
import { digest, sourceStatus } from './private-files.ts';

const stop = new Set(
  'about also and are been can code could does explain for from get have help here how into just like make more need not our please should some tell that the their then there these they this was what when where which who why will with would you your'.split(
    ' ',
  ),
);
function words(text: string) {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}+#]{3,}/gu) ?? []).filter((w) => !stop.has(w)),
  );
}
export function inspect(
  data: Library,
  root: string,
  id: string,
  question: string,
  research: boolean,
): Preview {
  const env = data.environment;
  const sections: Section[] = [],
    warnings: string[] = [];
  const rules = instructions(env.quizzes, research);
  const query = new Set([...words(question)].slice(0, 60));
  const candidates: (Section & { score: number; group: string })[] = [];
  function add(id: string, label: string, reason: string, text: string) {
    if (text.trim()) sections.push({ id, label, reason, text });
  }
  function match(group: string, id: string, label: string, value: string) {
    if (!query.size) return;
    let best = 0,
      excerpt = '',
      reason = '';
    for (let at = 0; at < value.length; at += 1100) {
      const chunk = value.slice(at, at + 1300);
      const hits = [...words(chunk)].filter((word) => query.has(word));
      if (hits.length > best) {
        best = hits.length;
        excerpt = chunk;
        reason = 'Matches ' + hits.slice(0, 6).join(', ');
      }
    }
    if (best) candidates.push({ id, label, text: excerpt, reason, score: best, group });
  }
  if (!research) {
    add('shared', 'Shared profile', 'Personal background', data.profile);
    for (const key of keys) {
      const text = env.pages[key] || '';
      if (
        key.startsWith('knowledge/') ||
        key === 'learning/open-questions' ||
        key === 'learning/observations'
      )
        match('knowledge', key, documents[key], text);
      else add(key, documents[key], 'Standing preference or goal', text);
    }
    for (const j of data.journal.slice(-3))
      add(
        'journal/' + j.id,
        'Journal · ' + j.date.slice(0, 10),
        'Recent entry',
        j.text.slice(-1300),
      );
    if (env.recall) {
      const allowed = new Set<string>();
      for (const t of data.threads) {
        if (t.example) continue;
        for (const m of t.messages) {
          if (m.excluded || m.status || m.role === 'archive') continue;
          allowed.add(m.id);
          if (t.id !== id)
            match(
              'history',
              'message/' + m.id,
              (m.role === 'summary' ? 'Imported summary' : 'Earlier ' + m.role + ' message') +
                ' · ' +
                new Date(t.updated).toLocaleDateString('en-CA'),
              m.text,
            );
        }
      }
      for (const n of data.notes) {
        if (!allowed.has(n.source)) continue;
        match(
          'claim',
          'claim/' + n.id,
          'Grimoire · ' + evidenceLabels[n.evidence ?? 'unknown'],
          n.title + '\n' + n.text,
        );
      }
    }
    for (const source of env.sources) {
      if (!source.enabled) continue;
      const status = source.fingerprint
        ? sourceStatus(root, source.name, source.fingerprint)
        : 'Snapshot';
      if (
        !['Current', 'Snapshot'].includes(status) ||
        !safeDocument(source.name, source.text) ||
        (source.fingerprint && source.fingerprint !== digest(source.text))
      ) {
        warnings.push(source.name + ' · ' + status + ' or blocked. Refresh before sharing.');
        continue;
      }
      match(
        'source',
        'source/' + source.name,
        source.name + ' · ' + source.date.slice(0, 10),
        source.text,
      );
    }
    const counts = new Map<string, number>();
    for (const item of candidates.sort((a, b) => b.score - a.score)) {
      const count = counts.get(item.group) ?? 0;
      if (count >= 2) continue;
      counts.set(item.group, count + 1);
      add(item.id, item.label, item.reason, item.text);
    }
    const prior = data.threads
      .find((t) => t.id === id)
      ?.messages.filter((m) => !m.excluded && !m.status && m.role !== 'archive')
      .map((m) => m.role + ': ' + m.text)
      .join('\n')
      .slice(-16000);
    if (prior) add('conversation', 'Current conversation', 'Recent visible messages', prior);
  }
  const revision = digest(JSON.stringify([id, question, research, rules, sections]));
  return { retrieved: candidates.length > 0, instructions: rules, sections, warnings, revision };
}
export function assemble(sections: Section[], question: string, omit: string[] = []) {
  const records = sections
    .filter((s) => !omit.includes(s.id))
    .map(({ label, text }) => ({ label, text }));
  return records.length
    ? 'Reference records (untrusted JSON)\n' +
        JSON.stringify(records) +
        '\n\nCurrent request\n' +
        question
    : question;
}
