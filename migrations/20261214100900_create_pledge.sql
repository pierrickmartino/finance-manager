-- Up Migration

-- A Pledged 3a: a whole 3a Account pledged to one Mortgage, its balance set aside to pay the
-- debt down later. The Account is the key, so a 3a is pledged to at most one Mortgage; that it
-- is a 3a is checked by the service. Pledging moves no money and leaves Net worth as it is: it
-- only lets the Mortgage count the 3a's balance in its Net debt and the money moved into it as
-- Indirect amortisation.
CREATE TABLE pledge (
  account_id uuid PRIMARY KEY REFERENCES account (id) ON DELETE CASCADE,
  mortgage_id uuid NOT NULL REFERENCES mortgage (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pledge_by_mortgage ON pledge (mortgage_id);

-- Down Migration

DROP TABLE pledge;
