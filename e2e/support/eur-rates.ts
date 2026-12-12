import { backfillRates, type EcbRateSource } from '../../src/server/services/fx';
import { keepFxRates, type RestoreFxRates } from './attention';
import { withServices } from './services';

/**
 * Stores EUR rates (CHF per 1 EUR) on the given days, as the app does (`backfillRates`, the ECB
 * stubbed), and returns how to put the FX rates back: later specs expect the rates they seed to
 * be the newest. Run the returned function with `withServices` once the test is done.
 */
export async function seedEurRates(
  rates: readonly (readonly [string, string])[],
): Promise<RestoreFxRates> {
  const byDate = new Map(rates);
  const ecb: EcbRateSource = {
    async fetchReferenceRates({ from, to }) {
      return [...byDate]
        .filter(([date]) => date >= from && date <= to)
        .map(([date, chfPerEur]) => ({ date, perEur: { CHF: chfPerEur } }));
    },
  };
  const dates = [...byDate.keys()].sort();
  return withServices(async (ctx) => {
    const restore = await keepFxRates(ctx, dates[0]!);
    await backfillRates(ctx, ecb, { from: dates[0]!, to: dates.at(-1)! });
    return restore;
  });
}

/**
 * Takes every stored EUR rate away, so no EUR FX rate is stored at all (and FX rates read Stale),
 * and returns how to put them back. Run the returned function with `withServices` once the test
 * is done.
 */
export async function setAsideEurRates(): Promise<RestoreFxRates> {
  return withServices(async (ctx) => {
    const kept = (
      await ctx.db.query<{ date: string; rate: string }>(
        `DELETE FROM fx_rate WHERE currency = 'EUR' RETURNING date::text AS date, rate_to_chf::text AS rate`,
      )
    ).rows;
    return async (later) => {
      await later.db.query(
        `INSERT INTO fx_rate (date, currency, rate_to_chf)
         SELECT kept.date::date, 'EUR', kept.rate::numeric
         FROM json_to_recordset($1::json) AS kept(date text, rate text)
         ON CONFLICT DO NOTHING`,
        [JSON.stringify(kept)],
      );
    };
  });
}
