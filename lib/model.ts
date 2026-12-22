import {
  generation,
  environment,
  emptyEnvironment,
  review,
  evidenceLabels,
} from './environment.ts';
import { z } from 'zod';
const key = z.string().min(1).max(160);
const text = z.string().max(1_000_000);
export const message = z.object({
  id: key,
  role: z.enum(['user', 'assistant', 'summary', 'archive']),
  text,
  excluded: z.boolean().optional(),
  status: z.enum(['pending', 'interrupted', 'failed']).optional(),
  error: z.string().optional(),
});
export const conversation = z.object({
  id: key,
  title: z.string().max(256),
  updated: z.number(),
  messages: z.array(message),
  code: text.optional(),
  example: z.boolean().optional(),
});
export const note = z.object({
  id: key,
  title: text,
  text,
  source: z.string(),
  links: z.array(key),
  evidence: z.enum(Object.keys(evidenceLabels) as (keyof typeof evidenceLabels)[]).optional(),
});
export const library = z.object({
  version: z.literal(1),
  environment: environment.default(emptyEnvironment),
  threads: z.array(conversation),
  profile: text.max(8000),
  journal: z.array(z.object({ id: key, date: z.string(), text })),
  notes: z.array(note),
});
export type Library = z.infer<typeof library>;
export type Conversation = z.infer<typeof conversation>;
export type Message = z.infer<typeof message>;
export const blank = (): Library => ({
  version: 1,
  environment: emptyEnvironment(),
  threads: [],
  profile: '',
  journal: [],
  notes: [],
});
export { generation };
export type Generation = z.infer<typeof generation>;
export type ModelChoice = {
  model: string;
  label: string;
  efforts: string[];
  defaultEffort?: string;
  isDefault: boolean;
};
export const action = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('send'),
    generation: generation.optional(),
    review: review.optional(),
    id: key,
    requestId: key,
    text: text.trim().min(1).max(60000),
  }),
  z.object({
    op: z.literal('inspect'),
    id: key,
    text: text.trim().max(60000),
    research: z.boolean(),
  }),
  z.object({ op: z.literal('preferred'), generation: generation.optional() }),
  z.object({ op: z.literal('stop'), id: key }),
  z.object({ op: z.literal('delete'), id: key }),
  z.object({ op: z.literal('exclude'), id: key, mid: key }),
  z.object({ op: z.literal('notes'), notes: library.shape.notes }),
  z.object({
    op: z.literal('memory'),
    before: library
      .pick({ environment: true, profile: true, journal: true, notes: true })
      .optional(),
    environment: environment.optional(),
    notes: library.shape.notes.optional(),
    profile: text.max(8000),
    journal: library.shape.journal,
  }),
  z.object({ op: z.literal('code'), id: key, code: text }),
  z.object({ op: z.literal('example') }),
  z.object({ op: z.literal('restore'), data: library }),
  z.object({ op: z.literal('import'), threads: z.array(conversation) }),
]);
export type Action = z.infer<typeof action>;
export function example(): Conversation {
  return {
    id: 'sample',
    example: true,
    updated: Date.now(),
    title: 'When copies share an address',
    messages: [
      {
        id: 'demo-1',
        role: 'user',
        text: 'Why did changing a draft also change the original record?',
      },
      {
        id: 'demo-2',
        role: 'assistant',
        text: 'The draft and the original can have **different names and the same address**. Spread copies the outer object. The address inside it still points to the same place.\n\n~~~js\nconst original = { address: { city: "Oslo" } };\nconst draft = { ...original };\ndraft.address.city = "Lima";\nconsole.log(original.address.city);\n~~~\n\nTry replacing the second line with `const draft = structuredClone(original);` and compare the output.',
      },
      { id: 'demo-3', role: 'user', text: 'Does copying a whole directory get expensive?' },
      {
        id: 'demo-4',
        role: 'assistant',
        text: 'For $n$ equally sized records, copying every record takes $O(n)$ space. If only one person is being edited, find that record first and clone just the selected object.',
      },
    ],
  };
}
export function legacy(raw: unknown): Conversation {
  const { time, turn: t } = z
    .object({
      time: z.string(),
      turn: z.object({
        after: z.number().int().nonnegative(),
        user: text.optional(),
        reply: text.optional(),
        note: text.optional(),
      }),
    })
    .parse(raw);
  const id = 'checkpoint-' + (t.after + 1);
  const content = t.note || [t.user, t.reply].filter(Boolean).join('\n\n');
  if (!content || !Number.isFinite(Date.parse(time))) throw Error('Invalid checkpoint');
  return {
    id,
    title: 'Checkpoint ' + (t.after + 1) + ' · Summary',
    updated: Date.parse(time),
    messages: [{ id: id + '-summary', role: 'summary', text: content }],
  };
}
