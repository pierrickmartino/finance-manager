/**
 * WCAG 2 contrast, by hand (no dependency): the colour data's AA checks (design-tokens.test.ts)
 * and the design-system browser spec measure with it. Colours are `#rgb`, `#rrggbb`, the
 * `rgb()` / `rgba()` strings a browser computes, or `oklch()`, the space the tokens are written in.
 */

export interface Rgba {
  r: number;
  g: number;
  b: number;
  /** 0–1. */
  a: number;
}

/** AA for body text. */
export const AA_TEXT = 4.5;
/** AA for large text and for non-text marks such as a focus outline (WCAG 1.4.11). */
export const AA_NON_TEXT = 3;

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const OKLCH =
  /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/i;
const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i;

export function parseColor(color: string): Rgba {
  const value = color.trim();
  const hex = HEX.exec(value)?.[1];
  if (hex) {
    const digits = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    return {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
      a: 1,
    };
  }
  const oklch = OKLCH.exec(value);
  if (oklch) {
    const [, lightness, isLightnessPercent, chroma, hue, alpha, isAlphaPercent] = oklch;
    const l = Number(lightness) / (isLightnessPercent ? 100 : 1);
    const [r, g, b] = oklchToSrgb(l, Number(chroma), Number(hue)).map((channel) =>
      Math.round(Math.min(1, Math.max(0, channel)) * 255),
    ) as [number, number, number];
    const a = alpha === undefined ? 1 : Number(alpha) / (isAlphaPercent ? 100 : 1);
    return { r, g, b, a };
  }
  const rgb = RGB.exec(value);
  if (rgb) {
    const alpha = rgb[4];
    return {
      r: Number(rgb[1]),
      g: Number(rgb[2]),
      b: Number(rgb[3]),
      a:
        alpha === undefined
          ? 1
          : alpha.endsWith('%')
            ? Number(alpha.slice(0, -1)) / 100
            : Number(alpha),
    };
  }
  throw new Error(`Not a colour this helper reads: ${color}`);
}

/** sRGB's transfer function: a linear-light channel (0–1) as its gamma-encoded value. */
function encode(linearChannel: number): number {
  const sign = Math.sign(linearChannel);
  const magnitude = Math.abs(linearChannel);
  return (
    sign * (magnitude <= 0.0031308 ? 12.92 * magnitude : 1.055 * magnitude ** (1 / 2.4) - 0.055)
  );
}

/**
 * OKLCH (lightness 0–1, chroma, hue in degrees) as gamma-encoded sRGB channels, 0–1 and not
 * clamped: a channel outside 0–1 means the colour is out of sRGB's gamut (`isInSrgbGamut`).
 * Björn Ottosson's OKLab matrices, as CSS Color 4 uses them.
 */
export function oklchToSrgb(l: number, c: number, h: number): [number, number, number] {
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);
  const lms = [
    (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    (l - 0.0894841775 * a - 1.291485548 * b) ** 3,
  ] as const;
  const [x, y, z] = lms;
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ].map(encode) as [number, number, number];
}

/** How far outside 0–1 a channel may round and still count as in gamut. */
const GAMUT_EPSILON = 0.001;

/** Whether an `oklch()` colour renders as itself in sRGB, with no gamut mapping. */
export function isInSrgbGamut(color: string): boolean {
  const oklch = OKLCH.exec(color.trim());
  if (!oklch) return true;
  const l = Number(oklch[1]) / (oklch[2] ? 100 : 1);
  return oklchToSrgb(l, Number(oklch[3]), Number(oklch[4])).every(
    (channel) => channel >= -GAMUT_EPSILON && channel <= 1 + GAMUT_EPSILON,
  );
}

function toHex({ r, g, b }: Rgba): string {
  return `#${[r, g, b]
    .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
    .join('')}`;
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of an opaque colour (alpha is ignored: composite first). */
export function relativeLuminance(color: string): number {
  const { r, g, b } = parseColor(color);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio of two opaque colours, 1–21, in either order. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `color-mix(in srgb, a share, b)`: `share` (0–1) of `a` over the rest in `b`, as `#rrggbb`. */
export function mixSrgb(a: string, b: string, share: number): string {
  const x = parseColor(a);
  const y = parseColor(b);
  const blend = (p: number, q: number) => p * share + q * (1 - share);
  return toHex({ r: blend(x.r, y.r), g: blend(x.g, y.g), b: blend(x.b, y.b), a: 1 });
}

/** A possibly translucent colour laid over an opaque backdrop, as the opaque colour seen. */
export function composite(color: string, backdrop: string): string {
  return mixSrgb(color, backdrop, parseColor(color).a);
}
