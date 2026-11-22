-- Inherited campus scope and same-parent constraints for normalized records.
ALTER TABLE erp_academics.batch ADD COLUMN campus_id uuid;
UPDATE erp_academics.batch b SET campus_id=p.campus_id FROM erp_academics.program p WHERE p.id=b.program_id;
ALTER TABLE erp_academics.batch ALTER COLUMN campus_id SET NOT NULL,
  ADD UNIQUE (campus_id,id,program_id),
  ADD FOREIGN KEY (campus_id,program_id) REFERENCES erp_academics.program(campus_id,id);

ALTER TABLE erp_academics.course ADD COLUMN campus_id uuid;
UPDATE erp_academics.course c SET campus_id=d.campus_id FROM erp_academics.department d WHERE d.id=c.department_id;
ALTER TABLE erp_academics.course ALTER COLUMN campus_id SET NOT NULL,
  ADD UNIQUE (campus_id,id),
  ADD FOREIGN KEY (campus_id,department_id) REFERENCES erp_academics.department(campus_id,id);

ALTER TABLE erp_academics.section ADD COLUMN campus_id uuid;
UPDATE erp_academics.section s SET campus_id=t.campus_id FROM erp_academics.academic_term t WHERE t.id=s.term_id;
ALTER TABLE erp_academics.batch ADD UNIQUE (campus_id,id);
ALTER TABLE erp_academics.section ALTER COLUMN campus_id SET NOT NULL,
  ADD UNIQUE (campus_id,id,batch_id),
  ADD UNIQUE (campus_id,id,term_id),
  ADD FOREIGN KEY (campus_id,batch_id) REFERENCES erp_academics.batch(campus_id,id),
  ADD FOREIGN KEY (campus_id,term_id) REFERENCES erp_academics.academic_term(campus_id,id);

ALTER TABLE erp_academics.course_offering ADD UNIQUE (id,term_id),
  ADD FOREIGN KEY (campus_id,course_id) REFERENCES erp_academics.course(campus_id,id),
  ADD FOREIGN KEY (campus_id,section_id,term_id) REFERENCES erp_academics.section(campus_id,id,term_id);

ALTER TABLE erp_students.application ADD UNIQUE (campus_id,id,program_id);
ALTER TABLE erp_students.student
  ADD FOREIGN KEY (campus_id,batch_id,program_id) REFERENCES erp_academics.batch(campus_id,id,program_id),
  ADD FOREIGN KEY (campus_id,current_section_id,batch_id) REFERENCES erp_academics.section(campus_id,id,batch_id),
  ADD FOREIGN KEY (campus_id,application_id,program_id) REFERENCES erp_students.application(campus_id,id,program_id);

ALTER TABLE erp_students.course_registration ADD COLUMN campus_id uuid;
UPDATE erp_students.course_registration r SET campus_id=s.campus_id FROM erp_students.student s WHERE s.id=r.student_id;
ALTER TABLE erp_students.course_registration ALTER COLUMN campus_id SET NOT NULL,
  ADD UNIQUE (id,student_id,offering_id),
  ADD FOREIGN KEY (offering_id,term_id) REFERENCES erp_academics.course_offering(id,term_id),
  ADD FOREIGN KEY (campus_id,student_id) REFERENCES erp_students.student(campus_id,id),
  ADD FOREIGN KEY (campus_id,offering_id) REFERENCES erp_academics.course_offering(campus_id,id);
CREATE INDEX registration_offering_status ON erp_students.course_registration(offering_id,status,id);

ALTER TABLE erp_academics.scheduled_class ADD UNIQUE (id,offering_id);
ALTER TABLE erp_students.attendance_session
  ADD FOREIGN KEY (scheduled_class_id,offering_id) REFERENCES erp_academics.scheduled_class(id,offering_id);
ALTER TABLE erp_students.exam_result
  ADD FOREIGN KEY (registration_id,student_id,offering_id) REFERENCES erp_students.course_registration(id,student_id,offering_id);

ALTER TABLE erp_finance.fee_structure
  ADD FOREIGN KEY (campus_id,batch_id,program_id) REFERENCES erp_academics.batch(campus_id,id,program_id);
ALTER TABLE erp_finance.invoice ADD UNIQUE (id,student_id);
ALTER TABLE erp_finance.receipt
  ADD FOREIGN KEY (invoice_id,student_id) REFERENCES erp_finance.invoice(id,student_id);
ALTER TABLE erp_finance.scholarship_award
  ADD FOREIGN KEY (invoice_id,student_id) REFERENCES erp_finance.invoice(id,student_id);
