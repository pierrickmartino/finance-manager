import { describe, expect, it } from 'vitest';
import { relativeDay } from './recent-activity';

describe('relativeDay', () => {
  it('names today and yesterday', () => {
    expect(relativeDay(0)).toBe('Today');
    expect(relativeDay(1)).toBe('Yesterday');
  });

  it('counts the days within the past week', () => {
    expect(relativeDay(2)).toBe('2 days ago');
    expect(relativeDay(6)).toBe('6 days ago');
  });

  it('gives up from a week on, so the caller shows the date', () => {
    expect(relativeDay(7)).toBeNull();
    expect(relativeDay(40)).toBeNull();
  });

  it('gives up on a booking date in the future', () => {
    expect(relativeDay(-1)).toBeNull();
  });
});
