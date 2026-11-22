export const classes=[
  ['PG','Playgroup','Early Years'],['NUR','Nursery','Early Years'],['LKG','LKG','Early Years'],['UKG','UKG','Early Years'],
  ...Array.from({length:12},(_,i)=>[String(i+1),'Class '+(i+1),i<5?'Primary':i<8?'Middle School':i<10?'Secondary':'Senior Secondary'])
];
export const classLabel=code=>classes.find(c=>c[0]===code)?.[1]??'Class not assigned';
export const schoolPrograms=classes.map(([code,title,degree])=>({
  id:'school-'+code.toLowerCase(),title,degree,area:degree==='Early Years'?'Design':'Computing',duration:'School year',icon:'book',
  description:degree==='Early Years'?'Play, language and discovery in a structured early years classroom.':'Classroom learning, projects and activities for '+title+'.',
  details:'Ask the admissions office for the current subject plan, timetable and places available for '+title+'.',
  entry:'The admissions team confirms age, previous school records and any class-specific requirements.'
}));
export const schoolEvents=[
  {day:'12',month:'DEC',title:'School open house',category:'Admissions',location:'Main campus',description:'Meet teachers, visit classrooms and ask about class placement.'},
  {day:'19',month:'DEC',title:'Student project exhibition',category:'School life',location:'Assembly hall',description:'See classroom projects and activities from across the school.'}
];
