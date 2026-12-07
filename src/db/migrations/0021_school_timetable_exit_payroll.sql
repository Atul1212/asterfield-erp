CREATE TABLE erp_school.room (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace, id text NOT NULL,
  code text NOT NULL, name text NOT NULL,
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,code)
);
ALTER TABLE erp_school.period ADD COLUMN faculty_id text, ADD COLUMN room_id text,
  ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  ADD FOREIGN KEY(campus_id,faculty_id) REFERENCES erp_school.faculty_profile(campus_id,id),
  ADD FOREIGN KEY(campus_id,room_id) REFERENCES erp_school.room(campus_id,id),
  ADD CHECK((faculty_id IS NULL) = (room_id IS NULL));

CREATE TABLE erp_school.student_exit (
  campus_id uuid NOT NULL, student_id text NOT NULL, section_id text NOT NULL,
  outcome text NOT NULL CHECK(outcome IN ('Withdrawn','Graduated')),
  effective_on date NOT NULL, reason text NOT NULL,
  approved_by uuid NOT NULL REFERENCES erp_identity.account,
  approved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(campus_id,student_id),
  FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student(campus_id,id),
  FOREIGN KEY(campus_id,section_id) REFERENCES erp_school.section(campus_id,id)
);

ALTER TABLE erp_identity.membership DROP CONSTRAINT membership_role_check,
  ADD CHECK(role IN ('registrar','faculty','accounts','parent','student','admissions','librarian','transport','payroll'));
ALTER TABLE erp_school.department DROP CONSTRAINT department_role_check,
  ADD CHECK(role IN ('registrar','faculty','accounts','parent','student','admissions','librarian','transport','payroll'));
ALTER TABLE erp_school.department_module DROP CONSTRAINT department_module_module_check,
  ADD CHECK(module IN ('classes','attendance','assessments','admissions','student-records','fees','access-links',
    'faculty-records','library','transport','reports','documents','payroll'));
INSERT INTO erp_school.department(campus_id,id,role,name)
  SELECT w.campus_id,'payroll','payroll',CASE WHEN EXISTS(
    SELECT 1 FROM erp_school.department d WHERE d.campus_id=w.campus_id AND lower(d.name)='payroll desk'
  ) THEN 'Payroll Desk '||gen_random_uuid()::text ELSE 'Payroll Desk' END FROM erp_school.workspace w;
CREATE FUNCTION erp_school.create_payroll_department() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO erp_school.department VALUES(NEW.campus_id,'payroll','payroll','Payroll Desk');
  RETURN NEW;
END;
$$;
CREATE TRIGGER school_workspace_payroll_department AFTER INSERT ON erp_school.workspace
FOR EACH ROW EXECUTE FUNCTION erp_school.create_payroll_department();

CREATE TABLE erp_school.payroll (
  campus_id uuid NOT NULL, id text NOT NULL, faculty_id text NOT NULL,
  pay_month date NOT NULL CHECK(EXTRACT(DAY FROM pay_month)=1),
  employee_name text NOT NULL, employee_code text NOT NULL,
  basic_paise bigint NOT NULL CHECK(basic_paise>0),
  allowance_paise bigint NOT NULL CHECK(allowance_paise>=0),
  deduction_paise bigint NOT NULL CHECK(deduction_paise>=0),
  net_paise bigint GENERATED ALWAYS AS (basic_paise+allowance_paise-deduction_paise) STORED CHECK(net_paise>0),
  memo text NOT NULL, revision int NOT NULL DEFAULT 1 CHECK(revision>0),
  prepared_by uuid NOT NULL REFERENCES erp_identity.account,
  approved_by uuid REFERENCES erp_identity.account, approved_at timestamptz,
  paid_by uuid REFERENCES erp_identity.account, paid_on date, payment_ref text,
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,faculty_id,pay_month), UNIQUE(campus_id,payment_ref),
  FOREIGN KEY(campus_id,faculty_id) REFERENCES erp_school.faculty_profile(campus_id,id),
  CHECK((approved_by IS NULL) = (approved_at IS NULL)),
  CHECK(approved_by IS NULL OR approved_by<>prepared_by),
  CHECK((paid_by IS NULL) = (paid_on IS NULL) AND (paid_by IS NULL) = (payment_ref IS NULL)),
  CHECK(paid_by IS NULL OR (approved_by IS NOT NULL AND paid_by<>approved_by AND paid_by<>prepared_by))
);
