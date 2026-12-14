-- Up Migration

-- A Tranche is a part of a loan Account, no longer the Account itself (ADR-0043): one loan Account
-- may hold several Tranches of one Mortgage, each with its own id and amount borrowed (positive,
-- in minor units of the Account's Currency, owed from its start date). The Account keeps its own
-- opening balance and Transactions; a Tranche's balance is its amount borrowed less the Principal
-- repayments naming it. An Account holds Tranches of at most one Mortgage: the service enforces it.
--
-- A Refinancing within the same Account moves no money: the new Tranche names the one it replaces
-- and takes over its balance on its start date; the old one closes at zero then. A Tranche is
-- replaced at most once.
--
-- Existing Tranches each were a whole loan Account: each keeps its terms, and its amount borrowed
-- is what its Account's opening balance owed. Every link naming one moves to its new id.
ALTER TABLE "transaction" DROP CONSTRAINT transaction_tranche_id_fkey;
ALTER TABLE split_line DROP CONSTRAINT split_line_tranche_id_fkey;

ALTER TABLE tranche
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN amount_borrowed_minor bigint,
  ADD COLUMN replaces_tranche_id uuid;

UPDATE tranche tr SET amount_borrowed_minor = abs(a.opening_balance_minor)
  FROM account a WHERE a.id = tr.account_id;

ALTER TABLE tranche
  ALTER COLUMN amount_borrowed_minor SET NOT NULL,
  ADD CONSTRAINT tranche_amount_borrowed_check CHECK (amount_borrowed_minor >= 0),
  DROP CONSTRAINT tranche_pkey,
  ADD PRIMARY KEY (id);

ALTER TABLE tranche
  ADD CONSTRAINT tranche_replaces_fkey
    FOREIGN KEY (replaces_tranche_id) REFERENCES tranche (id) ON DELETE SET NULL,
  ADD CONSTRAINT tranche_replaced_once UNIQUE (replaces_tranche_id),
  ADD CONSTRAINT tranche_replaces_another CHECK (replaces_tranche_id <> id);

CREATE INDEX tranche_by_account ON tranche (account_id);

UPDATE "transaction" t SET tranche_id = tr.id FROM tranche tr WHERE tr.account_id = t.tranche_id;
UPDATE split_line sl SET tranche_id = tr.id FROM tranche tr WHERE tr.account_id = sl.tranche_id;

ALTER TABLE "transaction" ADD CONSTRAINT transaction_tranche_id_fkey
  FOREIGN KEY (tranche_id) REFERENCES tranche (id) ON DELETE SET NULL;
ALTER TABLE split_line ADD CONSTRAINT split_line_tranche_id_fkey
  FOREIGN KEY (tranche_id) REFERENCES tranche (id) ON DELETE SET NULL;

-- Down Migration

-- Back to one Tranche per loan Account: an Account keeps its earliest Tranche, and links naming
-- a later one name that one instead.
ALTER TABLE "transaction" DROP CONSTRAINT transaction_tranche_id_fkey;
ALTER TABLE split_line DROP CONSTRAINT split_line_tranche_id_fkey;

UPDATE "transaction" t SET tranche_id = tr.account_id FROM tranche tr WHERE tr.id = t.tranche_id;
UPDATE split_line sl SET tranche_id = tr.account_id FROM tranche tr WHERE tr.id = sl.tranche_id;

DELETE FROM tranche tr
 WHERE EXISTS (SELECT 1 FROM tranche o
                WHERE o.account_id = tr.account_id
                  AND (o.start_date, o.created_at, o.id) < (tr.start_date, tr.created_at, tr.id));

DROP INDEX tranche_by_account;
ALTER TABLE tranche DROP COLUMN replaces_tranche_id;
ALTER TABLE tranche
  DROP CONSTRAINT tranche_pkey,
  DROP COLUMN amount_borrowed_minor,
  DROP COLUMN id,
  ADD PRIMARY KEY (account_id);

ALTER TABLE "transaction" ADD CONSTRAINT transaction_tranche_id_fkey
  FOREIGN KEY (tranche_id) REFERENCES tranche (account_id) ON DELETE SET NULL;
ALTER TABLE split_line ADD CONSTRAINT split_line_tranche_id_fkey
  FOREIGN KEY (tranche_id) REFERENCES tranche (account_id) ON DELETE SET NULL;
