export const payrollActionRoles={
  'payroll-draft':'payroll','payroll-approve':'registrar','payroll-paid':'accounts'
};
const monthPattern=/^20[0-9]{2}-(?:0[1-9]|1[0-2])$/;

export async function changePayroll(db,{campus,actor},body,id,{today,date,integer,required,fail}){
  if(body.action==='payroll-draft'){
    const {facultyId,month,basicPaise,allowancePaise,deductionPaise}=body;
    if(typeof month!=='string'||!monthPattern.test(month)||month>today.slice(0,7))fail(400,'Choose a payroll month up to the current month.');
    if(!integer(basicPaise,1,100000000000)||![allowancePaise,deductionPaise].every(value=>integer(value,0,100000000000))||
      basicPaise+allowancePaise<=deductionPaise)fail(400,'Enter valid amounts with a positive net salary.');
    const monthDate=month+'-01';
    const {rows:[employee]}=await db.query(`SELECT name,employee_code FROM erp_school.faculty_profile
      WHERE campus_id=$1 AND id=$2 AND status<>'Separated' AND joined_on<$3::date+interval '1 month'`,[campus,facultyId,monthDate]);
    if(!employee)fail(404,'Employee is unavailable for that month.');
    const values=[campus,id,facultyId,monthDate,basicPaise,allowancePaise,deductionPaise,required(body.memo,300,'salary calculation note'),actor];
    if(body.id){
      const {rowCount}=await db.query(`UPDATE erp_school.payroll SET basic_paise=$5,allowance_paise=$6,deduction_paise=$7,memo=$8,
        prepared_by=$9,revision=revision+1 WHERE campus_id=$1 AND id=$2 AND faculty_id=$3 AND pay_month=$4
        AND revision=$10 AND approved_by IS NULL`,[...values,body.revision]);
      if(!rowCount)fail(409,'Draft changed or is already approved.');
    }else{
      await db.query(`INSERT INTO erp_school.payroll(campus_id,id,faculty_id,pay_month,basic_paise,allowance_paise,
        deduction_paise,memo,prepared_by,employee_name,employee_code) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [...values,employee.name,employee.employee_code]);
    }
    return id;
  }
  if(body.action==='payroll-approve'){
    const result=await db.query(`UPDATE erp_school.payroll SET approved_by=$4,approved_at=now(),revision=revision+1
      WHERE campus_id=$1 AND id=$2 AND revision=$3 AND approved_by IS NULL AND prepared_by<>$4`,
    [campus,id,body.revision,actor]);
    if(!result.rowCount)fail(409,'Draft changed, or approval requires a different operator.');
    return id;
  }
  if(!date(body.paidOn)||body.paidOn>today)fail(400,'Enter the actual payment date on or before today.');
  const result=await db.query(`UPDATE erp_school.payroll SET paid_by=$4,paid_on=$5,payment_ref=$6,revision=revision+1
    WHERE campus_id=$1 AND id=$2 AND revision=$3 AND approved_by IS NOT NULL AND paid_by IS NULL
    AND prepared_by<>$4 AND approved_by<>$4 AND (approved_at AT TIME ZONE 'Asia/Kolkata')::date<=$5`,
  [campus,id,body.revision,actor,body.paidOn,required(body.paymentRef,100,'salary payment reference')]);
  if(!result.rowCount)fail(409,'Payment needs an approved, unpaid entry and a different operator from preparation and approval.');
  return id;
}

export async function payrollRegister(db,{campus,actor},modules,month,fail){
  if(typeof month!=='string'||!monthPattern.test(month))fail(400,'Choose a payroll month.');
  const managers=modules.payroll;
  const canDraft=managers.includes('payroll'),canApprove=managers.includes('registrar'),canPay=managers.includes('accounts');
  const self=modules['faculty-records'].includes('faculty');
  if(!managers.length&&!self)fail(403,'Payroll access denied.');
  const {rows:records}=await db.query(`SELECT p.id,p.faculty_id,p.employee_name,p.employee_code,p.basic_paise::text,p.allowance_paise::text,
    p.deduction_paise::text,p.net_paise::text,p.revision,p.approved_at,p.paid_on::text,
    CASE WHEN $3 OR $4 THEN p.payment_ref END AS payment_ref,CASE WHEN $3 THEN p.memo END AS memo,
    p.prepared_by=$5 AS own_draft,p.approved_by=$5 AS own_approval
    FROM erp_school.payroll p JOIN erp_school.faculty_profile f ON f.campus_id=p.campus_id AND f.id=p.faculty_id
    WHERE p.campus_id=$1 AND p.pay_month=$2 AND ($3 OR ($4 AND p.approved_by IS NOT NULL)
      OR ($6 AND f.account_id=$5 AND p.paid_by IS NOT NULL)) ORDER BY p.employee_name`,
  [campus,month+'-01',canDraft||canApprove,canPay,actor,self]);
  const employees=canDraft?(await db.query(`SELECT id,name,employee_code FROM erp_school.faculty_profile
    WHERE campus_id=$1 AND status<>'Separated' AND joined_on<$2::date+interval '1 month' ORDER BY name`,[campus,month+'-01'])).rows:[];
  return {month,records,employees,canDraft,canApprove,canPay};
}
