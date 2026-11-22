CREATE SCHEMA IF NOT EXISTS erp_academics;

CREATE TABLE erp_academics.department (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  code text NOT NULL, -- e.g. CSE, ME, BBA
  name text NOT NULL,
  hod_employee_id uuid,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (campus_id, code)
);

CREATE TABLE erp_academics.program (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  department_id uuid NOT NULL REFERENCES erp_academics.department(id),
  code text NOT NULL, -- e.g. BTECH-CSE
  name text NOT NULL,
  degree_level text NOT NULL CHECK (degree_level IN ('UG','PG','Diploma','PhD')),
  duration_semesters int NOT NULL CHECK (duration_semesters > 0),
  total_credits_required numeric(5,2) NOT NULL,
  UNIQUE (campus_id, code)
);

CREATE TABLE erp_academics.batch (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES erp_academics.program(id),
  code text NOT NULL, -- e.g. 2026-2030
  admission_year int NOT NULL,
  current_semester int NOT NULL DEFAULT 1,
  status text NOT NULL CHECK (status IN ('Active','Graduated','Archived')),
  UNIQUE (program_id, code)
);

CREATE TABLE erp_academics.academic_term (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  code text NOT NULL, -- e.g. 2026-27-ODD
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  registration_open boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('Draft','Active','Closed')),
  UNIQUE (campus_id, code),
  CHECK (end_date > start_date)
);

CREATE TABLE erp_academics.section (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES erp_academics.batch(id),
  term_id uuid NOT NULL REFERENCES erp_academics.academic_term(id),
  name text NOT NULL, -- e.g. Sec-A
  max_strength int NOT NULL DEFAULT 60,
  class_advisor_id uuid,
  UNIQUE (batch_id, term_id, name)
);

CREATE TABLE erp_academics.course (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES erp_academics.department(id),
  code text NOT NULL, -- e.g. CS301
  title text NOT NULL,
  course_type text NOT NULL CHECK (course_type IN ('Theory','Lab','Project','Elective','Audit')),
  credits numeric(4,2) NOT NULL CHECK (credits >= 0),
  max_internal_marks int NOT NULL DEFAULT 30,
  max_external_marks int NOT NULL DEFAULT 70,
  min_passing_marks int NOT NULL DEFAULT 40,
  syllabus_version text NOT NULL DEFAULT 'v1',
  status text NOT NULL CHECK (status IN ('Draft','Approved','Active','Superseded')),
  UNIQUE (department_id, code, syllabus_version)
);

-- Links Course + Term + Section + Primary Faculty (Solves flat course limitation)
CREATE TABLE erp_academics.course_offering (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  term_id uuid NOT NULL REFERENCES erp_academics.academic_term(id),
  course_id uuid NOT NULL REFERENCES erp_academics.course(id),
  section_id uuid REFERENCES erp_academics.section(id), -- NULL for open electives
  faculty_employee_id uuid NOT NULL,
  seat_limit int NOT NULL CHECK (seat_limit > 0),
  enrolled_count int NOT NULL DEFAULT 0 CHECK (enrolled_count >= 0 AND enrolled_count <= seat_limit),
  status text NOT NULL CHECK (status IN ('Draft','Open','Closed','Completed')),
  revision int NOT NULL DEFAULT 1
);

CREATE TABLE erp_academics.room (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  code text NOT NULL,
  room_type text NOT NULL CHECK (room_type IN ('Classroom','Lab','Auditorium','SeminarHall')),
  capacity int NOT NULL CHECK (capacity > 0),
  active boolean NOT NULL DEFAULT true,
  UNIQUE (campus_id, code)
);

CREATE TABLE erp_academics.scheduled_class (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  offering_id uuid NOT NULL REFERENCES erp_academics.course_offering(id),
  room_id uuid NOT NULL REFERENCES erp_academics.room(id),
  faculty_employee_id uuid NOT NULL, -- Can differ from primary faculty if proxy/substitute assigned
  is_substitute boolean NOT NULL DEFAULT false,
  class_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL CHECK (status IN ('Scheduled','Completed','Cancelled')),
  revision int NOT NULL DEFAULT 1,
  CHECK (end_time > start_time)
);
CREATE INDEX idx_schedule_room_time ON erp_academics.scheduled_class (room_id, class_date, start_time, end_time) WHERE status <> 'Cancelled';
CREATE INDEX idx_schedule_faculty_time ON erp_academics.scheduled_class (faculty_employee_id, class_date, start_time, end_time) WHERE status <> 'Cancelled';
