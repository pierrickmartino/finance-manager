/**
 * Splits the spec files into shards that take about as long as each other, for CI's parallel
 * E2E jobs. Playwright's own `--shard` balances the number of tests, not their duration, which
 * leaves one shard with almost half of the run.
 *
 * `shard-weights.json` holds each file's duration in seconds. Only the balance depends on it: a
 * file missing from it still runs, as if of median duration. Refresh it from the durations in
 * the reports when one CI shard takes much longer than the others.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import weights from './shard-weights.json' with { type: 'json' };

export const E2E_DIR = path.resolve(import.meta.dirname, '..');

type Weights = Readonly<Record<string, number>>;

function median(values: readonly number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 1;
}

/** Heaviest file first, each into the shard with the least to do so far. */
export function planShards(
  files: readonly string[],
  fileWeights: Weights,
  shardCount: number,
): string[][] {
  const unknownWeight = median(Object.values(fileWeights));
  const heaviestFirst = files
    .map((file) => ({ file, weight: fileWeights[file] ?? unknownWeight }))
    .toSorted((a, b) => b.weight - a.weight || a.file.localeCompare(b.file));
  const empty = Array.from({ length: shardCount }, () => ({ files: [] as string[], total: 0 }));

  return heaviestFirst
    .reduce((shards, { file, weight }) => {
      const lightest = Math.min(...shards.map((shard) => shard.total));
      const target = shards.findIndex((shard) => shard.total === lightest);
      return shards.map((shard, index) =>
        index === target ? { files: [...shard.files, file], total: shard.total + weight } : shard,
      );
    }, empty)
    .map((shard) => shard.files);
}

/** The `testMatch` patterns of one shard, given as "current/all" (1/4 is the first of four). */
export function shardFiles(shard: string): string[] {
  const [, current, all] = (/^(\d+)\/(\d+)$/.exec(shard) ?? []).map(Number);
  if (!current || !all || current > all) {
    throw new Error(`E2E_SHARD must look like 1/4, got "${shard}"`);
  }
  const specs = readdirSync(E2E_DIR).filter((file) => file.endsWith('.spec.ts'));
  return planShards(specs, weights, all)[current - 1]!.map((file) => `**/${file}`);
}
