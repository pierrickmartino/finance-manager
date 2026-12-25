-- Up Migration

-- A heading of the Tax file, named by the user (GLOSSARY: Tax group). None is seeded: the app
-- never suggests what is deductible.
CREATE TABLE tax_group (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT tax_group_name_not_blank CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX tax_group_name_unique ON tax_group (lower(name));

-- The Tax group a Category is marked with, for every Tax year. One column, so a Category carries
-- at most one and no amount counts twice. The service clears the marks itself when a Tax group is
-- deleted, to record them in the History; the foreign key backs this up.
ALTER TABLE category
  ADD COLUMN tax_group_id uuid REFERENCES tax_group (id) ON DELETE SET NULL;

CREATE INDEX category_tax_group_id_idx ON category (tax_group_id);

-- Down Migration

ALTER TABLE category DROP COLUMN tax_group_id;
DROP TABLE tax_group;
