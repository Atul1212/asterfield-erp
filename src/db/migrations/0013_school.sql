CREATE SCHEMA erp_school;
ALTER TABLE erp_identity.membership DROP CONSTRAINT membership_role_check,
  ADD CHECK(role IN ('registrar','student','faculty','accounts','parent'));

CREATE TABLE erp_school.workspace (
  campus_id uuid PRIMARY KEY REFERENCES erp_identity.campus(id),
  batch_id uuid,
  FOREIGN KEY(campus_id,batch_id) REFERENCES erp_cutover.import_batch(campus_id,id)
);
CREATE TABLE erp_school.section (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace,
  id text NOT NULL, year text NOT NULL CHECK(year ~ '^20[0-9]{2}-[0-9]{2}$'),
  grade text NOT NULL CHECK(grade IN ('PG','NUR','LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12')),
  code text NOT NULL, PRIMARY KEY(campus_id,id), UNIQUE(campus_id,year,grade,code), UNIQUE(campus_id,id,year)
);
CREATE TABLE erp_school.enquiry (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace,
  id text NOT NULL, name text NOT NULL,email text NOT NULL, grade text NOT NULL,
  message text NOT NULL, status text NOT NULL CHECK(status IN ('New','Reviewing','Contacted','Closed')),
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(campus_id,id)
);
CREATE TABLE erp_school.student (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace,id text NOT NULL,
  name text NOT NULL,email text NOT NULL,mobile text NOT NULL,status text NOT NULL CHECK(status IN ('Pending','Enrolled','Leave','Withdrawn','Graduated')),
  admission_date date,guardian_name text NOT NULL DEFAULT '',guardian_mobile text NOT NULL DEFAULT '',
  admission_reference text, revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,admission_reference),
  FOREIGN KEY(campus_id,admission_reference) REFERENCES erp_school.enquiry(campus_id,id)
);
CREATE TABLE erp_school.enrolment (
  campus_id uuid NOT NULL,student_id text NOT NULL,year text NOT NULL,section_id text NOT NULL,
  roll integer NOT NULL CHECK(roll BETWEEN 1 AND 9999),
  PRIMARY KEY(campus_id,student_id,year), UNIQUE(campus_id,section_id,roll),
  FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student,
  FOREIGN KEY(campus_id,section_id,year) REFERENCES erp_school.section(campus_id,id,year)
);
CREATE TABLE erp_school.teacher_section (
  campus_id uuid NOT NULL, section_id text NOT NULL,account_id uuid NOT NULL REFERENCES erp_identity.account,
  PRIMARY KEY(campus_id,section_id,account_id), FOREIGN KEY(campus_id,section_id) REFERENCES erp_school.section
);
CREATE TABLE erp_school.parent_child (
  campus_id uuid NOT NULL, student_id text NOT NULL,account_id uuid NOT NULL REFERENCES erp_identity.account,
  PRIMARY KEY(campus_id,student_id,account_id), FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student
);
CREATE TABLE erp_school.subject (
  campus_id uuid NOT NULL,section_id text NOT NULL,id text NOT NULL, code text NOT NULL, title text NOT NULL,
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,section_id,code), FOREIGN KEY(campus_id,section_id) REFERENCES erp_school.section
);
CREATE TABLE erp_school.period (
  campus_id uuid NOT NULL,subject_id text NOT NULL,id text NOT NULL,day integer NOT NULL CHECK(day BETWEEN 1 AND 7),
  starts time NOT NULL,ends time NOT NULL CHECK(starts<ends),teacher text NOT NULL,room text NOT NULL,
  PRIMARY KEY(campus_id,id), FOREIGN KEY(campus_id,subject_id) REFERENCES erp_school.subject
);
CREATE TABLE erp_school.assessment (
  campus_id uuid NOT NULL,subject_id text NOT NULL,id text NOT NULL,term text NOT NULL,title text NOT NULL,
  maximum integer NOT NULL CHECK(maximum>0),
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,subject_id,term,title), FOREIGN KEY(campus_id,subject_id) REFERENCES erp_school.subject
);
CREATE TABLE erp_school.mark (
  campus_id uuid NOT NULL,assessment_id text NOT NULL,student_id text NOT NULL,score integer NOT NULL CHECK(score>=0),
  PRIMARY KEY(campus_id,assessment_id,student_id),
  FOREIGN KEY(campus_id,assessment_id) REFERENCES erp_school.assessment, FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student
);
CREATE TABLE erp_school.attendance (
  campus_id uuid NOT NULL,section_id text NOT NULL,day date NOT NULL,student_id text NOT NULL,
  mark text NOT NULL CHECK(mark IN ('Present','Absent','Late','Excused')),roll integer NOT NULL CHECK(roll>0),
  PRIMARY KEY(campus_id,section_id,day,student_id),
  FOREIGN KEY(campus_id,section_id) REFERENCES erp_school.section, FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student
);
CREATE TABLE erp_school.invoice (
  campus_id uuid NOT NULL,id text NOT NULL, student_id text NOT NULL,title text NOT NULL,due_on date NOT NULL,
  PRIMARY KEY(campus_id,id), FOREIGN KEY(campus_id,student_id) REFERENCES erp_school.student
);
CREATE TABLE erp_school.invoice_line (
  campus_id uuid NOT NULL,invoice_id text NOT NULL,id text NOT NULL,kind text NOT NULL CHECK(kind IN ('charge','credit')),
  category text,label text NOT NULL,amount_paise bigint NOT NULL CHECK(amount_paise>0),
  PRIMARY KEY(campus_id,invoice_id,kind,id), FOREIGN KEY(campus_id,invoice_id) REFERENCES erp_school.invoice
);
CREATE TABLE erp_school.payment (
  campus_id uuid NOT NULL,invoice_id text NOT NULL,id text NOT NULL,
  amount_paise bigint NOT NULL CHECK(amount_paise>0),method text NOT NULL,reference text NOT NULL,paid_on date NOT NULL,
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,method,reference), FOREIGN KEY(campus_id,invoice_id) REFERENCES erp_school.invoice
);
CREATE TABLE erp_school.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,campus_id uuid NOT NULL REFERENCES erp_school.workspace,
  actor_id uuid NOT NULL REFERENCES erp_identity.account, action text NOT NULL, target text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX teacher_sections_by_account ON erp_school.teacher_section(campus_id,account_id);
CREATE INDEX parent_children_by_account ON erp_school.parent_child(campus_id,account_id);
CREATE INDEX school_enrolment_by_section ON erp_school.enrolment(campus_id,section_id);
CREATE INDEX school_attendance_by_student ON erp_school.attendance(campus_id,student_id,day);
