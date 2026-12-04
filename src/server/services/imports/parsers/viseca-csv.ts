import { fractionDigits } from '@/lib/format';
import { decodeUtf8 } from './text';
import {
  UnreadableFileError,
  type ImportParser,
  type ParseContext,
  type ParsedEntry,
  type ParsedStatement,
} from './types';
import { isIsoDate, readCurrency, readDecimalMinor, readIsoDate, textOrNull } from './values';

/**
 * Viseca credit card bill CSV: UTF-8 with a BOM, `,` separators, double quotes honoured, one
 * header row, then one row per card movement. See test/fixtures/import/README.md.
 *
 * Purchases are positive and refunds and payments negative: the sign is flipped so that a
 * purchase is money out of the card Account. The file has no IBAN and no balances; its period
 * comes from the file name.
 */

const SEPARATOR = ',';
const QUOTE = '"';
const BOOKED = 'BOOKED';
const DESCRIPTION_SEPARATOR = ' · ';
/** A bill's file name ends in its period: `…2025-10-24-to-2025-11-23.csv`. */
const BILL_FILE_NAME = /(\d{4}-\d{2}-\d{2})-to-(\d{4}-\d{2}-\d{2})\.csv$/i;

const COLUMNS = {
  reference: 'TransactionId',
  date: 'Date',
  valueDate: 'ValutaDate',
  amount: 'Amount',
  currency: 'Currency',
  originalAmount: 'OriginalAmount',
  originalCurrency: 'OriginalCurrency',
  merchantName: 'MerchantName',
  merchantPlace: 'MerchantPlace',
  merchantCountry: 'MerchantCountry',
  state: 'StateType',
  details: 'Details',
} as const satisfies Record<string, string>;

type Column = keyof typeof COLUMNS;
type Row = Record<Column, string>;

/** Splits one CSV line on `,`, honouring double quotes (`""` is a literal quote). */
function splitLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quoted) {
      if (char === QUOTE && line[i + 1] === QUOTE) {
        field += QUOTE;
        i++;
      } else if (char === QUOTE) {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === QUOTE) {
      quoted = true;
    } else if (char === SEPARATOR) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  if (quoted) throw new UnreadableFileError('a quoted field is not closed');
  fields.push(field);
  return fields;
}

function columnIndexes(header: string[]): Record<Column, number> {
  const names = header.map((name) => name.trim());
  const entries = Object.entries(COLUMNS).map(([key, name]) => {
    const index = names.indexOf(name);
    if (index < 0) throw new UnreadableFileError(`the column "${name}" is missing`);
    return [key, index] as const;
  });
  return Object.fromEntries(entries) as Record<Column, number>;
}

/**
 * Viseca writes amounts with 3 decimals (`4.300`). Digits beyond the Currency's own are
 * accepted only when they are zeros, so no fraction of a cent is ever dropped.
 */
function readAmountMinor(text: string, currency: string, what: string): number {
  const trimmed = text.trim();
  const [whole, fraction] = trimmed.split('.');
  if (fraction === undefined) return readDecimalMinor(trimmed, currency, what);
  const kept = fraction.replace(/0+$/, '');
  return readDecimalMinor(kept === '' ? whole! : `${whole}.${kept}`, currency, what);
}

/** The date part of a `YYYY-MM-DD hh:mm:ss` timestamp. */
function readTimestampDate(text: string, what: string): string {
  return readIsoDate(text.trim().split(' ')[0] ?? '', what);
}

/** `Flagstaff, USA`, or null when Viseca gives neither the place nor the country. */
function merchantLocation(row: Row): string | null {
  return textOrNull([row.merchantPlace, row.merchantCountry].filter(Boolean).join(', '));
}

/** `5.00 USD` for a purchase in another currency than the card's; null otherwise. */
function foreignAmount(row: Row, currency: string, where: string): string | null {
  if (!row.originalCurrency) return null;
  const original = readCurrency(row.originalCurrency, `${where} OriginalCurrency`);
  if (original === currency) return null;
  const minor = readAmountMinor(row.originalAmount, original, `${where} OriginalAmount`);
  const digits = fractionDigits(original);
  return `${(Math.abs(minor) / 10 ** digits).toFixed(digits)} ${original}`;
}

/**
 * `Details`, then the merchant's place and country, then a foreign purchase's original amount
 * (`RAILWAY · Flagstaff, USA · 5.00 USD`). Falls back to `MerchantName`, so it is never empty.
 */
function rawDescription(row: Row, currency: string, where: string): string {
  const parts = [
    textOrNull(row.details) ?? row.merchantName,
    merchantLocation(row),
    foreignAmount(row, currency, where),
  ];
  return parts.filter((part): part is string => !!part).join(DESCRIPTION_SEPARATOR);
}

function readRow(row: Row): ParsedEntry {
  const reference = row.reference;
  const where = reference ? `Row ${reference}:` : 'A row:';
  const currency = readCurrency(row.currency, `${where} Currency`);
  const amountMinor = -readAmountMinor(row.amount, currency, `${where} Amount`);
  return {
    bookingDate: readTimestampDate(row.date, `${where} Date`),
    valueDate: row.valueDate ? readTimestampDate(row.valueDate, `${where} ValutaDate`) : null,
    // `-0` would be a distinct value in comparisons; a zero amount is plain 0.
    amountMinor: amountMinor === 0 ? 0 : amountMinor,
    currency,
    bankReference: textOrNull(reference),
    rawDescription: rawDescription(row, currency, where),
    counterpartyName: textOrNull(row.merchantName),
    counterpartyIban: null,
    paymentReference: null,
    bundledDetails: null,
    runningBalanceMinor: null,
  };
}

function readRows(text: string): Row[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const [header, ...body] = lines;
  if (header === undefined) throw new UnreadableFileError('it is empty');
  const col = columnIndexes(splitLine(header));
  return body.map((line) => {
    const fields = splitLine(line);
    const entries = Object.entries(col).map(([key, index]) => [key, (fields[index] ?? '').trim()]);
    return Object.fromEntries(entries) as Row;
  });
}

/** The card's currency: every row's, booked or not. */
function statementCurrency(rows: Row[]): string {
  const currencies = new Set(rows.map((row) => readCurrency(row.currency, 'Currency')));
  if (currencies.size === 0) throw new UnreadableFileError('it has no rows');
  if (currencies.size > 1) {
    throw new UnreadableFileError(
      `its rows are in several currencies (${[...currencies].join(', ')})`,
    );
  }
  return [...currencies][0]!;
}

interface Period {
  from: string | null;
  to: string | null;
}

/**
 * The bill's period as its file name gives it (`Last_Bill-2025-10-24-to-2025-11-23.csv`, maybe
 * behind an upload prefix); null when the name doesn't end that way or its dates are impossible
 * or reversed.
 */
function periodFromFileName(fileName: string): Period | null {
  const match = BILL_FILE_NAME.exec(fileName.trim());
  if (!match) return null;
  const [from, to] = [match[1]!, match[2]!];
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return null;
  return { from, to };
}

/** The earlier of two ISO dates, ignoring a missing one. */
function earlier(a: string | null, b: string | null): string | null {
  if (a === null || b === null) return a ?? b;
  return a < b ? a : b;
}

/** The later of two ISO dates, ignoring a missing one. */
function later(a: string | null, b: string | null): string | null {
  if (a === null || b === null) return a ?? b;
  return a > b ? a : b;
}

/**
 * The file name's period widened to the earliest and latest row dates, so no row falls outside
 * its Import; the row dates alone when the name carries no period. `entries` are oldest first.
 */
function statementPeriod(fileName: string, entries: ParsedEntry[]): Period {
  const rows = { from: entries[0]?.bookingDate ?? null, to: entries.at(-1)?.bookingDate ?? null };
  const named = periodFromFileName(fileName);
  if (!named) return rows;
  return { from: earlier(named.from, rows.from), to: later(named.to, rows.to) };
}

function parseVisecaCsv(content: Uint8Array, { fileName }: ParseContext): ParsedStatement {
  const rows = readRows(decodeUtf8(content));
  const currency = statementCurrency(rows);
  const entries = rows
    .filter((row) => row.state === BOOKED)
    .map(readRow)
    // Oldest first; rows of the same day keep the file's order (the sort is stable).
    .toSorted((a, b) => a.bookingDate.localeCompare(b.bookingDate));
  return {
    iban: null,
    currency,
    ...statementPeriod(fileName, entries),
    openingBalanceMinor: null,
    closingBalanceMinor: null,
    entries,
  };
}

export const visecaCsvParser: ImportParser = { format: 'viseca_csv', parse: parseVisecaCsv };
