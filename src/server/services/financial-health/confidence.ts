import type {
  ConfidenceReason,
  DataConfidence,
  HealthLink,
  HoldingKind,
} from '@/lib/financial-health/indicator';
import type { Naming } from './naming';

/** Data confidence (GLOSSARY) of a figure nothing casts doubt on. */
export const COMPLETE: DataConfidence = { level: 'complete', reasons: [] };

/**
 * The reason that something is wrong with one holding: "Everyday has no Import yet." `inGeneral` is
 * how a list over every figure says it, when `problem` depends on the dates one figure reads.
 */
export function holdingReason(
  naming: Naming,
  { kind, id, name }: { kind: HoldingKind; id: string; name: string },
  { problem, inGeneral = problem, link }: { problem: string; inGeneral?: string; link: HealthLink },
): ConfidenceReason {
  const called = naming.one(kind, name);
  return {
    text: `${called} ${problem}.`,
    about: { kind, id, name: called, problem: inGeneral },
    link,
  };
}

/**
 * Data confidence of a figure that can't be worked out, and why: what makes it impossible first,
 * then what is wrong with the `data` it reads, which may be the cause.
 */
export const unavailable = (text: string, data: DataConfidence = COMPLETE): DataConfidence => ({
  ...data,
  level: 'unavailable',
  reasons: [{ text }, ...data.reasons],
});

/** `data`'s confidence with reasons of the figure's own first: Partial when there is any. */
export const partialFor = (
  reasons: readonly ConfidenceReason[],
  data: DataConfidence = COMPLETE,
): DataConfidence =>
  reasons.length === 0
    ? data
    : { ...data, level: 'partial', reasons: [...reasons, ...data.reasons] };

/**
 * Data confidence of a figure read from two kinds of data, neither Unavailable: the reasons of
 * both, one they share (a Stale Account) told once.
 */
export function bothConfidences(a: DataConfidence, b: DataConfidence): DataConfidence {
  const isIn = (reason: ConfidenceReason) =>
    a.reasons.some(({ text, link }) => text === reason.text && link?.href === reason.link?.href);
  const note = a.note ?? b.note;
  return {
    ...partialFor([...a.reasons, ...b.reasons.filter((reason) => !isIn(reason))]),
    ...(note && { note }),
  };
}
