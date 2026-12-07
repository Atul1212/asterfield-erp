export async function verifySchoolRuntime(db){
  const {rows:[checks]}=await db.query(`SELECT
    has_schema_privilege(current_user,'erp_school','USAGE') AS school_schema,
    has_table_privilege(current_user,'erp_school.student_account','SELECT') AND
      has_table_privilege(current_user,'erp_school.student_account','INSERT') AND
      has_table_privilege(current_user,'erp_school.student_account','DELETE') AS student_links,
    has_table_privilege(current_user,'erp_school.attendance_revision','SELECT') AND
      has_table_privilege(current_user,'erp_school.attendance_revision','INSERT') AND
      has_column_privilege(current_user,'erp_school.attendance_revision','revision','UPDATE') AND
      has_table_privilege(current_user,'erp_school.attendance_correction','INSERT') AS attendance_review,
    has_column_privilege(current_user,'erp_school.assessment','published_at','UPDATE') AND
      has_table_privilege(current_user,'erp_school.result_review','INSERT') AS result_review,
    has_table_privilege(current_user,'erp_school.enquiry_review','SELECT') AND
      has_table_privilege(current_user,'erp_school.enquiry_review','INSERT') AS admissions_review,
    has_table_privilege(current_user,'erp_school.document','SELECT') AND
      has_table_privilege(current_user,'erp_school.document','INSERT') AS document_storage,
    has_table_privilege(current_user,'erp_school.payment_reconciliation','SELECT') AND
      has_table_privilege(current_user,'erp_school.payment_reconciliation','INSERT') AND
      has_table_privilege(current_user,'erp_school.payment_refund','SELECT') AND
      has_table_privilege(current_user,'erp_school.payment_refund','INSERT') AS payment_review,
    has_table_privilege(current_user,'erp_school.room','SELECT') AND
      has_table_privilege(current_user,'erp_school.room','INSERT') AND
      has_column_privilege(current_user,'erp_school.period','faculty_id','UPDATE') AS timetable_resources,
    has_table_privilege(current_user,'erp_school.student_exit','SELECT') AND
      has_table_privilege(current_user,'erp_school.student_exit','INSERT') AND
      has_column_privilege(current_user,'erp_school.student','status','UPDATE') AS student_exit,
    has_table_privilege(current_user,'erp_school.payroll','SELECT') AND
      has_table_privilege(current_user,'erp_school.payroll','INSERT') AND
      has_column_privilege(current_user,'erp_school.payroll','approved_by','UPDATE') AND
      has_column_privilege(current_user,'erp_school.payroll','paid_by','UPDATE') AS payroll`);
  const missing=Object.entries(checks).filter(([,allowed])=>!allowed).map(([name])=>name);
  if(missing.length)throw Error('School database runtime privileges missing: '+missing.join(', '));
}
