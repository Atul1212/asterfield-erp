const field=(key,label,type='text',options)=>({key,label,type,options});
const checklist=['Pending','Submitted','Verified','Not applicable'];
const gender=['Female','Male','Non-binary','Prefer not to say'];
const blood=['A+','A-','B+','B-','AB+','AB-','O+','O-','Unknown'];

export const studentGroups=[
  ['Personal details',[field('dateOfBirth','Date of birth','date'),field('gender','Gender','choice',gender),
    field('bloodGroup','Blood group','choice',blood),field('motherTongue','Mother tongue'),field('nationality','Nationality')]],
  ['Address and guardian',[field('homeAddress','Home address','area'),field('city','City or district'),field('state','State'),
    field('pinCode','PIN code','pin'),field('guardianRelationship','Primary guardian relationship'),field('guardianEmail','Guardian email','email'),
    field('guardianOccupation','Guardian occupation'),field('secondGuardianName','Second guardian name'),field('secondGuardianMobile','Second guardian mobile','phone'),
    field('emergencyName','Emergency contact name'),field('emergencyMobile','Emergency contact mobile','phone')]],
  ['Previous schooling and support',[field('previousSchool','Previous school'),field('previousClass','Last class attended'),
    field('previousBoard','Previous board'),field('transferCertificate','Transfer certificate reference'),
    field('languages','Languages and subject preferences','area'),field('transportPreference','Transport requirement'),
    field('supportNeeds','Learning or accessibility support','area'),field('medicalNotes','Allergies and medical instructions','area')]],
  ['Admission document checklist',[field('birthProof','Birth proof','choice',checklist),field('addressProof','Address proof','choice',checklist),
    field('previousReport','Previous report card','choice',checklist),field('transferProof','Transfer certificate','choice',checklist),
    field('photograph','Student photograph','choice',checklist),field('admissionNotes','Internal admission notes','area')]]
];
export const facultyGroups=[
  ['Personal details and emergency contact',[field('dateOfBirth','Date of birth','date'),field('gender','Gender','choice',gender),
    field('personalEmail','Personal email','email'),field('alternateMobile','Alternate mobile','phone'),field('homeAddress','Residential address','area'),
    field('city','City or district'),field('state','State'),field('pinCode','PIN code','pin'),field('emergencyName','Emergency contact name'),
    field('emergencyRelationship','Emergency contact relationship'),field('emergencyMobile','Emergency contact mobile','phone')]],
  ['Qualifications and experience',[field('highestQualification','Highest qualification'),field('training','Teaching credentials and training','area'),
    field('institution','University or training institution'),field('qualificationYear','Qualification year','year'),
    field('specialisation','Subject specialisation'),field('experienceYears','Experience in years','years'),
    field('previousEmployer','Previous school or employer'),field('previousDesignation','Previous designation'),field('languages','Teaching languages','area')]],
  ['Employment and joining records',[field('staffCategory','Staff category'),field('subjects','Subjects to teach','area'),field('grades','Grade levels'),
    field('reportingTo','Reporting manager'),field('contractEndsOn','Contract end date','date'),
    field('appointmentRef','Appointment letter reference'),field('employeeIdProof','Identity proof','choice',checklist),
    field('qualificationProof','Qualification documents','choice',checklist),field('experienceProof','Experience letters','choice',checklist),
    field('backgroundCheck','Background verification','choice',checklist),field('joiningNotes','Internal joining notes','area')]]
];
export const employmentTypes=['Permanent','Probation','Contract','Part time','Visiting'];
export const facultyStatuses=['Active','On leave','Separated'];
