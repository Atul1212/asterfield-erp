CREATE TABLE erp_school.student_account (
  campus_id uuid NOT NULL, student_id text NOT NULL,
  account_id uuid NOT NULL REFERENCES erp_identity.account,
  PRIMARY KEY(campus_id,student_id), UNIQUE(campus_id,account_id),
  FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student(campus_id,id)
);
ALTER TABLE erp_school.department DROP CONSTRAINT department_role_check,
  ADD CHECK(role IN ('registrar','faculty','accounts','parent','student'));
INSERT INTO erp_school.department(campus_id,id,role,name)
  SELECT campus_id,'student','student','Student Access' FROM erp_school.workspace;

CREATE OR REPLACE FUNCTION erp_school.create_default_departments() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO erp_school.department(campus_id,id,role,name) VALUES
    (NEW.campus_id,'registrar','registrar','School Administration'),
    (NEW.campus_id,'faculty','faculty','Teaching'),
    (NEW.campus_id,'accounts','accounts','Accounts'),
    (NEW.campus_id,'parent','parent','Parent Services'),
    (NEW.campus_id,'student','student','Student Access');
  RETURN NEW;
END;
$$;

CREATE TABLE erp_school.attendance_revision (
  campus_id uuid NOT NULL, section_id text NOT NULL, day date NOT NULL,
  revision int NOT NULL CHECK (revision >= 1),
  PRIMARY KEY(campus_id,section_id,day),
  FOREIGN KEY(campus_id,section_id) REFERENCES erp_school.section(campus_id,id)
);
CREATE TABLE erp_school.attendance_correction (
  campus_id uuid NOT NULL, section_id text NOT NULL, day date NOT NULL,
  revision int NOT NULL CHECK (revision >= 2),
  actor_id uuid NOT NULL REFERENCES erp_identity.account, reason text NOT NULL,
  changes jsonb NOT NULL, corrected_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(campus_id,section_id,day,revision),
  FOREIGN KEY(campus_id,section_id,day) REFERENCES erp_school.attendance_revision
);
INSERT INTO erp_school.attendance_revision
  SELECT DISTINCT campus_id,section_id,day,1 FROM erp_school.attendance;

ALTER TABLE erp_school.assessment ADD COLUMN held_on date, ADD COLUMN published_at timestamptz;
UPDATE erp_school.assessment a SET published_at=now()
  WHERE EXISTS(SELECT 1 FROM erp_school.mark m WHERE m.campus_id=a.campus_id AND m.assessment_id=a.id);
CREATE TABLE erp_school.result_review (
  campus_id uuid NOT NULL, assessment_id text NOT NULL, request_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES erp_identity.account, reason text NOT NULL,
  action text NOT NULL CHECK(action IN ('publish-assessment','reopen-assessment')),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(campus_id,request_id),
  FOREIGN KEY(campus_id,assessment_id) REFERENCES erp_school.assessment(campus_id,id)
);
