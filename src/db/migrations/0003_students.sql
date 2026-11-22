CREATE SCHEMA IF NOT EXISTS erp_students;

CREATE TABLE erp_students.application (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  application_no text NOT NULL,
  program_id uuid NOT NULL REFERENCES erp_academics.program(id),
  intake_year int NOT NULL,
  applicant_name text NOT NULL,
  email text NOT NULL,
  mobile text NOT NULL,
  category text NOT NULL CHECK (category IN ('GEN','OBC','SC','ST','EWS','Management')),
  qualifying_score numeric(6,2),
  merit_rank int,
  documents_verified boolean NOT NULL DEFAULT false,
  verified_by uuid REFERENCES erp_identity.account(id),
  status text NOT NULL CHECK (status IN ('Enquiry','Applied','UnderReview','Shortlisted','OfferSent','Enrolled','Declined','Withdrawn')),
  revision int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campus_id, application_no)
);

CREATE TABLE erp_students.student (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  account_id uuid UNIQUE REFERENCES erp_identity.account(id),
  application_id uuid UNIQUE REFERENCES erp_students.application(id),
  admission_no text NOT NULL,
  university_roll_no text,
  abc_id text, -- Academic Bank of Credits (UGC mandate)
  full_name text NOT NULL,
  email text NOT NULL,
  mobile text NOT NULL,
  guardian_name text NOT NULL,
  guardian_mobile text NOT NULL,
  program_id uuid NOT NULL REFERENCES erp_academics.program(id),
  batch_id uuid NOT NULL REFERENCES erp_academics.batch(id),
  current_section_id uuid REFERENCES erp_academics.section(id),
  current_semester int NOT NULL DEFAULT 1,
  cgpa numeric(4,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL CHECK (status IN ('Pending','Enrolled','Detained','Leave','Graduated','Withdrawn')),
  admission_date date NOT NULL,
  revision int NOT NULL DEFAULT 1,
  UNIQUE (campus_id, admission_no)
);

CREATE TABLE erp_students.course_registration (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES erp_students.student(id),
  offering_id uuid NOT NULL REFERENCES erp_academics.course_offering(id),
  term_id uuid NOT NULL REFERENCES erp_academics.academic_term(id),
  attempt_type text NOT NULL DEFAULT 'Regular' CHECK (attempt_type IN ('Regular','Backlog','Improvement')),
  status text NOT NULL CHECK (status IN ('Proposed','Registered','Waitlisted','Dropped','Rejected')),
  adviser_id uuid REFERENCES erp_identity.account(id),
  revision int NOT NULL DEFAULT 1,
  UNIQUE (student_id, offering_id)
);

CREATE TABLE erp_students.attendance_session (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scheduled_class_id uuid UNIQUE NOT NULL REFERENCES erp_academics.scheduled_class(id),
  offering_id uuid NOT NULL REFERENCES erp_academics.course_offering(id),
  session_date date NOT NULL,
  marked_by uuid NOT NULL REFERENCES erp_identity.account(id),
  status text NOT NULL CHECK (status IN ('Open','Marked','Locked')),
  locked_at timestamptz,
  revision int NOT NULL DEFAULT 1
);

CREATE TABLE erp_students.attendance_record (
  session_id uuid NOT NULL REFERENCES erp_students.attendance_session(id),
  student_id uuid NOT NULL REFERENCES erp_students.student(id),
  mark text NOT NULL CHECK (mark IN ('Present','Absent','Late','DutyLeave','MedicalLeave')),
  remarks text,
  PRIMARY KEY (session_id, student_id)
);

CREATE TABLE erp_students.exam_result (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid UNIQUE NOT NULL REFERENCES erp_students.course_registration(id),
  student_id uuid NOT NULL REFERENCES erp_students.student(id),
  offering_id uuid NOT NULL REFERENCES erp_academics.course_offering(id),
  internal_score numeric(5,2) NOT NULL DEFAULT 0,
  external_score numeric(5,2) NOT NULL DEFAULT 0,
  total_score numeric(5,2) GENERATED ALWAYS AS (internal_score + external_score) STORED,
  grade_letter text, -- O, A+, A, B+, B, C, P, F, AB
  grade_point numeric(4,2),
  status text NOT NULL CHECK (status IN ('Planned','Graded','Moderated','Published','Withheld')),
  revision int NOT NULL DEFAULT 1
);
