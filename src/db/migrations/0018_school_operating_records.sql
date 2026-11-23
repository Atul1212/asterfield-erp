ALTER TABLE erp_school.enrolment ADD COLUMN effective_on date;
ALTER TABLE erp_school.department_module DROP CONSTRAINT department_module_module_check,
  ADD CHECK(module IN ('classes','attendance','assessments','admissions','student-records','fees',
    'access-links','faculty-records','library','transport','reports','documents'));

CREATE TABLE erp_school.placement_approval (
  campus_id uuid NOT NULL, request_id uuid NOT NULL, student_id text NOT NULL,
  section_id text NOT NULL, action text NOT NULL CHECK (action IN ('transfer','promotion')),
  effective_on date NOT NULL, reason text NOT NULL, approved_by uuid NOT NULL REFERENCES erp_identity.account,
  approved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(campus_id,request_id),
  FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student(campus_id,id),
  FOREIGN KEY(campus_id,section_id) REFERENCES erp_school.section(campus_id,id)
);

CREATE TABLE erp_school.placement_history (
  campus_id uuid NOT NULL, student_id text NOT NULL, year text NOT NULL,
  section_id text NOT NULL, roll integer NOT NULL CHECK (roll BETWEEN 1 AND 9999),
  starts_on date NOT NULL, ends_before date NOT NULL CHECK (starts_on < ends_before),
  reason text NOT NULL, approved_by uuid NOT NULL REFERENCES erp_identity.account,
  PRIMARY KEY(campus_id,student_id,year,starts_on),
  FOREIGN KEY(campus_id,student_id,year) REFERENCES erp_school.enrolment(campus_id,student_id,year),
  FOREIGN KEY(campus_id,section_id,year) REFERENCES erp_school.section(campus_id,id,year)
);
CREATE INDEX school_placement_history_roster ON erp_school.placement_history(campus_id,section_id,starts_on,ends_before);

CREATE TABLE erp_school.student_service (
  campus_id uuid NOT NULL, id text NOT NULL, student_id text NOT NULL,
  service text NOT NULL CHECK (service IN ('library','transport')),
  reference text NOT NULL, label text NOT NULL, started_on date NOT NULL,
  due_on date CHECK (due_on >= started_on), closed_on date CHECK (closed_on >= started_on),
  PRIMARY KEY(campus_id,id),
  FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student(campus_id,id)
);
CREATE UNIQUE INDEX school_library_open_copy ON erp_school.student_service(campus_id,lower(reference))
  WHERE service='library' AND closed_on IS NULL;
CREATE UNIQUE INDEX school_transport_open_student ON erp_school.student_service(campus_id,student_id)
  WHERE service='transport' AND closed_on IS NULL;

CREATE TABLE erp_school.document (
  campus_id uuid NOT NULL, id text NOT NULL, student_id text, faculty_id text,
  label text NOT NULL, bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 8 AND 2097152),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((student_id IS NULL) <> (faculty_id IS NULL)),
  PRIMARY KEY(campus_id,id),
  FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student(campus_id,id),
  FOREIGN KEY(campus_id,faculty_id) REFERENCES erp_school.faculty_profile(campus_id,id)
);

CREATE TABLE erp_school.payment_reconciliation (
  campus_id uuid NOT NULL, payment_id text NOT NULL, statement_ref text NOT NULL,
  settled_on date NOT NULL, PRIMARY KEY(campus_id,payment_id), UNIQUE(campus_id,statement_ref),
  FOREIGN KEY(campus_id,payment_id) REFERENCES erp_school.payment(campus_id,id)
);
CREATE TABLE erp_school.payment_refund (
  campus_id uuid NOT NULL, id text NOT NULL, payment_id text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reference text NOT NULL, refunded_on date NOT NULL, reason text NOT NULL,
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,reference),
  FOREIGN KEY(campus_id,payment_id) REFERENCES erp_school.payment(campus_id,id)
);
