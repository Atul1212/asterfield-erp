CREATE SCHEMA IF NOT EXISTS erp_core;

CREATE TABLE erp_core.idempotency_command (
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  request_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES erp_identity.account(id),
  endpoint text NOT NULL,
  payload_hash text NOT NULL,
  response_status int NOT NULL,
  response_body jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campus_id, request_id)
);

CREATE TABLE erp_core.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campus_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  module text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL,
  before_state jsonb,
  after_state jsonb NOT NULL,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Transactional Outbox for Emails, WhatsApp/SMS, PDF Generation & Accreditation Exports
CREATE TABLE erp_core.outbox_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL,
  topic text NOT NULL, -- e.g. FEE_RECEIPT_ISSUED, STUDENT_ABSENT_ALERT, HALL_TICKET_READY
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Processing','Delivered','Failed')),
  attempts int NOT NULL DEFAULT 0,
  next_retry_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_outbox_pending ON erp_core.outbox_event (status, next_retry_at) WHERE status IN ('Pending','Failed');
