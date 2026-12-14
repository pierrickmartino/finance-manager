-- Up Migration

-- Mortgage interest (GLOSSARY: Borrowing): a Transaction, or one Split line, under an Expense
-- Category that also names the Tranche it pays interest for. The link is stored with the
-- classification. Only a line in an Expense Category may name a Tranche, in the Tranche's
-- Currency: the service enforces it, and the Mortgage reads only such lines as interest, so a
-- Category changed or cleared later never leaves a stray cost behind. A Tranche that stops being
-- one drops its links.
ALTER TABLE "transaction"
  ADD COLUMN tranche_id uuid REFERENCES tranche (account_id) ON DELETE SET NULL;

ALTER TABLE split_line
  ADD COLUMN tranche_id uuid REFERENCES tranche (account_id) ON DELETE SET NULL;

CREATE INDEX transaction_by_tranche ON "transaction" (tranche_id) WHERE tranche_id IS NOT NULL;
CREATE INDEX split_line_by_tranche ON split_line (tranche_id) WHERE tranche_id IS NOT NULL;

-- Down Migration

DROP INDEX split_line_by_tranche;
DROP INDEX transaction_by_tranche;
ALTER TABLE split_line DROP COLUMN tranche_id;
ALTER TABLE "transaction" DROP COLUMN tranche_id;
