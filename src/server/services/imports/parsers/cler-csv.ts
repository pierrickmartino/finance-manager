import { decodeWindows1252 } from './cp1252';
import { splitRecords } from './text';
import {
  UnreadableFileError,
  type ImportParser,
  type ParseContext,
  type ParsedEntry,
  type ParsedStatement,
} from './types';
import { isIsoDate, readDecimalMinor, textOrNull } from './values';

/**
 * Cler account CSV: Windows-1252, LF line endings, `;` separators, one header row, then one row
 * per movement, newest first. `Libellé` may be quoted over several lines, so the text is split
 * into fields and rows at once. See test/fixtures/import/README.md.
 *
 * The file has no IBAN, bank reference or value date. Its period ends on the export date its file
 * name carries, and its opening and closing balances come from the rows' running balance.
 */

const SEPARATOR = ';';
/** An export's file name starts with when it was made: `YYYYMMDD_HHMM_…`. */
const EXPORT_FILE_NAME = /^(\d{4})(\d{2})(\d{2})_\d{4}_/;
const DESCRIPTION_SEPARATOR = ' · ';
/** Cler breaks text at this width, even inside a word. */
const LINE_WIDTH = 65;
/** The order types whose text starts with the counterparty's name. */
const COUNTERPARTY_ORDER_TYPES: ReadonlySet<string> = new Set([
  'Crédit',
  'Paiement en Suisse via conseiller',
]);

const COLUMNS = {
  bookingDate: 'Date de comptabilisation',
  orderType: "Type d'ordre",
  text: 'Libellé',
  debit: 'Montant débité',
  credit: 'Montant crédité',
  balance: 'Solde',
} as const satisfies Record<string, string>;

type Column = keyof typeof COLUMNS;
type Row = Record<Column, string>;

/** The columns whose header carries the Currency: `Solde (CHF)`. */
const AMOUNT_COLUMNS: readonly Column[] = ['debit', 'credit', 'balance'];
const AMOUNT_HEADER = /^(.+) \(([A-Z]{3})\)$/;

interface Header {
  currency: string;
  indexes: Record<Column, number>;
}

function readHeader(fields: string[]): Header {
  const names = fields.map((name) => name.trim());
  const amounts = names.map((name) => AMOUNT_HEADER.exec(name));
  const located = Object.entries(COLUMNS).map(([key, name]) => {
    const isAmount = AMOUNT_COLUMNS.includes(key as Column);
    const index = isAmount
      ? amounts.findIndex((amount) => amount?.[1] === name)
      : names.indexOf(name);
    if (index < 0) throw new UnreadableFileError(`the column "${name}" is missing`);
    return [key, index] as const;
  });
  const indexes = Object.fromEntries(located) as Record<Column, number>;
  const currencies = new Set(AMOUNT_COLUMNS.map((column) => amounts[indexes[column]]![2]!));
  if (currencies.size > 1) {
    throw new UnreadableFileError(
      `its columns are in several currencies (${[...currencies].join(', ')})`,
    );
  }
  return { currency: [...currencies][0]!, indexes };
}

const SWISS_DATE = /^(\d{2})\.(\d{2})\.(\d{4})$/;

/** `DD.MM.YYYY` as an ISO date. */
function readSwissDate(text: string, what: string): string {
  const isoDate = text.trim().replace(SWISS_DATE, '$3-$2-$1');
  if (!SWISS_DATE.test(text.trim()) || !isIsoDate(isoDate)) {
    throw new UnreadableFileError(`${what} "${text}" is not a date`);
  }
  return isoDate;
}

/** Cler writes the direction as a column, never as a sign: a signed amount is refused. */
function readUnsignedMinor(text: string, currency: string, what: string): number {
  if (/^[+-]/.test(text)) throw new UnreadableFileError(`${what} "${text}" has a sign`);
  return readDecimalMinor(text, currency, what);
}

/** The row's movement, signed: a debit is money out. */
function readMovementMinor(row: Row, currency: string, rowLabel: string): number {
  const debit = row.debit.trim();
  const credit = row.credit.trim();
  if ((debit === '') === (credit === '')) {
    throw new UnreadableFileError(
      `${rowLabel} exactly one of ${COLUMNS.debit} and ${COLUMNS.credit} must be filled`,
    );
  }
  // Subtracted, so that a zero amount is plain 0 rather than `-0`.
  return debit === ''
    ? readUnsignedMinor(credit, currency, `${rowLabel} ${COLUMNS.credit}`)
    : 0 - readUnsignedMinor(debit, currency, `${rowLabel} ${COLUMNS.debit}`);
}

/**
 * The text on one line: a line cut at the full width continues in the next exactly as it stands,
 * and any other line break, with the blanks around it, is one space.
 */
function joinLines(text: string): string {
  const lines = text.split('\n');
  return lines.reduce((joined, line, index) =>
    lines[index - 1]!.length === LINE_WIDTH
      ? `${joined}${line}`
      : `${joined.trimEnd()} ${line.trimStart()}`,
  );
}

/**
 * The order type, then the text (`Crédit · Employeur Exemple SA …`). It feeds the Fingerprint
 * (ADR-0003): building it differently would stop the app recognising rows already imported.
 */
function rawDescription(orderType: string, text: string, rowLabel: string): string {
  const description = [orderType, joinLines(text).trim()]
    .filter(Boolean)
    .join(DESCRIPTION_SEPARATOR);
  if (!description) throw new UnreadableFileError(`${rowLabel} it has no order type and no text`);
  return description;
}

/** An entry with the balance after it, which every Cler row has. */
type BalancedEntry = ParsedEntry & { runningBalanceMinor: number };

function readRow(row: Row, currency: string, rowLabel: string): BalancedEntry {
  const orderType = row.orderType.trim();
  return {
    bookingDate: readSwissDate(row.bookingDate, `${rowLabel} ${COLUMNS.bookingDate}`),
    valueDate: null,
    amountMinor: readMovementMinor(row, currency, rowLabel),
    currency,
    bankReference: null,
    rawDescription: rawDescription(orderType, row.text, rowLabel),
    counterpartyName: COUNTERPARTY_ORDER_TYPES.has(orderType)
      ? textOrNull(row.text.split('\n')[0])
      : null,
    counterpartyIban: null,
    paymentReference: null,
    bundledDetails: null,
    runningBalanceMinor: readDecimalMinor(row.balance, currency, `${rowLabel} ${COLUMNS.balance}`),
  };
}

/** The day the file was exported, as its name gives it; null when the file was renamed. */
function exportDate(fileName: string): string | null {
  const match = EXPORT_FILE_NAME.exec(fileName.trim());
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  return isIsoDate(date) ? date : null;
}

/** From the oldest row to the export date, or to the newest row when that is later or unknown. */
function statementPeriod(
  fileName: string,
  entries: readonly ParsedEntry[],
): Pick<ParsedStatement, 'from' | 'to'> {
  const dates = entries.map((entry) => entry.bookingDate).toSorted();
  const newest = dates.at(-1)!;
  const exported = exportDate(fileName);
  return { from: dates[0]!, to: exported !== null && exported > newest ? exported : newest };
}

function parseClerCsv(content: Uint8Array, { fileName }: ParseContext): ParsedStatement {
  // CRLF line endings, as a re-saved file has, are read as LF.
  const text = decodeWindows1252(content).replaceAll('\r\n', '\n');
  const [headerFields, ...body] = splitRecords(text, SEPARATOR).filter(
    (fields) => fields.length > 1 || fields[0]!.trim() !== '',
  );
  if (!headerFields) throw new UnreadableFileError('it is empty');
  const { currency, indexes } = readHeader(headerFields);
  const newestFirst = body.map((fields, position) => {
    const rowLabel = `Row ${position + 1}:`;
    if (fields.length !== headerFields.length) {
      throw new UnreadableFileError(
        `${rowLabel} it has ${fields.length} fields instead of ${headerFields.length}`,
      );
    }
    const columns = Object.entries(indexes).map(([key, index]) => [key, fields[index]!]);
    return readRow(Object.fromEntries(columns) as Row, currency, rowLabel);
  });
  const [newest, oldest] = [newestFirst[0], newestFirst.at(-1)];
  if (!newest || !oldest) throw new UnreadableFileError('it has no rows');
  return {
    iban: null,
    currency,
    ...statementPeriod(fileName, newestFirst),
    openingBalanceMinor: oldest.runningBalanceMinor - oldest.amountMinor,
    closingBalanceMinor: newest.runningBalanceMinor,
    entries: newestFirst.toReversed(),
  };
}

export const clerCsvParser: ImportParser = { format: 'cler_csv', parse: parseClerCsv };
