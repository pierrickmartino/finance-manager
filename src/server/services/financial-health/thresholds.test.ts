import { expect, it } from 'vitest';
import { BALANCE_CONFIDENCE, THRESHOLDS_VERSION } from './thresholds';

it('states a new version when the age limit Attention sets for entered values changes', () => {
  // The limit is set in attention/pension.ts, where nothing says that Financial health states a
  // version. Changing it there fails here: raise THRESHOLDS_VERSION, then write both down again.
  expect({
    version: THRESHOLDS_VERSION,
    maxValueMonths: BALANCE_CONFIDENCE.maxValueMonths,
  }).toEqual({ version: 1, maxValueMonths: 15 });
});
