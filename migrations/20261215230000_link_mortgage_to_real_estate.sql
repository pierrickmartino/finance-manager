-- Up Migration

-- The one Real Estate a Mortgage is secured on (ADR-0045). Several Mortgages may name the same
-- one. Nullable only so the Mortgages created before it survive: creating a Mortgage requires
-- it, and a Mortgage naming none is an Attention item until linked. A Real Estate a Mortgage
-- names can't be deleted.
ALTER TABLE mortgage
  ADD COLUMN real_estate_id uuid REFERENCES real_estate (id) ON DELETE RESTRICT;

CREATE INDEX mortgage_real_estate_id_idx ON mortgage (real_estate_id);

-- Down Migration

ALTER TABLE mortgage DROP COLUMN real_estate_id;
