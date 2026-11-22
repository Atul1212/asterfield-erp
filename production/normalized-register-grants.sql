-- Run as the migration owner with psql -v runtime_role=erp_runtime.
GRANT USAGE ON SCHEMA erp_academics, erp_students, erp_finance, erp_core TO :"runtime_role";
GRANT SELECT ON erp_core.schema_migration TO :"runtime_role";
GRANT SELECT ON erp_students.normalized_register, erp_students.application, erp_students.student,
  erp_academics.program, erp_finance.invoice, erp_finance.receipt, erp_finance.imported_invoice_line TO :"runtime_role";
GRANT UPDATE (full_name,email,mobile,status,guardian_name,guardian_mobile,admission_date,revision)
  ON erp_students.student TO :"runtime_role";
GRANT SELECT ON erp_academics.course, erp_academics.academic_term, erp_academics.course_offering,
  erp_academics.scheduled_class, erp_students.course_registration,
  erp_students.attendance_session, erp_students.attendance_record TO :"runtime_role";
GRANT UPDATE (status,revision,marked_by,locked_at) ON erp_students.attendance_session TO :"runtime_role";
GRANT INSERT, UPDATE(mark) ON erp_students.attendance_record TO :"runtime_role";
GRANT UPDATE (title,credits,semester,status,revision) ON erp_academics.course TO :"runtime_role";
GRANT UPDATE (enrolled_count) ON erp_academics.course_offering TO :"runtime_role";
GRANT UPDATE (status,revision) ON erp_students.course_registration TO :"runtime_role";
GRANT UPDATE (class_date,start_time,end_time,status,revision) ON erp_academics.scheduled_class TO :"runtime_role";
