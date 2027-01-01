import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * The closed scales (ADR-0064): every space, text size, corner and shadow in the app is a step of
 * the design system, so none is typed for one place. What a drawing computes in pixels, and a
 * component's own size (`size-*`, `h-*`, `w-*`), are not spaces and are not read here.
 */

/** 4, 8, 12, 16, 24, 32 and 48px, zero, and `px`, a hairline between a drawing's marks. */
const SPACE_STEPS = ['0', 'px', '1', '2', '3', '4', '6', '8', '12'];
const TEXT_SIZES = ['xs', 'sm', 'lg', 'xl', '2xl', '3xl'];
const CORNERS = ['none', 'sm', 'md', 'lg', 'full'];
const SHADOWS = ['none', 'float', 'modal'];

const SPACE_CLASS =
  /(?<![\w-])-?(?:[pm][xytrblse]?|gap(?:-[xy])?|space-[xy])-(\[[^\]]+\]|px|\d+(?:\.\d+)?)(?![\w-])/g;
const TEXT_SIZE_CLASS = /(?<![\w-])text-(base|xs|sm|lg|\d?xl|\[[\d.]+[a-z]+\])(?![\w-])/g;
const CORNER_CLASS = /(?<![\w-])rounded(?:-(?:[trblse]|[tb][lr]))?-(\[[^\]]+\]|\w+)(?![\w-])/g;
/** A bracketed one is the heatmap's: paint that hides what scrolls under a sticky cell, not depth. */
const SHADOW_CLASS = /(?<![\w-])shadow-(\w+)(?![\w-])/g;
/** A type step carries its own leading and tracking. */
const LINE_CLASS = /(?<![\w-])((?:leading|tracking)-(?:\[[^\]]+\]|\w+))(?![\w-])/g;

const SOURCE_ROOT = path.resolve(import.meta.dirname, '..');

/** A source file's lines, its comments left blank so the line numbers hold. */
function codeLines(file: string): string[] {
  return readFileSync(path.join(SOURCE_ROOT, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    .replace(/(^|\s)\/\/.*$/gm, '')
    .split('\n');
}

const SOURCES = globSync('{app,components}/**/*.{ts,tsx}', { cwd: SOURCE_ROOT })
  .filter((file) => !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, lines: codeLines(file) }));

/** Where a class off its scale is written, as `file:line class`. */
function offScale(pattern: RegExp, steps: readonly string[]): string[] {
  return SOURCES.flatMap(({ file, lines }) =>
    lines.flatMap((line, index) =>
      [...line.matchAll(pattern)]
        .filter((match) => !steps.includes(match[1]!))
        .map((match) => `${file}:${index + 1} ${match[0]}`),
    ),
  );
}

describe('the design scales', () => {
  it('reads the app sources', () => {
    expect(SOURCES.length).toBeGreaterThan(100);
  });

  it('takes every space from the 4/8/12/16/24/32/48 scale', () => {
    expect(offScale(SPACE_CLASS, SPACE_STEPS)).toEqual([]);
  });

  it('takes every text size from the type scale', () => {
    expect(offScale(TEXT_SIZE_CLASS, TEXT_SIZES)).toEqual([]);
  });

  it('sets the base size on a step of the type scale, so text that names none is on it too', () => {
    const body = /\nbody \{([^}]*)\}/.exec(
      readFileSync(path.join(SOURCE_ROOT, 'app/globals.css'), 'utf8'),
    );
    expect(body?.[1]).toMatch(/@apply [^;]*\btext-sm\b/);
  });

  it('leaves leading and tracking to the type scale', () => {
    expect(offScale(LINE_CLASS, [])).toEqual([]);
  });

  it('takes every corner from the corner scale', () => {
    expect(offScale(CORNER_CLASS, CORNERS)).toEqual([]);
  });

  it('takes every shadow from the two elevations', () => {
    expect(offScale(SHADOW_CLASS, SHADOWS)).toEqual([]);
  });
});
