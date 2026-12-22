// The error log's pure parts: the kinds of mistake and the counts the page
// shows. No React here, so tests/mistakes.test.mts can import it.
import type { Mistake, MistakeKind } from "../../lib/types.ts";

export interface KindInfo {
  id: MistakeKind;
  label: string;
  /** one line on when to pick it */
  hint: string;
}

/** In the order the form lists them: the most common first. */
export const KINDS: KindInfo[] = [
  { id: "unknown", label: "Didn't know it", hint: "The knowledge wasn't there yet" },
  { id: "careless", label: "Careless slip", hint: "Knew it, slipped anyway" },
  { id: "misread", label: "Misread it", hint: "Read the question or the situation wrong" },
  { id: "forgot", label: "Forgot it", hint: "Learned it once, it didn't come back" },
  { id: "method", label: "Wrong method", hint: "Went about it the wrong way" },
  { id: "rushed", label: "Rushed", hint: "Ran out of time or hurried it" },
];

export const KIND_IDS = KINDS.map((k) => k.id);

const BY_ID = new Map(KINDS.map((k) => [k.id, k]));

export function kindLabel(kind: MistakeKind): string {
  return BY_ID.get(kind)?.label ?? "Didn't know it";
}

type Countable = Pick<Mistake, "kind" | "times" | "fixed_on">;

/**
 * How often each kind happened, repeats included, most first. Kinds that never
 * happened are left out. Fixed mistakes count too: the pattern is what was
 * done, not what is still open.
 */
export function kindCounts(mistakes: Countable[]): { kind: KindInfo; count: number }[] {
  const counts = new Map<MistakeKind, number>();
  for (const m of mistakes) counts.set(m.kind, (counts.get(m.kind) ?? 0) + Math.max(1, m.times));
  return KINDS
    .map((kind) => ({ kind, count: counts.get(kind.id) ?? 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || KIND_IDS.indexOf(a.kind.id) - KIND_IDS.indexOf(b.kind.id));
}

/** Still to redo: not fixed yet, the oldest first. */
export function toRedo<T extends Pick<Mistake, "fixed_on" | "happened_on">>(mistakes: T[]): T[] {
  return mistakes.filter((m) => !m.fixed_on).sort((a, b) => a.happened_on.localeCompare(b.happened_on));
}

/** Made it again: one more time, back on the redo list, dated today. */
export function madeAgain(m: Pick<Mistake, "times">, today: string): Pick<Mistake, "times" | "fixed_on" | "happened_on"> {
  return { times: Math.max(1, m.times) + 1, fixed_on: null, happened_on: today };
}
