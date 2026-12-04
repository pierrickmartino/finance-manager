/**
 * Reading the icons a homepage declares in its `<link>` tags. A small, forgiving scan rather
 * than a full HTML parser: only `<link>` tags matter, and a page that doesn't parse simply
 * declares nothing.
 */

/** An icon a page declares: where it is, as written, and its size if declared. */
export interface DeclaredIcon {
  rel: 'apple-touch-icon' | 'icon';
  href: string;
  /** The largest edge of the largest size its `sizes` declares, in px; null when none is. */
  size: number | null;
}

const SIZE = /^(\d+)x(\d+)$/;

/** The largest size in a `sizes` attribute (`16x16 32x32`); `any` and junk count as none. */
function largestSize(sizes: string | undefined): number | null {
  let largest: number | null = null;
  for (const token of (sizes ?? '').toLowerCase().split(/\s+/)) {
    const match = SIZE.exec(token);
    if (!match) continue;
    const size = Math.max(Number(match[1]), Number(match[2]));
    if (size > 0 && (largest === null || size > largest)) largest = size;
  }
  return largest;
}

/** The `rel` values of a touch icon; the precomposed one is an older name for the same. */
const TOUCH_ICON_RELS: ReadonlySet<string> = new Set([
  'apple-touch-icon',
  'apple-touch-icon-precomposed',
]);

const LINK_TAG = /<link\b([^>]*)>/gi;
const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function attributesOf(tag: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of tag.matchAll(ATTRIBUTE)) {
    const name = match[1]!.toLowerCase();
    if (!attributes.has(name)) attributes.set(name, match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attributes;
}

/** An HTML comment; one never closed runs to the end of the page, as a browser reads it. */
const COMMENT = /<!--[\s\S]*?(?:-->|$)/g;

/** The page without its comments, so commented-out tags declare nothing. */
function withoutComments(html: string): string {
  return html.replace(COMMENT, '');
}

const BASE_TAG = /<base\b([^>]*)>/i;

/** The address the page's relative links are resolved against, as written; null with none. */
export function declaredBase(html: string): string | null {
  const match = BASE_TAG.exec(withoutComments(html));
  return match ? attributesOf(match[1]!).get('href')?.trim() || null : null;
}

/** The icons `html` declares, in the order they appear. */
export function declaredIcons(html: string): DeclaredIcon[] {
  const icons: DeclaredIcon[] = [];
  for (const match of withoutComments(html).matchAll(LINK_TAG)) {
    const attributes = attributesOf(match[1]!);
    const href = attributes.get('href')?.trim();
    if (!href) continue;
    const rels = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    const rel = rels.some((value) => TOUCH_ICON_RELS.has(value))
      ? 'apple-touch-icon'
      : rels.includes('icon')
        ? 'icon'
        : null;
    if (rel) icons.push({ rel, href, size: largestSize(attributes.get('sizes')) });
  }
  return icons;
}
