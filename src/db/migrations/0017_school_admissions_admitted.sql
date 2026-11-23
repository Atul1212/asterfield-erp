ALTER TABLE erp_school.enquiry DROP CONSTRAINT enquiry_status_check,
  ADD CHECK(status IN ('New','Reviewing','Contacted','Closed','Admitted'));

UPDATE erp_school.enquiry e SET status='Admitted'
WHERE EXISTS(SELECT 1 FROM erp_school.student s WHERE s.campus_id=e.campus_id AND s.admission_reference=e.id);
