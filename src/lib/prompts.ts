/**
 * Reader-defined questions for writers.
 *
 * Stored on the inbox document as a bounded JSON string (`prompts`) and copied into
 * each sealed note's answers as a bounded JSON string (`answers`). Keeping the shape
 * as JSON text keeps the Firestore rules simple — the fields are public link settings
 * and sealed content, not credentials — and lets the library grow without a rules
 * change for every new prompt shape.
 */

export type PromptKind = 'poll' | 'text';

export interface PromptDef {
  /** Stable id used by the writer form and the answer snapshot. */
  id: string;
  kind: PromptKind;
  question: string;
  /** Empty for `text`; 2–6 unique strings for `poll`. */
  options: string[];
  required: boolean;
}

/** A writer's answer, snapshotted with the question text so it still reads well if the reader edits prompts later. */
export interface PromptAnswer {
  id: string;
  kind: PromptKind;
  question: string;
  answer: string;
}

export const MAX_PROMPTS = 5;
export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 6;
export const MAX_PROMPT_QUESTION = 140;
export const MAX_PROMPT_OPTION = 60;
export const MAX_TEXT_ANSWER = 200;
export const MAX_PROMPTS_JSON = 6000;
export const MAX_ANSWERS_JSON = 4000;

const PROMPT_ID_RE = /^[a-zA-Z0-9_-]+$/;

export function makePromptId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `p_${Date.now().toString(36)}_${rand}`;
}

function cleanOneLine(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Accepts a raw JSON string or an array; always returns a valid, bounded prompt list. */
export function sanitizePromptList(raw: unknown): PromptDef[] {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];

  const out: PromptDef[] = [];
  const seenIds = new Set<string>();

  for (const item of data) {
    if (out.length >= MAX_PROMPTS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const kind: PromptKind | null =
      rec.kind === 'poll' ? 'poll' : rec.kind === 'text' ? 'text' : null;
    if (!kind) continue;

    const question = cleanOneLine(rec.question, MAX_PROMPT_QUESTION);
    if (!question) continue;

    let id = cleanOneLine(rec.id, 64) || makePromptId();
    if (!PROMPT_ID_RE.test(id) || seenIds.has(id)) id = makePromptId();
    seenIds.add(id);

    let options: string[] = [];
    if (kind === 'poll') {
      if (!Array.isArray(rec.options)) continue;
      for (const rawOption of rec.options) {
        const option = cleanOneLine(rawOption, MAX_PROMPT_OPTION);
        if (option && !options.includes(option)) options.push(option);
        if (options.length >= MAX_POLL_OPTIONS) break;
      }
      if (options.length < MIN_POLL_OPTIONS) continue;
    }

    out.push({ id, kind, question, options, required: Boolean(rec.required) });
  }

  return out;
}

export function serializePrompts(list: PromptDef[]): string {
  return JSON.stringify(sanitizePromptList(list));
}

/** Parses the inbox document's `prompts` field (JSON string, legacy arrays tolerated). */
export function parsePrompts(raw: unknown): PromptDef[] {
  return sanitizePromptList(raw);
}

/** Cleans a writer's answer snapshots (max 5). Empty answers are dropped. */
export function sanitizePromptAnswers(raw: unknown): PromptAnswer[] {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];

  const out: PromptAnswer[] = [];
  const seen = new Set<string>();
  for (const item of data) {
    if (out.length >= MAX_PROMPTS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const kind: PromptKind | null =
      rec.kind === 'poll' ? 'poll' : rec.kind === 'text' ? 'text' : null;
    if (!kind) continue;
    const question = cleanOneLine(rec.question, MAX_PROMPT_QUESTION);
    const answer = String(rec.answer ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_TEXT_ANSWER);
    if (!question || !answer) continue;
    let id = cleanOneLine(rec.id, 64) || `a_${out.length}`;
    if (seen.has(id)) id = `${id}_${out.length}`;
    seen.add(id);
    out.push({ id, kind, question, answer });
  }
  return out;
}

export function serializeAnswers(list: PromptAnswer[]): string {
  return JSON.stringify(sanitizePromptAnswers(list));
}
