-- A mapping is created only after an operator has selected and verified its target.
CREATE TABLE erp_cutover.entity_kind (
  code text PRIMARY KEY,
  target_table regclass NOT NULL
);
INSERT INTO erp_cutover.entity_kind VALUES
  ('campus','erp_identity.campus'),('department','erp_academics.department'),
  ('program','erp_academics.program'),('batch','erp_academics.batch'),
  ('term','erp_academics.academic_term'),('application','erp_students.application'),
  ('student','erp_students.student'),('offering','erp_academics.course_offering'),
  ('invoice','erp_finance.invoice'),('receipt','erp_finance.receipt');

CREATE TABLE erp_cutover.entity_map (
  batch_id uuid NOT NULL,
  source_table text NOT NULL,
  source_key text NOT NULL,
  kind text NOT NULL REFERENCES erp_cutover.entity_kind(code),
  target_id uuid NOT NULL,
  linked_by uuid NOT NULL REFERENCES erp_identity.account(id),
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (batch_id,source_table,source_key,kind),
  FOREIGN KEY (batch_id,source_table,source_key)
    REFERENCES erp_cutover.source_row(batch_id,source_table,source_key)
);

CREATE FUNCTION erp_cutover.check_mapping_scope() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  scope_id uuid;
  target regclass;
  matches boolean;
BEGIN
  SELECT campus_id INTO STRICT scope_id FROM erp_cutover.import_batch WHERE id=NEW.batch_id;
  SELECT target_table INTO STRICT target FROM erp_cutover.entity_kind WHERE code=NEW.kind;
  IF NEW.kind='campus' THEN
    SELECT EXISTS(SELECT 1 FROM erp_identity.campus WHERE id=NEW.target_id AND id=scope_id) INTO matches;
  ELSE
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE id=$1 AND campus_id=$2)',target)
      INTO matches USING NEW.target_id,scope_id;
  END IF;
  IF NOT matches THEN
    RAISE EXCEPTION 'Mapping target is absent or outside the staged campus' USING ERRCODE='23503';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER verify_mapping_scope BEFORE INSERT OR UPDATE ON erp_cutover.entity_map
  FOR EACH ROW EXECUTE FUNCTION erp_cutover.check_mapping_scope();
