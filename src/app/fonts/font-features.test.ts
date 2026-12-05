import { readFileSync } from 'node:fs';
import path from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/**
 * The figures' typography (ADR-0029): Archivo is self-hosted because the copies Google Fonts
 * serves drop the `zero` feature (and every `ss`/`cv`), so a slashed zero cannot come from
 * next/font/google. These checks fail if the file is swapped for a stripped copy, or if the
 * stylesheet stops asking for the slashed zero on tabular figures.
 */

const FONT_PATH = path.join(import.meta.dirname, 'Archivo.woff2');
const CSS_PATH = path.join(import.meta.dirname, '../globals.css');

/** WOFF2's known-table flags (the spec's table 2), for entries that do not spell their tag. */
const KNOWN_TAGS = [
  'cmap',
  'head',
  'hhea',
  'hmtx',
  'maxp',
  'name',
  'OS/2',
  'post',
  'cvt ',
  'fpgm',
  'glyf',
  'loca',
  'prep',
  'CFF ',
  'VORG',
  'EBDT',
  'EBLC',
  'gasp',
  'hdmx',
  'kern',
  'LTSH',
  'PCLT',
  'VDMX',
  'vhea',
  'vmtx',
  'BASE',
  'GDEF',
  'GPOS',
  'GSUB',
  'EBSC',
  'JSTF',
  'MATH',
  'CBDT',
  'CBLC',
  'COLR',
  'CPAL',
  'SVG ',
  'sbix',
  'acnt',
  'avar',
  'bdat',
  'bloc',
  'bsln',
  'cvar',
  'fdsc',
  'feat',
  'fmtx',
  'fvar',
  'gvar',
  'hsty',
  'just',
  'lcar',
  'mort',
  'morx',
  'opbd',
  'prop',
  'trak',
  'Zapf',
  'Silf',
  'Glat',
  'Gloc',
  'Feat',
  'Sill',
] as const;

interface TableEntry {
  tag: string;
  length: number;
}

/** Reads a WOFF2 UIntBase128 at `offset`: its value and the offset after it. */
function readBase128(bytes: Buffer, offset: number): [number, number] {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = bytes.readUInt8(offset + i);
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return [value, offset + i + 1];
  }
  throw new Error('Malformed UIntBase128');
}

/** The table directory and the decompressed table data of a WOFF2 file, in directory order. */
function readWoff2(bytes: Buffer): { entries: TableEntry[]; data: Buffer } {
  if (bytes.toString('latin1', 0, 4) !== 'wOF2') throw new Error('Not a WOFF2 file');
  const tableCount = bytes.readUInt16BE(12);
  const compressedSize = bytes.readUInt32BE(20);
  const entries: TableEntry[] = [];
  let offset = 48;
  for (let i = 0; i < tableCount; i++) {
    const flags = bytes.readUInt8(offset);
    offset += 1;
    const known = flags & 0x3f;
    const tag = known === 63 ? bytes.toString('latin1', offset, offset + 4) : KNOWN_TAGS[known];
    if (tag === undefined) throw new Error(`Unknown WOFF2 table flag ${known}`);
    if (known === 63) offset += 4;
    const [origLength, afterOrig] = readBase128(bytes, offset);
    offset = afterOrig;
    const version = flags >> 6;
    const isTransformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    let length = origLength;
    if (isTransformed) [length, offset] = readBase128(bytes, offset);
    entries.push({ tag, length });
  }
  return { entries, data: brotliDecompressSync(bytes.subarray(offset, offset + compressedSize)) };
}

/** The feature tags in a GSUB table's FeatureList. */
function gsubFeatureTags(gsub: Buffer): Set<string> {
  const featureList = gsub.readUInt16BE(6);
  const count = gsub.readUInt16BE(featureList);
  return new Set(
    Array.from({ length: count }, (_, i) =>
      gsub.toString('latin1', featureList + 2 + i * 6, featureList + 6 + i * 6),
    ),
  );
}

function tableOf(fontPath: string, wanted: string): Buffer {
  const { entries, data } = readWoff2(readFileSync(fontPath));
  let start = 0;
  for (const entry of entries) {
    if (entry.tag === wanted) return data.subarray(start, start + entry.length);
    // Tables follow one another in the decompressed stream, unpadded, in directory order.
    start += entry.length;
  }
  throw new Error(`No ${wanted} table in ${fontPath}`);
}

describe('Archivo, the app face', () => {
  it('keeps tabular figures and the slashed zero', () => {
    const features = gsubFeatureTags(tableOf(FONT_PATH, 'GSUB'));

    expect(features).toContain('tnum');
    expect(features).toContain('zero');
  });

  it('carries the width axis the display role narrows on', () => {
    const fvar = tableOf(FONT_PATH, 'fvar');
    const axisCount = fvar.readUInt16BE(8);
    const axisTags = Array.from({ length: axisCount }, (_, i) =>
      fvar.toString('latin1', 16 + i * 20, 20 + i * 20),
    );

    expect(axisTags).toEqual(expect.arrayContaining(['wght', 'wdth']));
  });
});

describe('Type roles in the stylesheet', () => {
  const css = readFileSync(CSS_PATH, 'utf8');

  it('slashes the zero wherever figures are tabular', () => {
    expect(css).toMatch(/\.tabular-nums\s*\{[^}]*--tw-slashed-zero:\s*slashed-zero/);
  });

  it('sets display in medium, below the utilities so an explicit weight still wins', () => {
    expect(css).toMatch(/@layer components\s*\{\s*\.font-display\s*\{[^}]*font-weight:\s*500/);
  });
});
