/**
 * A readable name for a Transaction no Payee names yet, from the bank's own text. Banks write
 * that text for their statements, not for people: card numbers and dates in front, a postal
 * address or a mandate reference after, often in capitals and cut at 32 characters. The list
 * and the Transaction detail name such a Transaction by its cleaned text, while search, Rules
 * and the export keep reading the bank's text as it is.
 */

/** The longest NAME an OFX file holds; a counterparty name this long was likely cut short. */
const OFX_NAME_LENGTH = 32;

/**
 * The bank text a readable name is made from: the counterparty name, unless it is a prefix of
 * the description that the bank cut short (mid-word, or at the OFX length), when the full
 * description says more; the description when there is no counterparty name.
 */
export function bankNameSource(counterpartyName: string | null, rawDescription: string): string {
  if (!counterpartyName) return rawDescription;
  const isPrefix =
    rawDescription.length > counterpartyName.length && rawDescription.startsWith(counterpartyName);
  if (!isPrefix) return counterpartyName;
  const isCutMidWord =
    /[\p{L}\p{N}]$/u.test(counterpartyName) &&
    /[\p{L}\p{N}]/u.test(rawDescription[counterpartyName.length]!);
  return isCutMidWord || counterpartyName.length === OFX_NAME_LENGTH
    ? rawDescription
    : counterpartyName;
}

/** "VIR SEPA RECU /DE ALEX MUSTER /MOTIF …": the other party of a SEPA transfer. */
const SEPA_TRANSFER = /^VIR(?:EMENT)? SEPA (?:RECU|EMIS) \/(?:DE|A) (.+?)(?: \/|$)/i;

/** What a bank writes into its text that names no one: card numbers, dd/mm dates. */
const NOISE = [/\s*\bX\d{4}\b/g, /\s+\d{2}\/\d{2}(?=\s|$)/g];

/** Leading words that say how it was paid, not to whom. */
const PAYMENT_PREFIX = /^(?:(?:AVOIR\s+)?CARTE|PRLV\s+SEPA)(?:\s+|$)/i;

/** Where the details after a name start: a due date, a reference, a month (mm/yyyy). */
const DETAILS = /\s(?:ÉCHÉANCE|ECHEANCE|RUM|REF|MOTIF)\b.*$|\s\/\S.*$|\s\d{2}\/\d{4}\b.*$/i;

/** A postal address after the name: anything after a comma with a postcode or a PO box. */
const ADDRESS = /,\s.*(?:\b\d{4,5}\b|case postale).*$/i;

/** Words kept in capitals: company forms, banks, payment networks, cantons. */
const ACRONYMS = new Set([
  'AG',
  'SA',
  'SARL',
  'SAS',
  'GMBH',
  'DAB',
  'GAB',
  'SEPA',
  'TVA',
  'SNCF',
  'SBB',
  'CFF',
  'UBS',
  'BCGE',
  'GE',
  'VD',
  'ZH',
]);

/** Words that stay in lower case after the first (French and English particles). */
const PARTICLES = new Set([
  'à',
  'au',
  'aux',
  'de',
  'des',
  'du',
  'en',
  'et',
  'la',
  'le',
  'les',
  'sur',
  'and',
  'of',
  'the',
]);

const capitalise = (part: string): string => part.charAt(0).toLocaleUpperCase('fr') + part.slice(1);

/** One word of a text in capitals, in title case: "SAINT-JULIEN", "D'ALLOCATIONS", "SA". */
function titleWord(word: string, isFirst: boolean): string {
  if (ACRONYMS.has(word)) return word === 'GMBH' ? 'GmbH' : word;
  const lower = word.toLocaleLowerCase('fr');
  const elided = /^([dl])['’](.+)$/.exec(lower);
  if (elided) {
    const [, article, rest] = elided;
    return `${isFirst ? capitalise(article!) : article}'${titleWord(rest!.toLocaleUpperCase('fr'), false)}`;
  }
  if (!isFirst && PARTICLES.has(lower)) return lower;
  return lower.split('-').map(capitalise).join('-');
}

/** A text written all in capitals, in title case; any other text as it is. */
function titleCase(text: string): string {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}/u.test(text)) return text;
  return text
    .split(' ')
    .map((word, index) => titleWord(word, index === 0))
    .join(' ');
}

/**
 * The bank's text as a name: a SEPA transfer's other party; otherwise the text without how it
 * was paid (card, direct debit), card numbers, dates, the details after the name and a postal
 * address, in title case when the bank wrote it in capitals. The text as it is when cleaning
 * would leave nothing.
 */
export function readableBankName(text: string): string {
  const original = text.trim();
  let name = original.split(' | ')[0]!;
  const transfer = SEPA_TRANSFER.exec(name);
  if (transfer) {
    name = transfer[1]!;
  } else {
    for (const pattern of NOISE) name = name.replace(pattern, '');
    name = name.replace(PAYMENT_PREFIX, '').replace(DETAILS, '');
  }
  name = name.replace(ADDRESS, '').replace(/\s+/g, ' ').trim();
  return name === '' ? original : titleCase(name);
}

/** What a Transaction is named from. */
interface NamedTransaction {
  payeeName: string | null;
  counterpartyName: string | null;
  rawDescription: string;
  isManual: boolean;
}

/**
 * The name a Transaction goes by: its Payee; else, for an imported one, the bank's text made
 * readable; else, for a Manual transaction, its text as typed.
 */
export function nameOfTransaction(transaction: NamedTransaction): string {
  const { payeeName, counterpartyName, rawDescription, isManual } = transaction;
  if (payeeName) return payeeName;
  const text = bankNameSource(counterpartyName, rawDescription);
  if (!text) return '(no description)';
  return isManual ? text : readableBankName(text);
}
