import { z } from 'zod';

export const documents = {
  'profile/identity': 'About me',
  'profile/ambitions': 'Ambitions',
  'profile/background': 'Background',
  'profile/interests': 'Interests',
  'profile/preferences': 'Learning preferences',
  'instructions/personal': 'Personal instructions',
  'learning/capabilities': 'Capabilities and priorities',
  'learning/open-questions': 'Open questions',
  'learning/observations': 'Observations',
  'knowledge/architecture': 'Architecture',
  'knowledge/professional-context': 'Professional context',
  'knowledge/development-environment': 'Development environment',
};
export type DocumentKey = keyof typeof documents;
export const keys = Object.keys(documents) as DocumentKey[];
export const source = z.object({
  name: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(300000),
  date: z.string().max(40),
  enabled: z.boolean(),
  fingerprint: z.string().length(64).optional(),
});
export const generation = z.object({
  model: z.string().min(1).max(160),
  effort: z.string().min(1).max(160).optional(),
});
export const environment = z.object({
  preferred: generation.optional(),
  pages: z.partialRecord(z.enum(keys), z.string().max(8000)).default({}),
  recall: z.boolean().default(false),
  quizzes: z.enum(['adaptive', 'requested', 'off']).default('adaptive'),
  sources: z
    .array(source)
    .max(50)
    .refine(
      (items) =>
        items.reduce((n, item) => n + item.text.length, 0) <= 3000000 &&
        new Set(items.map((s) => s.name)).size === items.length,
    )
    .default([]),
});
export type Environment = z.infer<typeof environment>;
export const emptyEnvironment = () => environment.parse({});
export type Section = { id: string; label: string; reason: string; text: string };
export type Preview = {
  retrieved: boolean;
  instructions: string;
  sections: Section[];
  revision: string;
  warnings: string[];
};
export const review = z.object({
  revision: z.string().length(64),
  omit: z.array(z.string().max(500)).max(100),
  research: z.boolean(),
});
export type Review = z.infer<typeof review>;
export const evidenceLabels = {
  unknown: 'Unknown',
  exposed: 'Encountered',
  recognized: 'Recognized',
  guided: 'Guided work',
  independent: 'Independent evidence',
  applied: 'Applied independently',
  diagnosed: 'Diagnosed unfamiliar failure',
  transferred: 'Transferred across domains',
};
export function safeDocument(name: string, text: string) {
  return (
    !/(^|[/\\])\.|(?:secret|password|credentials?|tokens?|private[-_]key)|\.(pem|key|env|p12|sqlite|db)$/i.test(
      name,
    ) &&
    !/\x00|-----BEGIN [^\n]*PRIVATE KEY|(?:password|api[_-]?key|access[_-]?token)\s*[:=]\s*["']?[^\s]{6,}|\b(?:ghp_|github_pat_|sk-proj-|AKIA)[\w-]{12,}/i.test(
      text,
    )
  );
}
