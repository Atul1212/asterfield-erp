CREATE SCHEMA IF NOT EXISTS erp_identity;
CREATE TABLE IF NOT EXISTS erp_identity.institution (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0)
);
CREATE TABLE IF NOT EXISTS erp_identity.campus (
  institution_id uuid NOT NULL REFERENCES erp_identity.institution,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  PRIMARY KEY (institution_id, id)
);
CREATE TABLE IF NOT EXISTS erp_identity.account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer text NOT NULL,
  subject text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (issuer, subject)
);
CREATE TABLE IF NOT EXISTS erp_identity.membership (
  account_id uuid NOT NULL REFERENCES erp_identity.account,
  institution_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('registrar','student','faculty','accounts')),
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (account_id, institution_id, campus_id, role),
  FOREIGN KEY (institution_id, campus_id) REFERENCES erp_identity.campus
);
CREATE TABLE IF NOT EXISTS erp_identity.login_attempt (
  digest text PRIMARY KEY,
  state text NOT NULL,
  nonce text NOT NULL,
  verifier text NOT NULL,
  expiry timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS erp_identity.session (
  digest text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES erp_identity.account,
  expiry timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempt_expiry ON erp_identity.login_attempt (expiry);
CREATE INDEX IF NOT EXISTS session_expiry ON erp_identity.session (expiry);
CREATE TABLE IF NOT EXISTS erp_identity.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES erp_identity.account,
  action text NOT NULL CHECK (action IN ('login','logout')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE erp_identity.campus ADD CONSTRAINT campus_global_id UNIQUE (id);
