CREATE TABLE erp_school.command (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace,
  request_id uuid NOT NULL, actor_id uuid NOT NULL REFERENCES erp_identity.account,
  payload_hash text NOT NULL, result jsonb NOT NULL,
  PRIMARY KEY(campus_id,request_id)
);
