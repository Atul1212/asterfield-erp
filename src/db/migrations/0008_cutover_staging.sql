CREATE SCHEMA erp_cutover;
CREATE TABLE erp_cutover.import_batch (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  source_digest text NOT NULL CHECK (source_digest ~ '^[0-9a-f]{64}$'),
  summary jsonb NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campus_id,source_digest)
);

CREATE TABLE erp_cutover.source_row (
  batch_id uuid NOT NULL REFERENCES erp_cutover.import_batch(id),
  source_table text NOT NULL,
  source_key text NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY (batch_id,source_table,source_key)
);
-- Grant access explicitly to the migration operator. The ERP web role needs no access.
REVOKE ALL ON SCHEMA erp_cutover FROM PUBLIC;
