-- Apply as owner after npm run migrate. Pass psql -v runtime_role=erp_runtime.
GRANT USAGE ON SCHEMA erp_school,erp_core TO :"runtime_role";
GRANT SELECT ON erp_core.schema_migration TO :"runtime_role";
GRANT SELECT ON erp_school.workspace,erp_school.enquiry,erp_school.section,erp_school.student,
  erp_school.enrolment,erp_school.teacher_section,erp_school.parent_child,erp_school.subject,erp_school.period,
  erp_school.assessment,erp_school.mark,erp_school.attendance,erp_school.invoice,erp_school.invoice_line,erp_school.payment TO :"runtime_role";
GRANT INSERT ON erp_school.enquiry,erp_school.section,erp_school.student,erp_school.enrolment,erp_school.teacher_section,
  erp_school.parent_child,erp_school.subject,erp_school.period,erp_school.assessment,erp_school.mark,erp_school.attendance,
  erp_school.invoice,erp_school.invoice_line,erp_school.payment,erp_school.audit TO :"runtime_role";
GRANT UPDATE(status) ON erp_school.enquiry TO :"runtime_role";
GRANT UPDATE(name,email,mobile,admission_date,guardian_name,guardian_mobile,admission_details,revision) ON erp_school.student TO :"runtime_role";
GRANT UPDATE(section_id,roll,effective_on) ON erp_school.enrolment TO :"runtime_role";
GRANT UPDATE(mark) ON erp_school.attendance TO :"runtime_role";
GRANT UPDATE(score) ON erp_school.mark TO :"runtime_role";
-- Row-level invoice lock requires an UPDATE privilege.
GRANT UPDATE(title) ON erp_school.invoice TO :"runtime_role";
GRANT DELETE ON erp_school.teacher_section,erp_school.parent_child TO :"runtime_role";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA erp_school TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.command TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.department,erp_school.department_member,erp_school.department_module TO :"runtime_role";
GRANT UPDATE(department_id) ON erp_school.department_member TO :"runtime_role";
GRANT UPDATE(enabled) ON erp_school.department_module TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.faculty_profile TO :"runtime_role";
GRANT UPDATE(account_id,employee_code,name,work_email,mobile,designation,department,joined_on,employment_type,status,details,revision,updated_at)
  ON erp_school.faculty_profile TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.placement_history,erp_school.placement_approval,erp_school.student_service,erp_school.document,
  erp_school.payment_reconciliation,erp_school.payment_refund TO :"runtime_role";
GRANT UPDATE(closed_on) ON erp_school.student_service TO :"runtime_role";
GRANT SELECT,INSERT,DELETE ON erp_school.student_account TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.attendance_revision TO :"runtime_role";
GRANT UPDATE(revision) ON erp_school.attendance_revision TO :"runtime_role";
GRANT INSERT ON erp_school.attendance_correction,erp_school.result_review TO :"runtime_role";
GRANT UPDATE(published_at) ON erp_school.assessment TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.enquiry_review TO :"runtime_role";
GRANT SELECT,INSERT ON erp_school.room,erp_school.student_exit,erp_school.payroll TO :"runtime_role";
GRANT UPDATE(status) ON erp_school.student TO :"runtime_role";
GRANT UPDATE(day,starts,ends,teacher,room,faculty_id,room_id,revision) ON erp_school.period TO :"runtime_role";
GRANT UPDATE(basic_paise,allowance_paise,deduction_paise,memo,revision,prepared_by,
  approved_by,approved_at,paid_by,paid_on,payment_ref) ON erp_school.payroll TO :"runtime_role";
