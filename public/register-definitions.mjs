// The same definitions drive the desk forms and the server's validation.
const definitions = [
  ['01','Account directory entry','Invited>Active>Suspended;Suspended>Active','role:text','02?'],
  ['02','Institution record','Active>Retired;Open>Retired','city:text?,capacity:count?','02?'],
  ['03','Website page','Draft>In review>Published>Archived;In review>Draft','publishedOn:date?','02'],
  ['04','Application','New>Under review>Offer sent>Enrolled;Offer sent>Offer declined;Under review>Withdrawn','intake:text,email:email?,mobile:mobile?','03,02?'],
  ['05','Student profile','Pending>Enrolled>Graduated;Enrolled>Leave>Enrolled;Enrolled>Withdrawn','email:email,mobile:mobile,guardianName:text?,guardianMobile:mobile?,programme:text?,admissionDate:date?','04?,02?,01?'],
  ['06','Course','Draft>Approved>Active>Superseded','credits:positive,semester:positive,seatLimit:positive?','02'],
  ['07','Course registration','Proposed>Registered>Dropped;Proposed>Waitlisted>Registered;Proposed>Rejected','term:text','05,06'],
  ['08','Scheduled class','Draft>Scheduled>Completed;Scheduled>Cancelled','date:date,startTime:time,endTime:time','06,02,14'],
  ['09','Attendance register','Open>Marked>Locked','date:date,presentStudentIds:students','06'],
  ['10','Coursework','Assigned>Submitted>Reviewed;Submitted>Returned>Submitted','dueOn:date','07,14'],
  ['11','Assessment result','Planned>Graded>Moderated>Published','date:date,score:count,maximumScore:positive','07,06'],
  ['12','Fee invoice','Issued>Part paid>Settled','dueOn:date,chargeHead:text,amountInPaise:money','05'],
  ['13','Fee receipt','Posted','date:date,method:method,reference:text,amountInPaise:money','12'],
  ['14','Employee','On payroll>On leave>On payroll;On payroll>Separated','designation:text,payPeriod:month','01,02'],
  ['15','Library loan','On loan>Returned;On loan>Lost','copyNumber:text,dueOn:date','05'],
  ['16','Hostel bed','Available>Occupied>Available','room:text,bed:text,mealPlan:text?','02,05?'],
  ['17','Transport pass','Requested>Active>Expired;Active>Cancelled','route:text,stop:text','05,02'],
  ['18','Asset','Requested>Approved>Ordered>In service>In repair>In service;In service>Retired','assetTag:text','02'],
  ['19','Placement application','Applied>Shortlisted>Interview>Offered>Accepted;Interview>Rejected;Offered>Declined','employer:text','05,02'],
  ['20','Student service request','Open>In progress>Resolved;Resolved>Open','openedOn:date','05'],
  ['21','Notice','Draft>Published>Sending>Delivered;Sending>Failed>Sending','audience:text,date:date,recipients:count,delivered:count','02'],
  ['22','Evidence report','In review>Compiled>Archived','date:date,checksTotal:positive,checksPassed:count','any'],
  ['23','Alumni profile','Invited>Active>Mentor;Active>Volunteer;Mentor>Archived;Volunteer>Archived;Active>Archived','graduationYear:year,field:text','05']
];
export const registers = Object.fromEntries(definitions.map(([id,label,paths,fields,links]) => {
  const transitions = {};
  for (const path of paths.split(';')) {
    const states = path.split('>');
    for (const [i,state] of states.entries()) {
      transitions[state] ??= [];
      if (states[i+1]) transitions[state].push(states[i+1]);
    }
  }
  return [id,{label,initial:paths.split(/[>;]/)[0],transitions,fields:fields.split(',').map(pair=>{
    const [name,type]=pair.split(':');
    return {name,type:type.replace('?',''),optional:type.endsWith('?')};
  }),links:links.split(',').map(value=>({module:value.replace('?',''),optional:value.endsWith('?')}))}];
}));
export const paymentMethods=['UPI','Bank transfer','Card','Cash','Cheque'];
export function labelOf(key){
  if(key.endsWith('InPaise')&&key!=='amountInPaise')return labelOf(key.slice(0,-7))+' (₹)';
  return ({amountInPaise:'Amount (₹)',presentStudentIds:'Students present',copyNumber:'Library copy number',chargeHead:'Fee component'})[key] ??
    key.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase());
}
