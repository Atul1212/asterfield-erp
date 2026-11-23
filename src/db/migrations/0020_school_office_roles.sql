ALTER TABLE erp_identity.membership DROP CONSTRAINT membership_role_check,
  ADD CHECK(role IN ('registrar','faculty','accounts','parent','student','admissions','librarian','transport'));
ALTER TABLE erp_school.department DROP CONSTRAINT department_role_check,
  ADD CHECK(role IN ('registrar','faculty','accounts','parent','student','admissions','librarian','transport'));

INSERT INTO erp_school.department(campus_id,id,role,name)
  SELECT w.campus_id,d.role,d.role,CASE WHEN EXISTS(
    SELECT 1 FROM erp_school.department prior WHERE prior.campus_id=w.campus_id AND lower(prior.name)=lower(d.name)
  ) THEN d.name||' '||gen_random_uuid()::text ELSE d.name END FROM erp_school.workspace w
  CROSS JOIN (VALUES ('admissions','Admissions Desk'),('librarian','Library Desk'),('transport','Transport Desk')) d(role,name)
  ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION erp_school.create_default_departments() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO erp_school.department(campus_id,id,role,name) VALUES
    (NEW.campus_id,'registrar','registrar','School Administration'),
    (NEW.campus_id,'faculty','faculty','Teaching'),
    (NEW.campus_id,'accounts','accounts','Accounts'),
    (NEW.campus_id,'parent','parent','Parent Services'),
    (NEW.campus_id,'student','student','Student Access'),
    (NEW.campus_id,'admissions','admissions','Admissions Desk'),
    (NEW.campus_id,'librarian','librarian','Library Desk'),
    (NEW.campus_id,'transport','transport','Transport Desk');
  RETURN NEW;
END;
$$;

CREATE TABLE erp_school.enquiry_review (
  campus_id uuid NOT NULL, enquiry_id text NOT NULL, request_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES erp_identity.account, from_status text NOT NULL, to_status text NOT NULL,
  note text, reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(campus_id,request_id),
  FOREIGN KEY(campus_id,enquiry_id) REFERENCES erp_school.enquiry(campus_id,id),
  CHECK (to_status <> 'Closed' OR note IS NOT NULL)
);
