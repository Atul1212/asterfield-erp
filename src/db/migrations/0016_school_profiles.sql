ALTER TABLE erp_school.student ADD COLUMN admission_details jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK(jsonb_typeof(admission_details)='object');
ALTER TABLE erp_school.department_module DROP CONSTRAINT department_module_module_check,
  ADD CHECK(module IN ('classes','attendance','assessments','admissions','student-records','fees','access-links','faculty-records'));

CREATE TABLE erp_school.faculty_profile (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace,
  id text NOT NULL,
  account_id uuid REFERENCES erp_identity.account,
  employee_code text NOT NULL,
  name text NOT NULL,
  work_email text NOT NULL,
  mobile text NOT NULL,
  designation text NOT NULL,
  department text NOT NULL,
  joined_on date NOT NULL,
  employment_type text NOT NULL CHECK(employment_type IN ('Permanent','Probation','Contract','Part time','Visiting')),
  status text NOT NULL CHECK(status IN ('Active','On leave','Separated')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object'),
  revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(campus_id,id),
  UNIQUE(campus_id,account_id)
);
CREATE UNIQUE INDEX school_faculty_code ON erp_school.faculty_profile(campus_id,lower(employee_code));
