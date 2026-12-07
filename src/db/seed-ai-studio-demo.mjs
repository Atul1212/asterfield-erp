import {randomUUID} from 'node:crypto';
import {classes} from '../../public/school-catalog.mjs';
import {schoolYear} from '../../school-records.mjs';

const photo='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=';

export function seedAiStudioDemo({studentLedger,faculty,docs,office,actor}){
  const {school}=studentLedger;
  const campus='Main campus',year=schoolYear(),start=year.slice(0,4);
  const sessionDay=start+'-04-15';
  for(const [grade] of classes)school.addSection({year,grade,campus,section:'AI-DEMO'});
  const sections=school.sections().filter(section=>section.year===year&&section.campus===campus&&section.section==='AI-DEMO');
  const marked=new Map(sections.map(section=>[section.id,[]]));
  for(let index=0;index<200;index++){
    const i=String(index+1).padStart(3,'0'),section=sections[index%sections.length];
    const {id}=studentLedger.saveStudent({name:'AI Studio Demo Student '+i,email:'student-'+i+'@demo.invalid',
      mobile:'+919000000000',guardianName:'Synthetic guardian '+i,guardianMobile:'+919000000001',
      status:'Enrolled',campus,department:'School Academics',programme:'School programme',
      admissionDate:start+'-04-06',schoolSection:section.id,rollNumber:Math.floor(index/sections.length)+1},actor);
    const invoice=studentLedger.createInvoice({studentId:id,title:'Demo Term 1 fees',dueOn:start+'-05-01'}).id;
    studentLedger.addCharge({invoiceId:invoice,category:'Tuition',label:'Demo tuition',amountPaise:1200000});
    studentLedger.addCharge({invoiceId:invoice,category:'Resources',label:'Demo learning resources',amountPaise:200000});
    if(index%10)studentLedger.postPayment({invoiceId:invoice,amountPaise:index%5?1400000:700000,
      method:'UPI',reference:'AI-STUDIO-DEMO-'+i,paidOn:start+'-04-21'});
    marked.get(section.id).push({studentId:id,status:index%11===0?'Absent':index%7===0?'Late':'Present'});
    if(index===0){
      const document=docs.upload('student',id,{category:'photo',label:'Synthetic student photograph',content:photo},actor);
      docs.review(document.id,{status:'Verified',revision:1,note:'Preview fixture'},actor);
    }
  }
  for(const [sectionId,records] of marked)school.saveAttendance({sectionId,date:sessionDay,revision:0,records},actor);
  const [employee]=office.snapshot().modules['14'].records;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
  faculty.saveProfile(employee.id,{revision:0,employeeCode:'PREVIEW-FACT-01',workEmail:'faculty@demo.invalid',
    mobile:'+919000000002',department:'Teaching',joinedOn:'2024-04-01',employmentType:'Permanent',
    status:'Active',annualLeave:24,details:{highestQualification:'M.Sc., B.Ed.'}},actor);
  faculty.attendance(employee.id,{day:today,status:'Present',revision:0},actor);
  office.command('14',{action:'document',recordId:employee.id,period:today.slice(0,7),
    basicInPaise:4800000,allowanceInPaise:600000,deductionInPaise:320000,requestId:randomUUID()},
  'Account '+actor,null,{id:actor,super:true});
}
