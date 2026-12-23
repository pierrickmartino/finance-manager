/** Pure helpers for the Banks page: its links, the per-Bank summaries and the selection. */

/** The fields of an Account balance these helpers read (an `AccountBalance` fits). */
export interface BankBalanceRow {
  account: {
    id: string;
    bankId: string;
    bankName: string;
    currency: string;
    archivedAt: Date | null;
    openingDate: string | null;
  };
  /** The day whose end the balance is for. */
  date: string;
  /** Set when a Balance snapshot gives the balance: that snapshot's date. */
  snapshotDate: string | null;
  /** Minor units of the Account's own Currency. */
  balanceMinor: number;
  chf: { amountMinor: number } | null;
}

export interface BankSummary<T extends BankBalanceRow = BankBalanceRow> {
  bank: { id: string; name: string; website: string | null };
  /** Every Account at the Bank, archived ones included, in the order they are listed. */
  accounts: T[];
  activeCount: number;
  /** CHF total of the active Accounts with an FX rate; loans net against the rest. */
  chfMinor: number;
  /** Active Accounts left out of `chfMinor` for want of an FX rate. */
  missingRates: number;
  /** Per Currency, the total of the active Accounts in its own minor units. */
  byCurrency: { currency: string; amountMinor: number }[];
}

/** A Banks page link, naming the selected Bank. */
export function banksHref(bank?: string): string {
  return bank ? `/banks?${new URLSearchParams({ bank }).toString()}` : '/banks';
}

function totalsByCurrency(rows: readonly BankBalanceRow[]): BankSummary['byCurrency'] {
  const totals = new Map<string, number>();
  for (const { account, balanceMinor } of rows) {
    totals.set(account.currency, (totals.get(account.currency) ?? 0) + balanceMinor);
  }
  return [...totals].map(([currency, amountMinor]) => ({ currency, amountMinor }));
}

/**
 * Whether the Account existed on the row's date: from its opening date on (that day included),
 * or earlier when a Balance snapshot already gives its balance. Before then its balance is not
 * zero but nothing at all: it is shown as not open, never as an amount or a change.
 */
function isOpenOn(row: BankBalanceRow): boolean {
  const { openingDate } = row.account;
  return row.snapshotDate !== null || !openingDate || openingDate <= row.date;
}

/**
 * The CHF total of the Accounts open on the date. Those with no FX rate are left out and counted,
 * so the page can say so; a zero balance needs none.
 */
function totalChfMinor(rows: readonly BankBalanceRow[]): {
  amountMinor: number;
  missingRates: number;
} {
  const values = rows
    .filter(isOpenOn)
    .map((row) => (row.balanceMinor === 0 ? 0 : (row.chf?.amountMinor ?? null)));
  const rated = values.filter((value) => value !== null);
  return {
    amountMinor: rated.reduce((sum, value) => sum + value, 0),
    missingRates: values.length - rated.length,
  };
}

/** Every Bank, in the order given, with its Accounts and their totals. */
export function summarizeBanks<T extends BankBalanceRow>(
  banks: readonly { id: string; name: string; website?: string | null }[],
  rows: readonly T[],
): BankSummary<T>[] {
  return banks.map((bank) => {
    const accounts = rows.filter((row) => row.account.bankId === bank.id);
    const active = accounts.filter((row) => !row.account.archivedAt);
    // The Banks page totals active Accounts only, an archived one even while it holds money.
    const { amountMinor, missingRates } = totalChfMinor(active);
    return {
      bank: { id: bank.id, name: bank.name, website: bank.website ?? null },
      accounts,
      activeCount: active.length,
      chfMinor: amountMinor,
      missingRates,
      byCurrency: totalsByCurrency(active),
    };
  });
}

/**
 * What the detail pane shows: the Bank the URL names, else the first one listed; nothing when
 * there is no Bank yet (a new one is added in the Add drawer, ADR-0046).
 */
export function selectBank<T extends BankBalanceRow>(
  summaries: readonly BankSummary<T>[],
  bankParam: string | undefined,
): BankSummary<T> | null {
  return summaries.find((s) => s.bank.id === bankParam) ?? summaries[0] ?? null;
}
