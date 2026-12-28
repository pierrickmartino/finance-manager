import type { DataConfidence } from '@/lib/financial-health/indicator';

/** Data confidence (GLOSSARY) of a figure nothing casts doubt on. */
export const COMPLETE: DataConfidence = { level: 'complete', reasons: [] };

/**
 * Data confidence of a figure that can't be worked out, and why: what makes it impossible first,
 * then what is wrong with the `data` it reads, which may be the cause.
 */
export const unavailable = (text: string, data: DataConfidence = COMPLETE): DataConfidence => ({
  ...data,
  level: 'unavailable',
  reasons: [{ text }, ...data.reasons],
});
