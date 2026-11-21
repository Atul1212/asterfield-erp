CREATE SCHEMA IF NOT EXISTS erp_operations;
CREATE TABLE IF NOT EXISTS erp_operations.workspace (
  institution uuid NOT NULL, campus uuid NOT NULL,
  PRIMARY KEY(institution,campus),
  FOREIGN KEY(institution,campus) REFERENCES erp_identity.campus(institution_id,id)
);
CREATE TABLE IF NOT EXISTS erp_operations.entry (
  institution uuid NOT NULL, campus uuid NOT NULL, id text NOT NULL,
  module text NOT NULL CHECK(module ~ '^(0[1-9]|1[0-9]|2[0-3])$'),
  kind text NOT NULL CHECK(kind IN ('record','work','document')), payload jsonb NOT NULL,
  sequence_id bigint GENERATED ALWAYS AS IDENTITY,
  PRIMARY KEY(institution,campus,id),
  FOREIGN KEY(institution,campus) REFERENCES erp_operations.workspace
);
CREATE TABLE IF NOT EXISTS erp_operations.command (
  institution uuid NOT NULL, campus uuid NOT NULL, request_id uuid NOT NULL,
  actor uuid NOT NULL REFERENCES erp_identity.account, module text NOT NULL,
  digest text NOT NULL,result jsonb NOT NULL,
  PRIMARY KEY(institution,campus,request_id), FOREIGN KEY(institution,campus) REFERENCES erp_operations.workspace
);
CREATE TABLE IF NOT EXISTS erp_operations.history (
  institution uuid NOT NULL, campus uuid NOT NULL, record_id text NOT NULL, module text NOT NULL,
  actor uuid NOT NULL REFERENCES erp_identity.account, at timestamptz NOT NULL DEFAULT now(),payload jsonb NOT NULL,
  sequence_id bigint GENERATED ALWAYS AS IDENTITY,
  FOREIGN KEY(institution,campus,record_id) REFERENCES erp_operations.entry(institution,campus,id)
);
CREATE INDEX IF NOT EXISTS history_lookup ON erp_operations.history(institution,campus,module,record_id,sequence_id);
-- Explicit grants for this demo workspace are independent from institutional roles.
CREATE TABLE IF NOT EXISTS erp_operations.operator (
  institution uuid NOT NULL, campus uuid NOT NULL, account_id uuid NOT NULL REFERENCES erp_identity.account,
  PRIMARY KEY(institution,campus,account_id),
  FOREIGN KEY(institution,campus) REFERENCES erp_operations.workspace
);
