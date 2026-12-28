import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OUT_MIXES } from '@/app/analytics/card/flow-tones';
import { CHART_PALETTE } from '@/components/chart-palette';
import {
  BELOW_HUE,
  DEVIATION_LEVELS,
  HEAT_HUE,
  HEAT_LEVELS,
  LOSS_HUE,
  LOSS_LEVELS,
  UNCLASSIFIED_HUE,
  UNCLASSIFIED_LEVELS,
} from '@/lib/reporting/heatmap';
import {
  AA_NON_TEXT,
  AA_TEXT,
  contrastRatio,
  isInSrgbGamut,
  mixSrgb,
  relativeLuminance,
} from './contrast';
import { type Deficiency, deltaE, simulate } from './vision';

/*
 * The colour data itself (spec #239, ADR-0017): every token text pair passes AA. The values are
 * read from the app's stylesheet, the tokens' one home, so a change there is what is checked.
 */

const css = readFileSync(path.join(import.meta.dirname, '../../app/globals.css'), 'utf8');

/**
 * A token's colour: its `oklch()` or hex value, or the token it names (`var(--color-paper)`),
 * resolved.
 */
function token(name: string): string {
  const match = new RegExp(`--color-${name}:\\s*([^;]+);`).exec(css);
  if (!match?.[1]) throw new Error(`No --color-${name} in globals.css`);
  const value = match[1].trim();
  if (/^#[0-9a-fA-F]{3,6}$/.test(value) || OKLCH_VALUE.test(value)) return value;
  const reference = /^var\(--color-([\w-]+)\)$/.exec(value);
  if (reference?.[1]) return token(reference[1]);
  const mix = MIX.exec(value);
  if (mix) return mixed(mix);
  throw new Error(`--color-${name} is neither a colour, a token nor a flat mix: ${value}`);
}

const OKLCH_VALUE = /^oklch\([^)]*\)$/;

/** Every `--color-*` token the stylesheet declares, by name. */
const TOKEN_NAMES = [...css.matchAll(/--color-([\w-]+):/g)].map(([, name]) => name!);

/** `color-mix(in srgb, var(--color-a) N%, var(--color-b))`: a flat mix of two tokens. */
const MIX = /^color-mix\(in srgb, var\(--color-([\w-]+)\) (\d+)%, var\(--color-([\w-]+)\)\)$/;

function mixed([, a, share, b]: RegExpExecArray): string {
  return mixSrgb(token(a!), token(b!), Number(share) / 100);
}

/** The relative luminance under which a colour reads as deep: the page. */
const DEEP = 0.02;
/** The relative luminance over which a colour reads as light: the text. */
const LIGHT = 0.7;

function expectPair(text: string, background: string, minimum = AA_TEXT) {
  const ratio = contrastRatio(token(text), token(background));
  expect(ratio, `${text} on ${background}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
}

describe('the tokens are written to render as themselves', () => {
  // Out of gamut, a browser maps the colour to one sRGB can show, which is not the one checked
  // here: every OKLCH value must already be inside it.
  for (const name of TOKEN_NAMES) {
    it(`${name} is inside sRGB`, () => expect(isInSrgbGamut(token(name))).toBe(true));
  }
});

describe('the tokens are dark', () => {
  it('has a deep page and light text', () => {
    expect(relativeLuminance(token('paper'))).toBeLessThan(DEEP);
    expect(relativeLuminance(token('ink'))).toBeGreaterThan(LIGHT);
  });
});

describe('text passes AA on the backgrounds it sits on', () => {
  const backgrounds = ['paper', 'surface', 'sunken'];

  for (const text of ['ink', 'ink-soft', 'muted']) {
    for (const background of backgrounds) {
      it(`${text} on ${background}`, () => expectPair(text, background));
    }
  }

  for (const text of ['accent-ink', 'positive', 'negative', 'warning', 'info']) {
    it(`${text} on surface`, () => expectPair(text, 'surface'));
  }

  it('ink and accent-ink on accent-tint (selected navigation, highlighted rows)', () => {
    expectPair('ink', 'accent-tint');
    expectPair('accent-ink', 'accent-tint');
  });

  it('negative and warning on accent-tint (a highlighted row: Profit and loss Net cash flow)', () => {
    expectPair('negative', 'accent-tint');
    expectPair('warning', 'accent-tint');
  });

  it('positive and muted on accent-tint (Net cash flow change line, Profit and loss)', () => {
    expectPair('positive', 'accent-tint');
    expectPair('muted', 'accent-tint');
  });

  for (const tone of ['positive', 'negative', 'warning', 'info']) {
    it(`${tone} on its tint (badges, notices)`, () => expectPair(tone, `${tone}-tint`));
  }

  it("the app bar's quiet controls on the page", () => expectPair('ink-soft', 'paper'));
});

describe('buttons', () => {
  it('the primary button: page-coloured text on its near-white fill, and on its hover', () => {
    expect(relativeLuminance(token('ink'))).toBeGreaterThan(LIGHT);
    expectPair('paper', 'ink');
    expectPair('paper', 'ink-hover');
  });

  it('the accent button: page-coloured text on its accent fill', () => {
    expectPair('paper', 'accent-ink');
  });

  it('text on an ink fill (selected list items)', () => {
    expectPair('on-ink', 'ink');
  });
});

describe('the heatmap', () => {
  HEAT_LEVELS.forEach((level, i) => {
    it(`level ${i + 1}'s number passes AA on its shade (${level.mix}% of ${HEAT_HUE})`, () => {
      const shade = mixSrgb(token(HEAT_HUE), token('surface'), level.mix / 100);
      const ratio = contrastRatio(token(level.text), shade);
      expect(ratio, `${level.text} on ${shade}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        AA_TEXT,
      );
    });
  });

  it('the shades step up from the card: the largest is the brightest', () => {
    const luminances = HEAT_LEVELS.map((level) =>
      relativeLuminance(mixSrgb(token(HEAT_HUE), token('surface'), level.mix / 100)),
    );
    expect(luminances).toEqual([...luminances].sort((a, b) => a - b));
    expect(luminances[0]).toBeGreaterThan(relativeLuminance(token('surface')));
  });
});

describe("the heatmap's shades against a Category's average", () => {
  const shadeOf = (level: (typeof DEVIATION_LEVELS)[number]) =>
    mixSrgb(token(level.hue), token('surface'), level.mix / 100);

  DEVIATION_LEVELS.forEach((level) => {
    it(`the number passes AA on "${level.meaning}" (${level.mix}% of ${level.hue})`, () => {
      const ratio = contrastRatio(token(level.text), shadeOf(level));
      expect(ratio, `${level.text} on ${level.hue}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        AA_TEXT,
      );
    });
  });

  it('brightens each side the further a cell strays from the usual', () => {
    const luminances = DEVIATION_LEVELS.map((level) => relativeLuminance(shadeOf(level)));
    const usual = (DEVIATION_LEVELS.length - 1) / 2;
    const below = luminances.slice(0, usual + 1).reverse();
    const above = luminances.slice(usual);
    for (const side of [below, above]) expect(side).toEqual([...side].sort((a, b) => a - b));
  });

  it('keeps the clay clearly apart from the accent, the states and the ramp', () => {
    const others = ['accent', 'accent-ink', 'positive', 'negative', 'warning', 'info'];
    for (const other of [...others, 'ramp-1', 'ramp-2', 'ramp-3', 'ramp-4', 'ramp-5']) {
      const distance = deltaE(token(BELOW_HUE), token(other));
      expect(distance, `${other}: ΔE ${distance.toFixed(1)}`).toBeGreaterThanOrEqual(
        DISTINCT_ROLES,
      );
    }
  });

  for (const deficiency of ['protan', 'deutan', 'tritan'] satisfies Deficiency[]) {
    it(`keeps below and above apart under simulated ${deficiency} vision`, () => {
      const distance = deltaE(
        simulate(token(BELOW_HUE), deficiency),
        simulate(token(HEAT_HUE), deficiency),
      );
      expect(distance, `ΔE ${distance.toFixed(1)}`).toBeGreaterThanOrEqual(DIVERGING_CVD);
    });
  }
});

describe("the heatmap's Unclassified rows", () => {
  const shadeOf = (mix: number) => mixSrgb(token(UNCLASSIFIED_HUE), token('surface'), mix / 100);

  UNCLASSIFIED_LEVELS.forEach((level, i) => {
    it(`level ${i + 1}'s number passes AA on its shade (${level.mix}% of ${UNCLASSIFIED_HUE})`, () => {
      const ratio = contrastRatio(token(level.text), shadeOf(level.mix));
      expect(ratio, `${level.text} on ${level.mix}%: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        AA_TEXT,
      );
    });
  });

  it('the shades step up from the card: the largest is the brightest', () => {
    const luminances = UNCLASSIFIED_LEVELS.map((level) => relativeLuminance(shadeOf(level.mix)));
    expect(luminances).toEqual([...luminances].sort((a, b) => a - b));
    expect(luminances[0]).toBeGreaterThan(relativeLuminance(token('surface')));
  });
});

describe("the heatmap's losses", () => {
  const shadeOf = (mix: number) => mixSrgb(token(LOSS_HUE), token('surface'), mix / 100);

  LOSS_LEVELS.forEach((level, i) => {
    it(`level ${i + 1}'s number passes AA on its shade (${level.mix}% of ${LOSS_HUE})`, () => {
      const ratio = contrastRatio(token(level.text), shadeOf(level.mix));
      expect(ratio, `${level.text} on ${level.mix}%: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
        AA_TEXT,
      );
    });
  });

  it('the shades step up from the card: the largest is the brightest', () => {
    const luminances = LOSS_LEVELS.map((level) => relativeLuminance(shadeOf(level.mix)));
    expect(luminances).toEqual([...luminances].sort((a, b) => a - b));
    expect(luminances[0]).toBeGreaterThan(relativeLuminance(token('surface')));
  });
});

describe("the ring's Unclassified part (warning-tint, edged in warning)", () => {
  it('its warning edge shows on the card and on its own fill', () => {
    expectPair('warning', 'surface', AA_NON_TEXT);
    expectPair('warning', 'warning-tint', AA_NON_TEXT);
  });

  it('as a counter part, its dashed negative outline shows on its warning fill', () =>
    expectPair('negative', 'warning-tint', AA_NON_TEXT));
});

describe("the insight's bars on its surface tile", () => {
  it('the latest month, lit', () => expectPair('ramp-2', 'surface', AA_NON_TEXT));
  it('the months before it', () => expectPair('ramp-4', 'surface', AA_NON_TEXT));
});

describe('the focus outline', () => {
  for (const background of ['paper', 'surface', 'sunken', 'accent-tint']) {
    it(`accent-ink is visible on ${background}`, () =>
      expectPair('accent-ink', background, AA_NON_TEXT));
  }
});

/** A chart colour that reads a token (`var(--color-muted)`), as the token's value. */
function resolveVar(color: string): string {
  const reference = /^var\(--color-([\w-]+)\)$/.exec(color);
  if (!reference?.[1]) throw new Error(`${color} does not read a token`);
  return token(reference[1]);
}

/**
 * CIEDE2000 distance under which two colours with different jobs (the accent, a ramp step, a
 * series) could pass for each other.
 */
const DISTINCT_ROLES = 15;

/** The bar for a diverging scale's two hues after a Machado 2009 simulation: above or below. */
const DIVERGING_CVD = 15;

describe('the ramp is clearly not the accent', () => {
  for (const step of ['ramp-1', 'ramp-2', 'ramp-3', 'ramp-4', 'ramp-5']) {
    for (const accent of ['accent', 'accent-ink']) {
      it(`${step} stands apart from ${accent}`, () => {
        const distance = deltaE(token(step), token(accent));
        expect(distance, `ΔE ${distance.toFixed(1)}`).toBeGreaterThanOrEqual(DISTINCT_ROLES);
      });
    }
  }
});

describe('the categorical chart palette', () => {
  const { series } = CHART_PALETTE;
  /** The bar for neighbouring series: CIEDE2000 ΔE after a Machado 2009 simulation. */
  const CVD_DELTA_E = 8;
  // Neighbours are consecutive slots, and the last against the first: a Transaction's Split
  // lines repeat the order after the eighth.
  const neighbours = series.map((hue, slot) => [hue, series[(slot + 1) % series.length]!] as const);

  it('writes every hue inside sRGB, so it renders as checked', () => {
    for (const hue of series) expect(isInSrgbGamut(hue), hue).toBe(true);
  });

  it('has eight hues, each different', () => {
    expect(new Set(series.map((hue) => hue.toLowerCase())).size).toBe(8);
  });

  for (const deficiency of ['protan', 'deutan', 'tritan'] satisfies Deficiency[]) {
    it(`keeps neighbouring series apart under simulated ${deficiency} vision`, () => {
      for (const [first, second] of neighbours) {
        const distance = deltaE(simulate(first, deficiency), simulate(second, deficiency));
        expect(
          distance,
          `${first} beside ${second}: ΔE ${distance.toFixed(1)}`,
        ).toBeGreaterThanOrEqual(CVD_DELTA_E);
      }
    });
  }

  it('shows every series hue against the surface (non-text contrast)', () => {
    for (const hue of series) {
      const ratio = contrastRatio(hue, token('surface'));
      expect(ratio, `${hue} on surface: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(AA_NON_TEXT);
    }
  });

  it('keeps every hue clearly apart from the accent, so no series reads as selected', () => {
    for (const hue of series) {
      for (const accent of ['accent', 'accent-ink']) {
        const distance = deltaE(hue, token(accent));
        expect(
          distance,
          `${hue} beside ${accent}: ΔE ${distance.toFixed(1)}`,
        ).toBeGreaterThanOrEqual(DISTINCT_ROLES);
      }
    }
  });

  it("keeps every hue clearly apart from the ramp's steps, so the two orders never blur", () => {
    for (const hue of series) {
      for (const step of ['ramp-1', 'ramp-2', 'ramp-3', 'ramp-4', 'ramp-5']) {
        const distance = deltaE(hue, token(step));
        expect(distance, `${hue} beside ${step}: ΔE ${distance.toFixed(1)}`).toBeGreaterThanOrEqual(
          DISTINCT_ROLES,
        );
      }
    }
  });

  it('is neither the ramp nor the accent, so a series never reads as a state', () => {
    const reserved = ['ramp-1', 'ramp-2', 'ramp-3', 'ramp-4', 'ramp-5', 'accent', 'accent-ink'].map(
      (name) => token(name).toLowerCase(),
    );
    for (const hue of series) expect(reserved).not.toContain(hue.toLowerCase());
  });

  it('writes chart text and gridlines so they show on the surface', () => {
    const surface = resolveVar(CHART_PALETTE.surface);
    expect(contrastRatio(resolveVar(CHART_PALETTE.text), surface)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(resolveVar(CHART_PALETTE.grid), surface)).toBeGreaterThan(1);
  });
});

describe("money out's tones", () => {
  /** Far enough apart to match a slice to its swatch. */
  const MIN_TONE_DELTA = 5;
  const tones = OUT_MIXES.map((mix) => mixSrgb(token(LOSS_HUE), token('surface'), mix / 100));

  it('keeps neighbouring tones, and "Other" after them, apart', () => {
    const marks = [...tones, token('rule-strong')];
    marks.slice(1).forEach((mark, i) => {
      expect(deltaE(marks[i]!, mark)).toBeGreaterThanOrEqual(MIN_TONE_DELTA);
    });
  });

  it('stands off the card at least as well as the deepest ramp step', () => {
    const deepestRamp = contrastRatio(token('ramp-5'), token('surface'));
    expect(contrastRatio(tones.at(-1)!, token('surface'))).toBeGreaterThanOrEqual(deepestRamp);
  });
});
