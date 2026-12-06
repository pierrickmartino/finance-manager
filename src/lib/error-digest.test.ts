import { describe, expect, it } from 'vitest';
import { digestOf } from './error-digest';

describe('digestOf', () => {
  it("reads a Server Component error's digest", () => {
    expect(digestOf(Object.assign(new Error('boom'), { digest: '1234' }))).toBe('1234');
  });

  it('has none for a plain Error, a non-string digest, or a thrown non-Error', () => {
    expect(digestOf(new Error('boom'))).toBeUndefined();
    expect(digestOf(Object.assign(new Error('boom'), { digest: 42 }))).toBeUndefined();
    expect(digestOf('boom')).toBeUndefined();
  });
});
