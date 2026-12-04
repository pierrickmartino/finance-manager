-- Up Migration

-- A website's logo (ADR-0026), fetched from the site by the app and kept: one row per host,
-- shared by every Bank and Payee with that website. A remembered failure has no image.
CREATE TABLE logo (
  host text PRIMARY KEY
    CONSTRAINT logo_host_check CHECK (host ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  image bytea,
  content_type text,
  fetched_at timestamptz NOT NULL,
  CONSTRAINT logo_image_check CHECK ((image IS NULL) = (content_type IS NULL))
);

-- Down Migration
DROP TABLE logo;
