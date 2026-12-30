import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createBank } from '../banks';
import { checkCompleteness } from '../completeness';
import { ValidationError } from '../errors';
import { listHistory } from '../history';
import { commitImport, getImportPreview, previewImport, undoImport, type Import } from '../imports';
import { createManualTransaction } from '../transactions/manual';
import { createAccount, getAccount, updateAccount, type Account, type AccountInput } from '.';

const t = setupTestDatabase();
const IBAN = 'CH3400788000050012345';

async function openAccount(overrides: Partial<AccountInput> = {}): Promise<Account> {
  const bank = await createBank(t.ctx, { name: 'UBS' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'UBS savings',
    currency: 'CHF',
    iban: IBAN,
    kind: 'savings',
    importFormat: 'camt053',
    openingBalanceMinor: 100_000,
    ...overrides,
  });
}

/** Edits the Account by hand, as its Edit drawer does: every field is sent. */
async function edit(id: string, changes: Partial<AccountInput>): Promise<Account> {
  const { bankId, name, currency, iban, kind, importFormat, openingBalanceMinor, openingDate } =
    await getAccount(t.ctx, id);
  return updateAccount(t.ctx, id, {
    bankId,
    name,
    currency,
    iban,
    kind,
    importFormat,
    openingBalanceMinor,
    openingDate,
    ...changes,
  });
}

interface FileInput {
  from: string;
  to: string;
  /** Debits in CHF, as the file writes them. */
  bookings?: { date: string; amount: string }[];
  /** Statement opening balance, as the file writes it. */
  opening?: string;
}

/** Previews a CAMT.053 statement of the test's Account. */
function preview(account: Account, { from, to, bookings = [], opening }: FileInput) {
  const balance = opening
    ? `<Bal><Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp><Amt Ccy="CHF">${opening}</Amt>
       <CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${from}</Dt></Dt></Bal>`
    : '';
  const entries = bookings.map(
    ({ date, amount }, index) => `<Ntry>
      <Amt Ccy="CHF">${amount}</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts>
      <BookgDt><Dt>${date}</Dt></BookgDt><AcctSvcrRef>REF-${date}-${index}</AcctSvcrRef>
      <AddtlNtryInf>Frais</AddtlNtryInf></Ntry>`,
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><Stmt>
  <FrToDt><FrDtTm>${from}T00:00:00</FrDtTm><ToDtTm>${to}T23:59:59</ToDtTm></FrToDt>
  <Acct><Id><IBAN>${IBAN}</IBAN></Id><Ccy>CHF</Ccy></Acct>${balance}${entries.join('')}
</Stmt></BkToCstmrStmt></Document>`;
  return previewImport(t.ctx, {
    accountId: account.id,
    fileName: 'synthetic.xml',
    content: new TextEncoder().encode(xml),
  });
}

async function importFile(account: Account, file: FileInput): Promise<Import> {
  const { id } = await preview(account, file);
  return commitImport(t.ctx, { previewId: id });
}

const SEPTEMBER: FileInput = {
  from: '2025-09-01',
  to: '2025-09-30',
  bookings: [{ date: '2025-09-10', amount: '100.00' }],
  opening: '1000.00',
};
const OCTOBER_FEE: FileInput = {
  from: '2025-10-01',
  to: '2025-10-31',
  bookings: [{ date: '2025-10-15', amount: '5.00' }],
};

/** An Account whose data ends on 2025-09-30 with 900.00, marked Dormant. */
async function dormantAccount(): Promise<Account> {
  const account = await openAccount();
  await importFile(account, SEPTEMBER);
  return edit(account.id, { isDormant: true });
}

const isDormant = async ({ id }: Account) => (await getAccount(t.ctx, id)).isDormant;

async function problemsOn(today: string) {
  const [entry] = await checkCompleteness(t.ctx, { today });
  return entry!.problems;
}

describe('marking an Account Dormant', () => {
  it('is off for a new Account, and is set and recorded in History when edited', async () => {
    const account = await openAccount();
    expect(account.isDormant).toBe(false);

    await edit(account.id, { isDormant: true });

    expect(await isDormant(account)).toBe(true);
    const entries = await listHistory(t.ctx, { entityType: 'account', entityId: account.id });
    expect(entries).toContainEqual(
      expect.objectContaining({ field: 'isDormant', before: false, after: true }),
    );
  });

  it('is refused on an Account without an Import format', async () => {
    const account = await openAccount({ importFormat: null });

    await expect(edit(account.id, { isDormant: true })).rejects.toThrow(ValidationError);
  });
});

describe('the Completeness check of a Dormant Account', () => {
  it('no longer finds it Stale, and does again once it is no longer Dormant', async () => {
    const account = await dormantAccount();
    expect(await problemsOn('2026-06-30')).toEqual([]);

    await edit(account.id, { isDormant: false });

    expect(await problemsOn('2026-06-30')).toEqual([{ kind: 'stale' }]);
  });

  it('asks for no first Import', async () => {
    await openAccount({ isDormant: true });

    expect(await problemsOn('2026-06-30')).toEqual([]);
  });

  it('still finds a Gap', async () => {
    const account = await openAccount();
    await importFile(account, SEPTEMBER);
    await importFile(account, { ...OCTOBER_FEE, from: '2025-10-11' });
    await edit(account.id, { isDormant: true });

    expect(await problemsOn('2026-06-30')).toEqual([
      { kind: 'gap', from: '2025-10-01', to: '2025-10-10' },
    ]);
  });
});

describe('an Import into a Dormant Account', () => {
  it('ends it when it adds a Transaction after the previous data end, in its own Batch', async () => {
    const account = await dormantAccount();
    const { id: previewId, endsDormant } = await preview(account, OCTOBER_FEE);
    expect(endsDormant).toBe(true);
    expect(await isDormant(account)).toBe(true);

    const committed = await commitImport(t.ctx, { previewId });

    expect(await isDormant(account)).toBe(false);
    const entries = await listHistory(t.ctx, { entityType: 'account', entityId: account.id });
    const ended = entries.find(({ field, after }) => field === 'isDormant' && after === false);
    expect(ended).toMatchObject({ before: true, actorType: 'import', actorId: committed.id });
    const [importEntry] = await listHistory(t.ctx, {
      entityType: 'import',
      entityId: committed.id,
    });
    expect(ended!.batchId).toBe(importEntry!.batchId);
  });

  it('keeps it when it only adds older Transactions', async () => {
    const account = await dormantAccount();

    await importFile(account, {
      from: '2025-08-01',
      to: '2025-08-31',
      bookings: [{ date: '2025-08-20', amount: '5.00' }],
    });

    expect(await isDormant(account)).toBe(true);
  });

  it('keeps it when a later file adds nothing, and moves the data end', async () => {
    const account = await dormantAccount();

    await importFile(account, { from: '2025-09-01', to: '2025-12-31' });

    expect(await isDormant(account)).toBe(true);
    const [entry] = await checkCompleteness(t.ctx, { today: '2026-06-30' });
    expect(entry).toMatchObject({ dataEnd: '2025-12-31', problems: [] });
  });

  it('ends it with any Transaction when it is the first Import', async () => {
    const account = await openAccount({ isDormant: true });

    await importFile(account, SEPTEMBER);

    expect(await isDormant(account)).toBe(false);
  });

  it('says nothing of an Account that is not Dormant', async () => {
    const account = await openAccount();
    await importFile(account, SEPTEMBER);

    expect((await preview(account, OCTOBER_FEE)).endsDormant).toBe(false);
  });

  it('counts a possible duplicate only once it is kept', async () => {
    const account = await openAccount();
    await importFile(account, SEPTEMBER);
    // A Transaction booked after the statement's own end, so the next file can repeat it.
    await importFile(account, { ...OCTOBER_FEE, from: '2025-09-01', to: '2025-09-30' });
    await edit(account.id, { isDormant: true });
    const { id, entries, endsDormant } = await preview(account, {
      ...OCTOBER_FEE,
      // Second in the file, the fee has another bank reference than the one imported.
      bookings: [
        { date: '2025-09-10', amount: '100.00' },
        { date: '2025-10-15', amount: '5.00' },
      ],
    });
    const repeated = entries.find(({ bookingDate }) => bookingDate === '2025-10-15')!;
    expect(repeated.status).toBe('near_duplicate');
    expect(endsDormant).toBe(false);

    const kept = await getImportPreview(t.ctx, id, {
      nearDuplicates: { [repeated.fingerprint]: 'keep' },
    });

    expect(kept.endsDormant).toBe(true);
  });
});

describe('a Manual transaction on a Dormant Account', () => {
  it('keeps it Dormant', async () => {
    const account = await dormantAccount();

    await createManualTransaction(t.ctx, {
      accountId: account.id,
      bookingDate: '2025-12-31',
      amountMinor: -500,
      description: 'Yearly fee',
    });

    expect(await isDormant(account)).toBe(true);
  });
});

describe('undoing the Import that ended Dormant', () => {
  it('makes the Account Dormant again', async () => {
    const account = await dormantAccount();
    const fee = await importFile(account, OCTOBER_FEE);

    await undoImport(t.ctx, fee.id);

    expect(await isDormant(account)).toBe(true);
  });

  it('leaves the state alone when the user changed it since', async () => {
    const account = await dormantAccount();
    const fee = await importFile(account, OCTOBER_FEE);
    await edit(account.id, { isDormant: true });
    await edit(account.id, { isDormant: false });

    await undoImport(t.ctx, fee.id);

    expect(await isDormant(account)).toBe(false);
  });

  it('leaves the state alone while a later Import still holds newer Transactions', async () => {
    const account = await dormantAccount();
    const fee = await importFile(account, OCTOBER_FEE);
    await importFile(account, {
      from: '2025-11-01',
      to: '2025-11-30',
      bookings: [{ date: '2025-11-05', amount: '7.00' }],
    });

    await undoImport(t.ctx, fee.id);

    expect(await isDormant(account)).toBe(false);
  });

  it('leaves an Account that was never Dormant alone', async () => {
    const account = await openAccount();
    const only = await importFile(account, SEPTEMBER);

    await undoImport(t.ctx, only.id);

    expect(await isDormant(account)).toBe(false);
  });
});

describe('the quiet days before the Import that ended Dormant', () => {
  const MARCH: FileInput = {
    from: '2026-03-01',
    to: '2026-03-31',
    bookings: [{ date: '2026-03-10', amount: '5.00' }],
    opening: '900.00',
  };
  const QUIET_DAYS = { kind: 'gap', from: '2025-10-01', to: '2026-02-28' };

  it('are no Gap when it opens on the balance the Account already had', async () => {
    const account = await dormantAccount();
    await importFile(account, MARCH);

    expect(await problemsOn('2026-04-05')).toEqual([]);
  });

  it('are a Gap when it opens on another balance', async () => {
    const account = await dormantAccount();
    await importFile(account, { ...MARCH, opening: '850.00' });

    expect(await problemsOn('2026-04-05')).toContainEqual(QUIET_DAYS);
  });

  it('are a Gap when the file states no balance', async () => {
    const account = await dormantAccount();
    await importFile(account, { ...MARCH, opening: undefined });

    expect(await problemsOn('2026-04-05')).toContainEqual(QUIET_DAYS);
  });

  it('are a Gap on an Account that was not Dormant, whatever the balance', async () => {
    const account = await openAccount();
    await importFile(account, SEPTEMBER);
    await importFile(account, MARCH);

    expect(await problemsOn('2026-04-05')).toEqual([QUIET_DAYS]);
  });

  it('hide no other Gap', async () => {
    const account = await openAccount();
    await importFile(account, SEPTEMBER);
    await importFile(account, { from: '2025-07-01', to: '2025-07-31' });
    await edit(account.id, { isDormant: true });
    await importFile(account, MARCH);

    expect(await problemsOn('2026-04-05')).toEqual([
      { kind: 'gap', from: '2025-08-01', to: '2025-08-31' },
    ]);
  });
});
