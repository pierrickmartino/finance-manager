import type pg from 'pg';

/**
 * Forgets the stored logo (or remembered failure) of each of these hosts that no Bank or Payee
 * has as its website any more, so the app keeps no logos of sites the household no longer uses.
 *
 * Where it happens: every write that can leave a host unused (a Bank's or Payee's website
 * changed or cleared, a Payee merged or deleted) calls this with the host it gave up, inside its
 * own database transaction, after the change. That is the simplest point that guarantees it: the
 * cleanup commits or rolls back with the change, and no reader has to sweep. A host another Bank
 * or Payee still uses keeps its logo.
 */
export async function forgetUnusedLogos(
  tx: pg.PoolClient,
  hosts: readonly (string | null)[],
): Promise<void> {
  const candidates = hosts.filter((host): host is string => host !== null);
  if (candidates.length === 0) return;
  await tx.query(
    `DELETE FROM logo
     WHERE host = ANY($1::text[])
       AND NOT EXISTS (SELECT 1 FROM bank WHERE bank.website = logo.host)
       AND NOT EXISTS (SELECT 1 FROM payee WHERE payee.website = logo.host)`,
    [candidates],
  );
}
