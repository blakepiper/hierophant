import { z } from 'zod';
import { library, type Library } from './model.ts';

const steps = z.array(z.string().max(16)).max(24);
const artifact = z.object({
  key: z
    .string()
    .regex(/^hierophant\.lab\.visual\..+\.(saved|working)$/)
    .max(220),
  value: z.object({ demo: z.enum(['references', 'queue']), steps }),
});
const portable = library.extend({ artifacts: z.array(artifact).default([]) });
const encrypted = z.object({
  format: z.literal('hierophant-encrypted-1'),
  salt: z.string().length(24),
  iv: z.string().length(16),
  ciphertext: z.string(),
});
const utf8 = new TextEncoder();
function encode(bytes: Uint8Array) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 16384)
    text += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(text);
}
function decode(text: string) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', iterations: 600000, hash: 'SHA-256', salt },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(text: string, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(password, salt);
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8.encode(text));
  return JSON.stringify({
    format: 'hierophant-encrypted-1',
    salt: encode(salt),
    iv: encode(iv),
    ciphertext: encode(new Uint8Array(bytes)),
  });
}
export async function unpack(text: string, password: string) {
  let raw = JSON.parse(text);
  if (raw?.format) {
    const box = encrypted.parse(raw);
    const key = await derive(password, decode(box.salt));
    const bytes = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(box.iv) },
      key,
      decode(box.ciphertext),
    );
    raw = JSON.parse(new TextDecoder().decode(bytes));
  }
  const { artifacts, ...data } = portable.parse(raw);
  return { data, artifacts };
}
export function serialize(data: Library, full: boolean) {
  const visible = new Set(
    data.threads.flatMap((t) => t.messages.filter((m) => !m.excluded).map((m) => m.id)),
  );
  const copy = full
    ? data
    : {
        ...data,
        environment: { ...data.environment, sources: [] },
        threads: data.threads.map((t) => ({
          ...t,
          messages: t.messages.filter((m) => !m.excluded),
        })),
        notes: data.notes.filter((n) => !n.source || visible.has(n.source)),
      };
  const artifacts = [];
  if (full) {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('hierophant.lab.visual.')) continue;
      const suffix = key.slice('hierophant.lab.visual.'.length);
      if (
        !data.threads.some((t) => suffix === t.id + '.working' || suffix === t.id + '.saved') &&
        !['default.working', 'default.saved'].includes(suffix)
      )
        continue;
      const entry = artifact.parse({ key, value: JSON.parse(localStorage.getItem(key) ?? 'null') });
      artifacts.push(entry);
    }
  }
  return JSON.stringify({ ...copy, artifacts });
}
