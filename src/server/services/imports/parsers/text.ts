import { UnreadableFileError } from './types';

/** Text decoding shared by the parsers. */

const QUOTE = '"';
const LINE_BREAK = '\n';

/**
 * Splits CSV text into records of fields on `separator`, honouring double quotes (`""` is a
 * literal quote). A quoted field may span several lines; any other LF ends the record.
 * Throws `UnreadableFileError` when a quoted field is not closed.
 */
export function splitRecords(text: string, separator: string): string[][] {
  const records: string[][] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === QUOTE && text[i + 1] === QUOTE) {
        field += QUOTE;
        i++;
      } else if (char === QUOTE) {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === QUOTE) {
      quoted = true;
    } else if (char === separator || char === LINE_BREAK) {
      fields.push(field);
      field = '';
      if (char === LINE_BREAK) {
        records.push(fields);
        fields = [];
      }
    } else {
      field += char;
    }
  }
  if (quoted) throw new UnreadableFileError('a quoted field is not closed');
  return [...records, [...fields, field]];
}

/** Splits one CSV line (without its line break) as `splitRecords` does. */
export function splitLine(line: string, separator: string): string[] {
  return splitRecords(line, separator)[0]!;
}

/** UTF-8 text (a BOM is dropped). Throws `UnreadableFileError` on invalid bytes. */
export function decodeUtf8(content: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    throw new UnreadableFileError('it is not UTF-8 text');
  }
}

/** XML's five predefined entities. */
export const XML_ENTITIES: Readonly<Record<string, string>> = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
};

export interface EntityOptions {
  /** Named entities by name (without `&` and `;`). */
  named?: Readonly<Record<string, string>>;
  /**
   * Strict (XML): an unknown entity or a bare `&` is an error. Lenient (OFX SGML): they are
   * left as they are.
   */
  isStrict?: boolean;
}

const MAX_CODE_POINT = 0x10ffff;

function characterReference(ref: string, match: string): string {
  const code = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
  if (!Number.isFinite(code) || code > MAX_CODE_POINT) {
    throw new UnreadableFileError(`it has an invalid character reference "${match}"`);
  }
  return String.fromCodePoint(code);
}

/** Decodes named entities and numeric character references (`&#233;`, `&#xE9;`). */
export function decodeEntities(
  text: string,
  { named = XML_ENTITIES, isStrict = true }: EntityOptions = {},
): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);|&/g, (match, ref: string | undefined) => {
    if (!ref) {
      if (isStrict) throw new UnreadableFileError('it has a stray "&"');
      return match;
    }
    if (ref.startsWith('#')) return characterReference(ref, match);
    const value = named[ref];
    if (value !== undefined) return value;
    if (isStrict) throw new UnreadableFileError(`it has an unknown entity "${match}"`);
    return match;
  });
}
