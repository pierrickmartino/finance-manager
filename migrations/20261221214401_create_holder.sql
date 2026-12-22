-- Up Migration

-- The person a 3a Account belongs to, by name (ADR-0048). A label, not a login: it grants no
-- access and filters nothing.
CREATE TABLE holder (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT holder_name_not_blank CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX holder_name_unique ON holder (lower(name));

-- A 3a Account's Holder; no other kind of Account has one. Nullable, so existing Accounts keep
-- working without one. A Holder an Account names can't be deleted.
ALTER TABLE account
  ADD COLUMN holder_id uuid REFERENCES holder (id) ON DELETE RESTRICT,
  ADD CONSTRAINT account_holder_only_3a CHECK (holder_id IS NULL OR kind = '3a');

CREATE INDEX account_holder_id_idx ON account (holder_id);

-- Down Migration

ALTER TABLE account DROP COLUMN holder_id;
DROP TABLE holder;
