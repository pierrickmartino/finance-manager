-- Up Migration

-- A life insurance contract of one Holder (ADR-0047), valued at its surrender value in the Base
-- currency (CHF) only. Tied to 3a it is Locked; otherwise it can be surrendered freely. Which one
-- is always said, so there is no default. A Holder it names can't be deleted.
CREATE TABLE life_policy (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT life_policy_name_not_blank CHECK (btrim(name) <> ''),
  holder_id uuid NOT NULL REFERENCES holder (id) ON DELETE RESTRICT,
  is_tied_to_3a boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX life_policy_holder_id_idx ON life_policy (holder_id);

-- What a Life policy would pay if surrendered on a date, never its insured sum, entered by hand in
-- CHF minor units. At most one per date; a last value of zero closes it. Deleted with its policy.
CREATE TABLE life_policy_value (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  life_policy_id uuid NOT NULL REFERENCES life_policy (id) ON DELETE CASCADE,
  date date NOT NULL,
  amount_minor bigint NOT NULL
    CONSTRAINT life_policy_value_amount_not_negative CHECK (amount_minor >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT life_policy_value_date_unique UNIQUE (life_policy_id, date)
);

-- Down Migration

DROP TABLE life_policy_value;
DROP TABLE life_policy;
