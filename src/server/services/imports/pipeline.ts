import type { Queryable } from '@/server/db/client';
import { IMPORT_FORMAT_LABELS, type ImportFormat } from '../accounts';
import { ValidationError } from '../errors';
import {
  describeEvaluation,
  loadRuleEngine,
  ruleSubject,
  type RuleClassification,
} from '../rules/apply';
import { evaluateRules } from '../rules/evaluator';
import {
  loadClassifications,
  type Classification,
  type ClassificationField,
} from '../transactions/classification';
import { SELECT_TRANSACTION, TRANSACTION_ORDER, type Transaction } from '../transactions/model';
import {
  findImportTransferCandidates,
  type ImportTransferCandidate,
} from '../transfers/candidates';
import { endsDormantState } from './dormant';
import { fingerprintEntries } from './fingerprint';
import {
  findManualMatches,
  resolveLinks,
  type ChosenLink,
  type ManualMatchDecisions,
} from './manual-matches';
import {
  parserFor,
  UnreadableFileError,
  type BankAccountId,
  type ParsedEntry,
  type ParsedStatement,
} from './parsers';
import {
  reconcile,
  statementOpeningMinor,
  type AccountBalances,
  type Reconciliation,
} from './reconcile';

/**
 * The import pipeline: parse → check against the Account → Fingerprint → classify →
 * reconcile → preview. Each stage is a function below; `buildPreview` runs them in order.
 * Rules run on the entries a commit may add (`applyRules`), then Transfer candidates are
 * searched on all other Accounts (`findTransfers`).
 */

/** The Account fields the pipeline needs. */
export interface ImportAccount {
  id: string;
  currency: string;
  iban: string | null;
  importFormat: ImportFormat | null;
  openingDate: string | null;
  isDormant: boolean;
}

/**
 * `new`: will be added on commit. `duplicate`: same Fingerprint as a Transaction the Account
 * already holds (or an earlier entry of the same file), skipped silently (spec 21).
 * `manual_match`: it may be a Transaction the user typed (ADR-0049). The user must link it, add it
 * as new or skip it before committing.
 * `near_duplicate`: a different Fingerprint, but the Account already holds an imported Transaction
 * with the same amount and booking date (spec 22). The user keeps or skips it; skip by default.
 */
export type EntryStatus = 'new' | 'duplicate' | 'manual_match' | 'near_duplicate';

export interface PreviewEntry extends ParsedEntry {
  fingerprint: string;
  status: EntryStatus;
  /**
   * The Account's imported Transactions it may repeat. Empty for a `new` or `duplicate` entry;
   * a `manual_match` can have some too.
   */
  nearDuplicates: Transaction[];
  /** For a `manual_match`: the Manual transactions it may be, nearest date first. */
  manualMatches: Transaction[];
  /**
   * The Payee, Category and Tags the Rules give the entry, and which Rule set each (spec 29).
   * Committing writes exactly this. Null for a duplicate, which is never added.
   */
  classification: RuleClassification | null;
  /**
   * Existing Transactions on other Accounts that may be the other side of a Transfer, best
   * first (spec 83-87). Empty for a duplicate. Nothing is linked unless the commit confirms one.
   */
  transferCandidates: ImportTransferCandidate[];
}

export type NearDuplicateDecision = 'keep' | 'skip';
/** The user's choice per near-duplicate entry, keyed by the entry's Fingerprint. */
export type NearDuplicateDecisions = Readonly<Record<string, NearDuplicateDecision>>;

/** The user's decisions on a preview's entries, each keyed by the entry's Fingerprint. */
export interface ImportDecisions {
  /** Unlisted near-duplicates are skipped. */
  nearDuplicates?: NearDuplicateDecisions;
  /** Entries with a Manual match and no choice are neither added nor linked. */
  manualMatches?: ManualMatchDecisions;
}

/**
 * Whether committing adds the entry: new ones always, near-duplicates only when kept, and those
 * with a Manual match only when chosen. That last choice holds even if the Manual transaction is
 * gone since, so a row the user skipped is never added.
 */
function isAdded(entry: PreviewEntry, decisions: ImportDecisions): boolean {
  if (entry.status === 'duplicate') return false;
  const manualMatch = decisions.manualMatches?.[entry.fingerprint];
  if (manualMatch !== undefined) return manualMatch === 'add';
  if (entry.status === 'near_duplicate') {
    return decisions.nearDuplicates?.[entry.fingerprint] === 'keep';
  }
  return entry.status === 'new';
}

/** The entries with a Manual match the user has not decided on yet. */
export function undecidedEntries(
  entries: readonly PreviewEntry[],
  decisions: ManualMatchDecisions = {},
): PreviewEntry[] {
  return entries.filter(
    (entry) => entry.status === 'manual_match' && decisions[entry.fingerprint] === undefined,
  );
}

export interface PreviewBody {
  /**
   * `openingBalanceMinor` is the file's opening balance: the one it states or, for a file with
   * a closing balance only (OFX), the one derived from it (see `isOpeningBalanceDerived`).
   */
  statement: Pick<
    ParsedStatement,
    'from' | 'to' | 'currency' | 'openingBalanceMinor' | 'closingBalanceMinor'
  >;
  /** True when the file states no opening balance and it was computed as closing − entries. */
  isOpeningBalanceDerived: boolean;
  /** Oldest first. */
  entries: PreviewEntry[];
  /** The entries committing adds, given the user's choices. */
  added: PreviewEntry[];
  /** The entries committing links to a Manual transaction, given the user's choices. */
  linked: ChosenLink<PreviewEntry>[];
  counts: { total: number; new: number; duplicate: number; nearDuplicate: number };
  /** Reconciles with the `added` entries. */
  reconciliation: Reconciliation;
  /**
   * On an Account with no Transactions: the opening balance the file implies (stated, or derived
   * from the closing balance), dated the first day of the period. Committing can accept it.
   */
  proposedOpeningBalance: { amountMinor: number; date: string } | null;
  /** Whether committing ends the Account's Dormant state (GLOSSARY), given the user's choices. */
  endsDormant: boolean;
  /** Whether the file's opening balance is the one the Account already had before the period. */
  opensOnHeldBalance: boolean;
}

/** An uploaded bank file: its name as the user picked it, and its bytes. */
export interface UploadedFile {
  fileName: string;
  content: Uint8Array;
}

/** Stage 1: parse the file with the Account's format. Wrong-format files are rejected here. */
export function parseFile(account: ImportAccount, file: UploadedFile): ParsedStatement {
  if (!account.importFormat) {
    throw new ValidationError('This Account has no Import format, so files cannot be imported');
  }
  const label = IMPORT_FORMAT_LABELS[account.importFormat];
  const parser = parserFor(account.importFormat);
  if (!parser) throw new ValidationError(`${label} files cannot be imported yet`);
  try {
    return parser.parse(file.content, { fileName: file.fileName });
  } catch (error: unknown) {
    if (error instanceof UnreadableFileError) {
      throw new ValidationError(
        `This file doesn't match the Account's Import format (${label}): ${error.message}`,
      );
    }
    throw error;
  }
}

/** Positions of a French BBAN: bank code 5, branch code 5, account number 11, key 2. */
const FR_BBAN = { bank: [0, 5], branch: [5, 10], account: [10, 21], key: [21, 23] } as const;

const padLeft = (value: string, length: number): string => value.trim().padStart(length, '0');

/**
 * Whether a file's bank account identifiers (OFX `BANKID` / `BRANCHID` / `ACCTID`) are exactly
 * this French IBAN's, field by field. OFX may drop leading zeros, so each identifier is
 * zero-padded to its field's width. ACCTID may also carry the 2-digit key after the account
 * number. Non-French IBANs have no known layout and never match.
 */
function ibanMatchesBankAccount(iban: string, bankAccount: CompleteBankAccountId): boolean {
  if (!iban.startsWith('FR') || iban.length !== 27) return false;
  const bban = iban.slice(4);
  const field = ([from, to]: readonly [number, number]): string => bban.slice(from, to);
  const accountId = bankAccount.accountId.trim();
  const isAccountMatch =
    padLeft(accountId, 11) === field(FR_BBAN.account) ||
    (accountId.length === 13 && accountId === field(FR_BBAN.account) + field(FR_BBAN.key));
  return (
    padLeft(bankAccount.bankId, 5) === field(FR_BBAN.bank) &&
    padLeft(bankAccount.branchId, 5) === field(FR_BBAN.branch) &&
    isAccountMatch
  );
}

type CompleteBankAccountId = { [K in keyof BankAccountId]: NonNullable<BankAccountId[K]> };

function completeBankAccount(
  bankAccount: BankAccountId | null | undefined,
): CompleteBankAccountId | null {
  if (!bankAccount?.bankId || !bankAccount.branchId || !bankAccount.accountId) return null;
  return {
    bankId: bankAccount.bankId,
    branchId: bankAccount.branchId,
    accountId: bankAccount.accountId,
  };
}

/**
 * OFX names the account by bank, branch and account number instead of an IBAN. On an Account
 * with an IBAN all three are required and must be exactly the IBAN's.
 */
function checkBankAccount(account: ImportAccount, statement: ParsedStatement): void {
  if (!account.iban) return;
  const isRequired = account.importFormat === 'ofx' || statement.bankAccount;
  if (!isRequired) return;
  const bankAccount = completeBankAccount(statement.bankAccount);
  if (!bankAccount) {
    throw new ValidationError(
      "This file doesn't name its bank, branch and account (BANKID, BRANCHID, ACCTID), so it can't be checked against this Account's IBAN",
    );
  }
  if (!ibanMatchesBankAccount(account.iban, bankAccount)) {
    throw new ValidationError(
      `This file is for bank ${bankAccount.bankId}, branch ${bankAccount.branchId}, account ${bankAccount.accountId}, which is not this Account (IBAN ${account.iban})`,
    );
  }
}

/** Stage 2: the file must be this Account's statement (IBAN or bank identifiers, Currency). */
export function checkStatementAccount(account: ImportAccount, statement: ParsedStatement): void {
  if (statement.iban && account.iban && statement.iban !== account.iban) {
    throw new ValidationError(
      `This file is for IBAN ${statement.iban}, but this Account's IBAN is ${account.iban}`,
    );
  }
  checkBankAccount(account, statement);
  if (statement.currency !== account.currency) {
    throw new ValidationError(
      `This file is in ${statement.currency}, but this Account is in ${account.currency}`,
    );
  }
  const foreign = statement.entries.find((entry) => entry.currency !== account.currency);
  if (foreign) {
    throw new ValidationError(
      `An entry of ${foreign.bookingDate} is in ${foreign.currency}, but this Account is in ${account.currency}`,
    );
  }
}

const sameDayAmount = (bookingDate: string, amountMinor: number): string =>
  `${bookingDate}|${amountMinor}`;

/**
 * The Account's imported Transactions with the booking date and amount of one of the entries,
 * grouped by that pair. Manual transactions are looked up by `findManualMatches` instead.
 */
async function loadSameDayAmounts(
  db: Queryable,
  accountId: string,
  entries: readonly ParsedEntry[],
): Promise<Map<string, Transaction[]>> {
  const byKey = new Map<string, Transaction[]>();
  if (entries.length === 0) return byKey;
  const result = await db.query<Transaction>(
    `${SELECT_TRANSACTION}
     WHERE t.account_id = $1 AND NOT t.is_manual
       AND (t.booking_date, t.amount_minor) IN (
         SELECT * FROM unnest($2::date[], $3::bigint[]))
     ORDER BY ${TRANSACTION_ORDER}`,
    [accountId, entries.map((e) => e.bookingDate), entries.map((e) => e.amountMinor)],
  );
  for (const row of result.rows) {
    const key = sameDayAmount(row.bookingDate, row.amountMinor);
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  return byKey;
}

function entryStatus(
  isDuplicate: boolean,
  manualMatches: readonly Transaction[],
  nearDuplicates: readonly Transaction[],
): EntryStatus {
  if (isDuplicate) return 'duplicate';
  if (manualMatches.length > 0) return 'manual_match';
  return nearDuplicates.length > 0 ? 'near_duplicate' : 'new';
}

/**
 * Stages 3 and 4: Fingerprint each entry and classify it against the Account's Transactions:
 * a known Fingerprint is a duplicate; otherwise a Manual transaction it may be makes it a Manual
 * match; otherwise an imported Transaction with the same booking date and amount makes it a
 * near-duplicate; otherwise it is new.
 */
async function classifyEntries(
  db: Queryable,
  account: ImportAccount,
  entries: readonly ParsedEntry[],
): Promise<PreviewEntry[]> {
  const fingerprints = fingerprintEntries(account.id, entries);
  const existing = await db.query<{ fingerprint: string }>(
    `SELECT fingerprint FROM "transaction" WHERE account_id = $1 AND fingerprint = ANY($2::text[])`,
    [account.id, fingerprints],
  );
  const known = new Set(existing.rows.map((row) => row.fingerprint));
  const sameDayAmounts = await loadSameDayAmounts(db, account.id, entries);
  const manualMatches = await findManualMatches(db, account.id, entries);
  return entries.map((entry, index) => {
    const fingerprint = fingerprints[index]!;
    const isDuplicate = known.has(fingerprint);
    known.add(fingerprint);
    const matches = isDuplicate ? [] : manualMatches[index]!;
    const candidates = isDuplicate
      ? []
      : (sameDayAmounts.get(sameDayAmount(entry.bookingDate, entry.amountMinor)) ?? []);
    const status = entryStatus(isDuplicate, matches, candidates);
    return {
      ...entry,
      fingerprint,
      status,
      nearDuplicates: candidates,
      manualMatches: matches,
      classification: null,
      transferCandidates: [],
    };
  });
}

/** The fields Rules must leave alone on a linked Transaction: the locked and the filled ones. */
function keptFields(classification: Classification): ClassificationField[] {
  const { payee, category, tags, splitLines, lockedFields } = classification;
  return [
    ...lockedFields,
    ...(payee ? (['payee'] as const) : []),
    ...(category || splitLines.length > 0 ? (['category'] as const) : []),
    ...(tags.length > 0 ? (['tags'] as const) : []),
  ];
}

/**
 * Stage 5: run the Rules on every entry a commit may add or link. New entries have no Payee, no
 * locks and no Transfer yet, so only the bank fields matter. On a linked Transaction, Rules see
 * the row's bank fields and fill only what is empty (ADR-0049).
 */
async function applyRules(
  db: Queryable,
  account: ImportAccount,
  entries: readonly PreviewEntry[],
  links: ReadonlyMap<string, Transaction>,
): Promise<PreviewEntry[]> {
  const engine = await loadRuleEngine(db);
  const linkedIds = [...links.values()].map((transaction) => transaction.id);
  const loaded = linkedIds.length === 0 ? [] : await loadClassifications(db, linkedIds);
  const classifications = new Map(loaded.map((row) => [row.transactionId, row]));
  return entries.map((entry) => {
    if (entry.status === 'duplicate') return entry;
    const linked = links.get(entry.fingerprint);
    const current = linked && classifications.get(linked.id);
    const subject = ruleSubject(
      { ...entry, accountId: account.id },
      current ? { payee: current.payee, lockedFields: keptFields(current) } : null,
      linked !== undefined && linked.transferId !== null,
    );
    const evaluation = evaluateRules(engine.compiled, subject);
    return { ...entry, classification: describeEvaluation(engine, evaluation) };
  });
}

/**
 * Stage 6: Transfer candidates on all other Accounts for every entry a commit may add. A linked
 * Transaction keeps the Transfer and Category it has, so its entry gets none.
 */
async function findTransfers(
  db: Queryable,
  account: ImportAccount,
  entries: readonly PreviewEntry[],
  links: ReadonlyMap<string, Transaction>,
): Promise<PreviewEntry[]> {
  const candidates = await findImportTransferCandidates(
    db,
    account.id,
    entries.map((entry) => ({
      ...entry,
      skip: entry.status === 'duplicate' || links.has(entry.fingerprint),
    })),
  );
  return entries.map((entry, index) => ({ ...entry, transferCandidates: candidates[index]! }));
}

/** The first day of the statement: its stated start, or else its first entry's booking date. */
function periodStart(statement: ParsedStatement): string | null {
  return statement.from ?? statement.entries[0]?.bookingDate ?? null;
}

function periodEnd(statement: ParsedStatement): string | null {
  return statement.to ?? statement.entries.at(-1)?.bookingDate ?? null;
}

/** The Account's balances around the period, with each linked Transaction on its row's date. */
async function loadBalances(
  db: Queryable,
  accountId: string,
  statement: ParsedStatement,
  linked: readonly ChosenLink<PreviewEntry>[],
): Promise<AccountBalances> {
  const result = await db.query<AccountBalances>(
    `WITH held AS (
       SELECT t.amount_minor, coalesce(l.booking_date, t.booking_date) AS booking_date
       FROM "transaction" t
       LEFT JOIN unnest($4::uuid[], $5::date[]) AS l (id, booking_date) ON l.id = t.id
       WHERE t.account_id = $1)
     SELECT EXISTS (SELECT 1 FROM held) AS "hasTransactions",
            a.opening_balance_minor + COALESCE((SELECT sum(h.amount_minor) FROM held h
              WHERE $2::date IS NULL OR h.booking_date < $2), 0)::bigint
              AS "balanceBeforePeriodMinor",
            a.opening_balance_minor + COALESCE((SELECT sum(h.amount_minor) FROM held h
              WHERE $3::date IS NULL OR h.booking_date <= $3), 0)::bigint
              AS "balanceAtPeriodEndMinor"
     FROM account a WHERE a.id = $1`,
    [
      accountId,
      periodStart(statement),
      periodEnd(statement),
      linked.map((link) => link.transaction.id),
      linked.map((link) => link.entry.bookingDate),
    ],
  );
  return result.rows[0]!;
}

/**
 * Runs the stages after parsing against the Account's current Transactions. Read-only, so a
 * preview can be rebuilt at any time; commit rebuilds it inside its transaction with the
 * user's choices.
 */
export async function buildPreview(
  db: Queryable,
  account: ImportAccount,
  statement: ParsedStatement,
  decisions: ImportDecisions = {},
): Promise<PreviewBody> {
  checkStatementAccount(account, statement);
  const classified = await classifyEntries(db, account, statement.entries);
  const links = new Map(
    resolveLinks(classified, decisions.manualMatches ?? {}, account).map((link) => [
      link.entry.fingerprint,
      link.transaction,
    ]),
  );
  const ruled = await applyRules(db, account, classified, links);
  const entries = await findTransfers(db, account, ruled, links);
  const linked = entries.flatMap((entry) => {
    const transaction = links.get(entry.fingerprint);
    return transaction ? [{ entry, transaction }] : [];
  });
  const newEntries = entries.filter((entry) => entry.status === 'new');
  const added = entries.filter((entry) => isAdded(entry, decisions));
  const balances = await loadBalances(db, account.id, statement, linked);
  const opening = statementOpeningMinor(statement);
  const start = periodStart(statement);
  const endsDormant = await endsDormantState(db, account, added);
  const { from, to, currency, closingBalanceMinor } = statement;
  return {
    statement: { from, to, currency, openingBalanceMinor: opening, closingBalanceMinor },
    isOpeningBalanceDerived: statement.openingBalanceMinor === null && opening !== null,
    entries,
    added,
    linked,
    counts: {
      total: entries.length,
      new: newEntries.length,
      duplicate: entries.filter((entry) => entry.status === 'duplicate').length,
      nearDuplicate: entries.filter((entry) => entry.status === 'near_duplicate').length,
    },
    reconciliation: reconcile(statement, added, balances),
    proposedOpeningBalance:
      !balances.hasTransactions && opening !== null && start !== null
        ? { amountMinor: opening, date: start }
        : null,
    endsDormant,
    opensOnHeldBalance: opening !== null && opening === balances.balanceBeforePeriodMinor,
  };
}
