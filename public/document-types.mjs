// Each office document belongs to a register record and keeps its decision history.
const rows=[
 ['01','Access certification','scope:text,reviewer:text','Submitted,Reviewed'],
 ['02','Academic term','startOn:date,endOn:date','Draft,Active,Closed'],
 ['03','Publication checklist','editor:text,revisionNote:text','Draft,Reviewed,Approved'],
 ['04','Eligibility check','qualification:text,verifiedBy:text','Submitted,Verified'],
 ['05','Student certificate request','purpose:text,issuedTo:text','Requested,Verified,Issued'],
 ['06','Curriculum version','version:text,effectiveOn:date,syllabus:text','Draft,Approved,Published'],
 ['07','Adviser decision','reason:text,adviser:text','Requested,Reviewed,Recorded'],
 ['08','Timetable release','effectiveOn:date,cohort:text','Draft,Checked,Published'],
 ['09','Attendance correction','studentId:student,mark:mark,reason:text','Requested,Verified,Applied'],
 ['10','Submission','submittedOn:date,submissionReference:text','Submitted,Reviewed,Returned'],
 ['11','Marks moderation','revisedScore:count,reason:text','Proposed,Reviewed,Applied'],
 ['12','Scholarship award','award:text,amountInPaise:money','Requested,Reviewed,Granted'],
 ['13','Bank reconciliation','bankReference:text,statementDate:date,amountInPaise:money','Unmatched,Checked,Matched'],
 ['14','Monthly payslip','period:month,basicInPaise:money,allowanceInPaise:nonnegativeMoney,deductionInPaise:nonnegativeMoney','Draft,Approved,Posted'],
 ['15','Library renewal','newDueOn:date,reason:text','Requested,Approved,Applied'],
 ['16','Meal plan change','mealPlan:text,effectiveOn:date','Requested,Approved,Applied'],
 ['17','Route change','route:text,stop:text','Requested,Approved,Applied'],
 ['18','Purchase order','supplier:text,quantity:positive,unitPriceInPaise:money','Draft,Approved,Ordered,Received'],
 ['19','Placement offer','employer:text,startOn:date,annualPayInPaise:money','Issued,Accepted,Joined'],
 ['20','Service resolution','resolution:text,resolvedOn:date','Proposed,Verified,Closed'],
 ['21','Delivery batch','channel:channel,audience:text,recipients:positive','Draft,Queued,Simulated'],
 ['22','Evidence export','reportingPeriod:month,description:text','Requested,Reviewed,Generated'],
 ['23','Mentoring session','sessionOn:date,topic:text,capacity:positive','Planned,Confirmed,Completed']
];
export const documents=Object.fromEntries(rows.map(([id,label,fields,stages])=>[id,{label,stages:stages.split(','),fields:fields.split(',').map(pair=>{const [name,type]=pair.split(':');return {name,type}})}]));
