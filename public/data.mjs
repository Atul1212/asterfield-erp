export {programs,events} from './catalog.mjs';

export const roles = {
  admin:{ title:'Admin', name:'Aarav Mehta', initials:'AM', icon:'grid', description:'Admissions queue and campus operations', sections:['Overview','Admissions','Directory','Announcements','Module roadmap'] },
  student:{ title:'Student', name:'Isha Rao', initials:'IR', icon:'cap', description:'Classes, fees and campus updates', sections:['Overview','My classes','My fees','Announcements'] },
  faculty:{ title:'Faculty', name:'Prof. Mira Shah', initials:'MS', icon:'book', description:'Teaching schedule and assigned attendance', sections:['Overview','My classes','Attendance','Announcements'] },
  accounts:{ title:'Accounts', name:'Neel Verma', initials:'NV', icon:'briefcase', description:'Fee balances and finance overview', sections:['Overview','Fee register','Announcements'] },
};

export const workspace = {
  admin:{ metrics:[['Active students','2,480','Across four schools','cap'],['Teaching staff','146','Main campus','users'],['Attendance','91%','Current teaching week','calendar']], schedule:[['09:00','Admissions review','Registrar office'],['11:30','Department coordination','Academic council'],['14:00','Scholarship review','Finance office']] },
  student:{ metrics:[['Registered courses','3','Semester 3','book'],['Attendance','92%','Current term','calendar'],['Outstanding fees','₹12,500','Semester fee instalment','briefcase']], schedule:[['09:00','Data Structures','Room B-204'],['11:00','Discrete Mathematics','Room A-102'],['14:00','Product Studio','Studio 2']] },
  faculty:{ metrics:[['Assigned sections','1','CS Year 2, Section A','book'],['Roster size','4','Demo teaching group','users'],['Next class','09:00','Data Structures','calendar']], schedule:[['09:00','Data Structures','Room B-204'],['13:30','Office hours','Faculty Commons']] },
  accounts:{ metrics:[['Accounts in demo','3','Current semester','users'],['Outstanding','₹31,000','Across demo accounts','briefcase'],['Fee accounts clear','1','Current semester','check']], schedule:[['10:00','Fee register review','Accounts office'],['15:00','Term reconciliation','Finance office']] },
};

export const directory = [
  { id:'AST-24041', name:'Isha Rao', program:'Computer Science', year:'Year 2', due:12500 },
  { id:'AST-24052', name:'Kabir Sethi', program:'Computer Science', year:'Year 2', due:0 },
  { id:'AST-24068', name:'Tara Menon', program:'Computer Science', year:'Year 2', due:18500 },
  { id:'AST-24073', name:'Zoya Khan', program:'Computer Science', year:'Year 2', due:0, rosterOnly:true },
];

export const announcements = [
  { title:'Winter examination timetable', type:'Academic', description:'The sample examination schedule is available at the academic office. Check your programme timetable before planning travel.' },
  { title:'Library hours extended', type:'Student life', description:'The library reading room will stay open until 9:00 pm on teaching days during the revision period.' },
  { title:'Student project showcase', type:'Campus', description:'Visit the design studios for Ideas in Motion on 19 December.' },
];
