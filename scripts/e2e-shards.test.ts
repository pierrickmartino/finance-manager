import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { E2E_DIR, planShards, shardFiles } from '../e2e/support/shards';

describe('planShards', () => {
  test('spreads the heaviest files over the shards', () => {
    const files = ['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'd.spec.ts'];
    const weights = { 'a.spec.ts': 10, 'b.spec.ts': 9, 'c.spec.ts': 2, 'd.spec.ts': 1 };

    expect(planShards(files, weights, 2)).toEqual([
      ['a.spec.ts', 'd.spec.ts'],
      ['b.spec.ts', 'c.spec.ts'],
    ]);
  });

  test('gives a file without a weight the median one', () => {
    const files = ['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'new.spec.ts'];
    const weights = { 'a.spec.ts': 100, 'b.spec.ts': 60, 'c.spec.ts': 10 };

    expect(planShards(files, weights, 2)).toEqual([
      ['a.spec.ts', 'c.spec.ts'],
      ['b.spec.ts', 'new.spec.ts'],
    ]);
  });
});

describe('shardFiles', () => {
  test('runs every spec file in exactly one shard', () => {
    const specs = readdirSync(E2E_DIR).filter((file) => file.endsWith('.spec.ts'));

    const sharded = [1, 2, 3, 4].flatMap((shard) => shardFiles(`${shard}/4`));

    expect(sharded.toSorted()).toEqual(specs.map((file) => `**/${file}`).toSorted());
  });

  test.each(['', '0/4', '5/4', '1', 'one/four', '1/0'])('refuses the shard "%s"', (shard) => {
    expect(() => shardFiles(shard)).toThrow('E2E_SHARD');
  });
});
