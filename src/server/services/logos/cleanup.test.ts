import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createBank, updateBankWebsite } from '../banks';
import { createPayee, deletePayee, mergePayees, updatePayeeWebsite } from '../payees';
import { getLogo, type SiteFetcher } from '.';

const t = setupTestDatabase();

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);
const NOW = new Date('2026-12-01T10:00:00Z');

/** A site fetcher where every site's /favicon.ico is a PNG; records each request. */
function fakeSites() {
  const requests: string[] = [];
  const fetcher: SiteFetcher = {
    fetchPage: async (url) => {
      requests.push(url);
      return { ok: false, reason: 'failed', detail: 'no homepage in this fake' };
    },
    fetchIcon: async (url) => {
      requests.push(url);
      return { ok: true, url, contentType: 'image/png', body: PNG };
    },
  };
  return { fetcher, requests };
}

/**
 * Whether a logo for `host` is stored: a stored, fresh logo is served without a fetch, so asking
 * for it again tells. (Asking stores it, so check each host once per test.)
 */
async function isStored(sites: ReturnType<typeof fakeSites>, host: string): Promise<boolean> {
  const before = sites.requests.length;
  await getLogo(t.ctx, sites.fetcher, host, NOW);
  return sites.requests.length === before;
}

async function payeeWithLogo(sites: ReturnType<typeof fakeSites>, name: string, website: string) {
  const payee = await createPayee(t.ctx, name);
  await updatePayeeWebsite(t.ctx, payee.id, { website });
  await getLogo(t.ctx, sites.fetcher, website, NOW);
  return payee;
}

describe('logos nothing uses any more', () => {
  it("are forgotten when a Payee's website changes", async () => {
    const sites = fakeSites();
    const payee = await payeeWithLogo(sites, 'Netflix', 'netflix.com');

    await updatePayeeWebsite(t.ctx, payee.id, { website: 'netflix.ch' });

    expect(await isStored(sites, 'netflix.com')).toBe(false);
  });

  it("are forgotten when a Payee's website is cleared", async () => {
    const sites = fakeSites();
    const payee = await payeeWithLogo(sites, 'Netflix', 'netflix.com');

    await updatePayeeWebsite(t.ctx, payee.id, { website: '' });

    expect(await isStored(sites, 'netflix.com')).toBe(false);
  });

  it('are kept while a Bank still has that website', async () => {
    const sites = fakeSites();
    const payee = await payeeWithLogo(sites, 'UBS card fees', 'ubs.com');
    await createBank(t.ctx, { name: 'UBS', website: 'ubs.com' });

    await updatePayeeWebsite(t.ctx, payee.id, { website: null });

    expect(await isStored(sites, 'ubs.com')).toBe(true);
  });

  it("are forgotten when a Bank's website changes", async () => {
    const sites = fakeSites();
    const bank = await createBank(t.ctx, { name: 'Credit Suisse', website: 'credit-suisse.com' });
    await getLogo(t.ctx, sites.fetcher, 'credit-suisse.com', NOW);

    await updateBankWebsite(t.ctx, bank.id, { website: 'ubs.com' });

    expect(await isStored(sites, 'credit-suisse.com')).toBe(false);
  });

  it('are kept while another Payee still has that website', async () => {
    const sites = fakeSites();
    const bank = await createBank(t.ctx, { name: 'UBS', website: 'ubs.com' });
    await payeeWithLogo(sites, 'UBS card fees', 'ubs.com');

    await updateBankWebsite(t.ctx, bank.id, { website: null });

    expect(await isStored(sites, 'ubs.com')).toBe(true);
  });

  it('are forgotten when a Payee is merged into one with another website', async () => {
    const sites = fakeSites();
    const source = await payeeWithLogo(sites, 'Netflix CH', 'netflix.ch');
    const target = await payeeWithLogo(sites, 'Netflix', 'netflix.com');

    await mergePayees(t.ctx, source.id, target.id);

    expect(await isStored(sites, 'netflix.ch')).toBe(false);
    expect(await isStored(sites, 'netflix.com')).toBe(true);
  });

  it('are kept when a Payee is merged into one that takes its website', async () => {
    const sites = fakeSites();
    const source = await payeeWithLogo(sites, 'Netflix CH', 'netflix.com');
    const target = await createPayee(t.ctx, 'Netflix');

    await mergePayees(t.ctx, source.id, target.id);

    expect(await isStored(sites, 'netflix.com')).toBe(true);
  });

  it('are forgotten when a Payee is deleted', async () => {
    const sites = fakeSites();
    const payee = await payeeWithLogo(sites, 'Netflix', 'netflix.com');

    await deletePayee(t.ctx, payee.id);

    expect(await isStored(sites, 'netflix.com')).toBe(false);
  });

  it('are kept when a deleted Payee shared its website with another', async () => {
    const sites = fakeSites();
    const payee = await payeeWithLogo(sites, 'Netflix', 'netflix.com');
    await payeeWithLogo(sites, 'Netflix CH', 'netflix.com');

    await deletePayee(t.ctx, payee.id);

    expect(await isStored(sites, 'netflix.com')).toBe(true);
  });
});
