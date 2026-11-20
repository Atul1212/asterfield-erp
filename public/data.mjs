export const programs = [
  { id:'cs', title:'B.Tech Computer Science', area:'Technology', degree:'Undergraduate', duration:'4 years', icon:'code', description:'Build software, study intelligent systems and solve problems in a project studio.', details:'Core modules include programming, data structures, systems and artificial intelligence. In the capstone, teams build and present a working product.', entry:'Class XII or equivalent with Mathematics. Review the published criteria for your intake.' },
  { id:'bba', title:'BBA Business & Management', area:'Business', degree:'Undergraduate', duration:'3 years', icon:'briefcase', description:'Learn how organisations work through live briefs, case discussions and venture labs.', details:'Study finance, marketing and operations before choosing an applied project or industry internship.', entry:'Class XII or equivalent. Programme-specific selection details are shared by admissions.' },
  { id:'design', title:'B.Des Visual Communication', area:'Design', degree:'Undergraduate', duration:'4 years', icon:'shapes', description:'Find your voice through image making, typography and hands-on design practice.', details:'Develop a portfolio across illustration, editorial design, digital interfaces and visual research.', entry:'Class XII or equivalent. A portfolio review may form part of the selection process.' },
  { id:'mba', title:'MBA Strategy & Innovation', area:'Business', degree:'Postgraduate', duration:'2 years', icon:'briefcase', description:'Work through decisions in strategy, leadership, analytics and new venture development.', details:'Study with an interdisciplinary cohort and complete a supervised industry project.', entry:'Recognised bachelor’s degree. Ask admissions about the selection process.' },
  { id:'msc', title:'M.Sc Data Science', area:'Technology', degree:'Postgraduate', duration:'2 years', icon:'code', description:'Turn complex data into useful decisions through statistics and machine learning.', details:'Work with reproducible workflows, model evaluation and a research-led final project.', entry:'Bachelor’s degree with a relevant quantitative background.' },
  { id:'ba', title:'BA Liberal Arts', area:'Humanities', degree:'Undergraduate', duration:'3 years', icon:'book', description:'Connect ideas across society, literature and public life through seminar-led learning.', details:'Shape a pathway across humanities and social science and complete an independent research project.', entry:'Class XII or equivalent. Ask admissions about elective pathways.' },
];

export const events = [
  { day:'12', month:'DEC', title:'Campus Open Day', category:'Admissions', location:'Main campus · 10:00 am', description:'Meet the admissions team and student guides. Visit the studios, library and teaching spaces, and ask about programme pathways.' },
  { day:'19', month:'DEC', title:'Ideas in Motion', category:'Campus life', location:'Design studios · 2:00 pm', description:'See student projects in visual communication, software and entrepreneurship. The showcase includes short presentations and conversations with project teams.' },
  { day:'09', month:'JAN', title:'Undergraduate Info Session', category:'Admissions', location:'Online · 5:00 pm', description:'Join a programme overview and Q&A covering the application process, scholarships and what to expect in your first term.' },
];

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
