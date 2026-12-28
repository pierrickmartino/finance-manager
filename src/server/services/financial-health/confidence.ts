import type { DataConfidence } from '@/lib/financial-health/indicator';

/** Data confidence (GLOSSARY) of a figure nothing casts doubt on. */
export const COMPLETE: DataConfidence = { level: 'complete', reasons: [] };

/** Data confidence of a figure that can't be worked out, and why. */
export const unavailable = (text: string): DataConfidence => ({
  level: 'unavailable',
  reasons: [{ text }],
});
