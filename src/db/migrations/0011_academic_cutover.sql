ALTER TABLE erp_students.normalized_register ADD COLUMN academics boolean NOT NULL DEFAULT false;
ALTER TABLE erp_students.application DROP CONSTRAINT application_status_check,
  ADD CHECK(status IN ('Enquiry','Applied','UnderReview','Shortlisted','OfferSent','Enrolled','Declined','Withdrawn','Closed'));
ALTER TABLE erp_academics.course ADD COLUMN legacy_id text, ADD COLUMN semester integer,
  ADD UNIQUE(campus_id,legacy_id), ADD CHECK(semester IS NULL OR semester>0);
ALTER TABLE erp_students.course_registration ADD COLUMN legacy_id text, ADD UNIQUE(campus_id,legacy_id);
ALTER TABLE erp_academics.scheduled_class ADD COLUMN legacy_id text, ADD UNIQUE(campus_id,legacy_id), ADD UNIQUE(campus_id,id);
ALTER TABLE erp_students.attendance_session ADD COLUMN legacy_id text, ADD COLUMN title text;
ALTER TABLE erp_students.attendance_session ADD COLUMN campus_id uuid;
UPDATE erp_students.attendance_session a SET campus_id=s.campus_id FROM erp_academics.scheduled_class s WHERE s.id=a.scheduled_class_id;
ALTER TABLE erp_students.attendance_session ALTER COLUMN campus_id SET NOT NULL,
  ADD UNIQUE(campus_id,legacy_id),
  ADD FOREIGN KEY(campus_id,scheduled_class_id) REFERENCES erp_academics.scheduled_class(campus_id,id),
  ADD FOREIGN KEY(campus_id,offering_id) REFERENCES erp_academics.course_offering(campus_id,id);
ALTER TABLE erp_students.attendance_session ADD UNIQUE(id,campus_id);
ALTER TABLE erp_students.attendance_record ADD COLUMN campus_id uuid;
UPDATE erp_students.attendance_record r SET campus_id=a.campus_id FROM erp_students.attendance_session a WHERE a.id=r.session_id;
ALTER TABLE erp_students.attendance_record ALTER COLUMN campus_id SET NOT NULL,
  ADD FOREIGN KEY(session_id,campus_id) REFERENCES erp_students.attendance_session(id,campus_id),
  ADD FOREIGN KEY(campus_id,student_id) REFERENCES erp_students.student(campus_id,id);
INSERT INTO erp_cutover.entity_kind VALUES ('course','erp_academics.course'),
  ('registration','erp_students.course_registration'),('class','erp_academics.scheduled_class'),
  ('attendance','erp_students.attendance_session');
ALTER TABLE erp_finance.invoice DROP CONSTRAINT invoice_total_charges_paise_check,
  ADD CHECK(total_charges_paise>=0);
CREATE TABLE erp_finance.imported_invoice_line (
  campus_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  legacy_id text NOT NULL,
  kind text NOT NULL CHECK(kind IN ('charge','credit')),
  category text,
  label text NOT NULL,
  amount_paise bigint NOT NULL CHECK(amount_paise>0),
  PRIMARY KEY(campus_id,invoice_id,kind,legacy_id),
  FOREIGN KEY(campus_id,invoice_id) REFERENCES erp_finance.invoice(campus_id,id)
);
