// Operational requests are separate from the authoritative college records they reference.
function workflow(owner, noun, recordLabel, field, choices, stages, detail, example){
  return {owner,noun,recordLabel,field,choices,stages,detail,example};
}
export const workflows={
  '01':workflow('IT office','Access review','Account','Access concern',['Role assignment','Campus scope','Account recovery'],['Requested','Checking access','Reviewed'],'Requested role or scope','Read-only campus access'),
  '02':workflow('Registrar','Master-data change','Institution record','Change type',['Rename','Capacity review','Ownership review'],['Proposed','Validating','Reviewed'],'Change requested','Verify the campus directory entry'),
  '03':workflow('Editorial office','Editorial review','Page','Publication task',['Copy review','Accessibility check','Publication review'],['Drafted','In review','Cleared'],'Editorial brief','Check headings and application links'),
  '04':workflow('Admissions desk','Application review','Application','Review type',['Eligibility','Document check','Offer review'],['Queued','Checking','Reviewed'],'Evidence to examine','Verify the qualifying marksheet'),
  '05':workflow('Student records office','Profile correction','Student','Correction type',['Name','Contact','Programme details'],['Submitted','Verifying','Reviewed'],'Requested correction','Confirm details with the registrar'),
  '06':workflow('Academic council','Curriculum review','Course','Review type',['Credits','Syllabus','Prerequisites'],['Proposed','Council review','Reviewed'],'Curriculum change','Review the practical component'),
  '07':workflow('Registration desk','Registration request','Registration','Request type',['Add elective','Drop elective','Credit check'],['Received','Adviser review','Reviewed'],'Registration reason','Review elective eligibility'),
  '08':workflow('Scheduling office','Timetable change','Class','Change type',['Room change','Time change','Teacher cover'],['Requested','Checking clashes','Reviewed'],'Proposed arrangement','Check room and teacher availability'),
  '09':workflow('Attendance office','Attendance correction','Roll call','Reason',['Missing mark','Late arrival','Approved leave'],['Reported','Verifying register','Reviewed'],'Correction evidence','Compare the signed class register'),
  '10':workflow('Learning office','Coursework review','Coursework','Request type',['Feedback','Extension','Resubmission'],['Requested','Teacher review','Reviewed'],'Learning support needed','Review the latest submission'),
  '11':workflow('Examination cell','Result review','Assessment','Review type',['Recount','Re-evaluation','Mark entry'],['Lodged','Examiner review','Reviewed'],'Review grounds','Check the recorded total against the script'),
  '12':workflow('Scholarship desk','Fee adjustment request','Fee bill','Adjustment type',['Scholarship','Concession','Waiver'],['Submitted','Finance review','Reviewed'],'Amount requested (₹)','500'),
  '13':workflow('Accounts office','Receipt review','Receipt','Reconciliation type',['Bank matching','Reference check','Posting review'],['Unmatched','Reconciling','Reviewed'],'Reference to check','DEMO-BANK-104'),
  '14':workflow('Human resources','Staff service request','Staff member','Service type',['Leave','Payroll query','Assignment change'],['Received','HR review','Reviewed'],'Request details','Confirm department assignment'),
  '15':workflow('Library desk','Loan service request','Loan','Service type',['Renewal','Return check','Lost copy'],['Requested','Librarian review','Reviewed'],'Library note','Check renewal eligibility'),
  '16':workflow('Hostel office','Room service request','Bed','Service type',['Room transfer','Meal change','Maintenance'],['Logged','Warden review','Reviewed'],'Accommodation need','Check room availability'),
  '17':workflow('Transport office','Pass change','Bus pass','Change type',['Route transfer','Stop change','Renewal'],['Requested','Route review','Reviewed'],'Journey details','Review the pickup stop'),
  '18':workflow('Stores office','Asset service order','Asset','Order type',['Repair','Inspection','Replacement'],['Raised','Assigned','Reviewed'],'Service specification','Inspect equipment before next class'),
  '19':workflow('Placement cell','Placement follow-up','Application','Activity',['Interview prep','Employer call','Offer review'],['Planned','In progress','Completed'],'Next contact or activity','Confirm the next interview slot'),
  '20':workflow('Student helpdesk','Service follow-up','Request','Desk action',['Verify documents','Contact student','Check resolution'],['Opened','In progress','Completed'],'Follow-up note','Confirm the student received a response'),
  '21':workflow('Communications office','Delivery review','Notice','Review type',['Audience check','Delivery failures','Copy approval'],['Queued','Checking','Reviewed'],'Delivery instruction','Check the intended recipients'),
  '22':workflow('Quality office','Evidence review','Report','Evidence type',['Coverage','Source check','Approval'],['Requested','Checking evidence','Reviewed'],'Evidence required','Compare figures with the source register'),
  '23':workflow('Alumni office','Engagement activity','Alumni profile','Activity type',['Mentoring','Guest lecture','Reunion'],['Planned','Coordinating','Completed'],'Activity details','Arrange a student mentoring session')
};

export function outstandingPaise(bill,snapshot){
  const paid=snapshot.modules['13'].records.filter(r=>r.status==='Posted'&&r.links.includes(bill.id)).reduce((sum,r)=>sum+r.amountInPaise,0);
  return Math.max(0,bill.amountInPaise-paid);
}
export function requestRecords(id,snapshot){
  const records=snapshot.modules[id].records;
  return id==='12'?records.filter(bill=>outstandingPaise(bill,snapshot)>0):records;
}
export function seedQueue(id,snapshot){
  const config=workflows[id],records=requestRecords(id,snapshot);
  return records.slice(0,3).map((r,i)=>{
    const date=new Date(snapshot.snapshotDate+'T12:00:00Z');
    date.setUTCDate(date.getUTCDate()+i-1);
    const stage=i%3,history=[];
    for(let step=0;step<=stage;step++){
      const at=new Date(snapshot.snapshotDate+'T12:00:00Z');at.setUTCDate(at.getUTCDate()-3+step);
      history.push({at:at.toISOString(),stage:step,by:step?config.owner:'Demo office'});
    }
    const detail=id==='12'?String(Math.min(500,outstandingPaise(r,snapshot)/100)):config.example;
    return {id:'W-'+id+'-0'+(i+1),recordId:r.id,category:config.choices[i],detail,due:date.toISOString().slice(0,10),stage,revision:stage,history};
  });
}
export function checkRequest(moduleId,input,snapshot){
  const config=workflows[moduleId],r=snapshot.modules[moduleId]?.records.find(r=>r.id===input.recordId);
  if(!config||!r)throw Error('Select a record from this module.');
  if(!config.choices.includes(input.category))throw Error('Choose a supported request type.');
  const detail=String(input.detail??'').trim();
  if(detail.length<1||detail.length>240)throw Error('Enter a detail of up to 240 characters.');
  if(moduleId==='12'&&(!/^\d{1,8}(\.\d{1,2})?$/.test(detail)||+detail<=0||Math.round(+detail*100)>outstandingPaise(r,snapshot)))
    throw Error('Enter a positive amount up to the outstanding balance, with at most two decimal places.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.due)||!Number.isFinite(Date.parse(input.due))||new Date(input.due).toISOString().slice(0,10)!==input.due)
    throw Error('Choose a valid due date.');
  return {recordId:r.id,category:input.category,detail,due:input.due};
}
export function addRequest(moduleId,input,snapshot,actor){
  const data=checkRequest(moduleId,input,snapshot);
  return {...data,id:'W-'+crypto.randomUUID(),stage:0,revision:0,history:[{at:new Date().toISOString(),stage:0,by:actor}]};
}
export function advanceRequest(item,expected,actor){
  if(!item||item.revision!==expected)throw Error('This item changed. Reopen the work queue.');
  if(item.stage>=2)throw Error('This review is already complete.');
  const stage=item.stage+1;
  return {...item,stage,revision:item.revision+1,history:[...item.history,{at:new Date().toISOString(),stage,by:actor}]};
}
