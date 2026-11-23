import {studentGroups,facultyGroups,employmentTypes,facultyStatuses} from '../public/school-profile-fields.mjs';

const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const rows=async(db,sql,args)=>(await db.query(sql,args)).rows;
const isoDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const phone=value=>/^\+91[0-9]{10}$/.test(value);
const email=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const uuid=value=>/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const currentYear=()=>new Date().getUTCFullYear();

export function validateProfileDetails(input,groups,referenceDate){
  if(input===undefined)return null;
  if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Profile details must be an object.');
  const fields=new Map(groups.flatMap(([,entries])=>entries).map(entry=>[entry.key,entry]));
  const result={};
  for(const [key,raw] of Object.entries(input)){
    const field=fields.get(key);
    if(!field||typeof raw!=='string')fail(400,'Invalid profile field.');
    const value=raw.trim();
    if(!value){result[key]='';continue}
    const max=field.type==='area'?1000:field.type==='email'?160:150;
    if(value.length>max)fail(400,'Check '+field.label+'.');
    const valid={
      choice:()=>field.options.includes(value),date:()=>isoDate(value),phone:()=>phone(value),email:()=>email(value),
      pin:()=>/^[1-9][0-9]{5}$/.test(value),year:()=>/^\d{4}$/.test(value)&&Number(value)>=1900&&Number(value)<=currentYear(),
      years:()=>/^\d{1,2}$/.test(value)&&Number(value)<=80
    }[field.type];
    if(valid&&!valid())fail(400,'Check '+field.label+'.');
    result[key]=value;
  }
  const dob=result.dateOfBirth;
  if(dob&&(dob< '1900-01-01'||dob>new Date().toISOString().slice(0,10)||referenceDate&&dob>=referenceDate))
    fail(400,'Date of birth must be before the admission or joining date.');
  if(result.contractEndsOn&&result.contractEndsOn<referenceDate)fail(400,'Contract end date must be on or after joining.');
  return result;
}
export const studentAdmissionDetails=(input,admission)=>validateProfileDetails(input,studentGroups,admission);

export async function facultyDirectory(db,campus,actor,grants){
  if(!grants.some(r=>r==='registrar'||r==='faculty'))fail(403,'Faculty profiles are unavailable for your department.');
  return rows(db,`SELECT id,employee_code,name,designation,department,joined_on::text,status
    FROM erp_school.faculty_profile WHERE campus_id=$1 AND ($2 OR account_id=$3) ORDER BY name,employee_code`,
  [campus,grants.includes('registrar'),actor]);
}
export async function facultyProfile(db,campus,actor,id,grants){
  const admin=grants.includes('registrar');
  if(!admin&&!grants.includes('faculty'))fail(403,'Faculty profiles are unavailable for your department.');
  const [profile]=await rows(db,`SELECT p.*,p.joined_on::text AS joined_on FROM erp_school.faculty_profile p
    WHERE p.campus_id=$1 AND p.id=$2 AND ($3 OR p.account_id=$4)`,[campus,id,admin,actor]);
  if(!profile)fail(404,'Faculty profile unavailable.');
  if(!admin)for(const key of ['joiningNotes','backgroundCheck','employeeIdProof'])delete profile.details[key];
  const classes=profile.account_id?await rows(db,`SELECT s.id,s.year,s.grade,s.code FROM erp_school.teacher_section t
    JOIN erp_school.section s ON s.campus_id=t.campus_id AND s.id=t.section_id
    WHERE t.campus_id=$1 AND t.account_id=$2 ORDER BY s.year DESC,s.grade,s.code`,[campus,profile.account_id]):[];
  return {profile,classes,canEdit:admin};
}

function text(value,label,max=80){
  if(typeof value!=='string'||!value.trim()||value.trim().length>max)fail(400,'Check '+label+'.');
  return value.trim();
}
export async function saveFaculty(db,campus,body,newId){
  const employeeCode=text(body.employeeCode,'employee code',24).toUpperCase();
  const name=text(body.name,'name'),workEmail=text(body.workEmail,'work email',160),mobile=text(body.mobile,'mobile',13);
  const designation=text(body.designation,'designation'),department=text(body.department,'department');
  const {joinedOn,employmentType,status}=body;
  if(body.accountId!==undefined&&typeof body.accountId!=='string')fail(400,'Enter a faculty account UUID.');
  const account=body.accountId?.trim()||null;
  if(!/^[A-Z0-9][A-Z0-9-]{0,23}$/.test(employeeCode)||!email(workEmail)||!phone(mobile)||!isoDate(joinedOn)||
    !employmentTypes.includes(employmentType)||!facultyStatuses.includes(status))fail(400,'Check faculty code, contact and joining information.');
  if(account){
    if(!uuid(account))fail(400,'Enter a faculty account UUID.');
    const active=await rows(db,`SELECT 1 FROM erp_identity.membership m JOIN erp_identity.account a ON a.id=m.account_id
      WHERE m.campus_id=$1 AND m.account_id=$2 AND m.role='faculty' AND m.active AND a.active`,[campus,account]);
    if(!active.length)fail(400,'Select an active faculty account at this campus.');
  }
  const details=validateProfileDetails(body.details,facultyGroups,joinedOn);
  const target=body.id||newId;
  const values=[campus,target,account,employeeCode,name,workEmail,mobile,designation,department,joinedOn,employmentType,status,
    details===null?null:JSON.stringify(details)];
  if(body.id){
    const saved=await db.query(`UPDATE erp_school.faculty_profile SET account_id=$3,employee_code=$4,name=$5,
      work_email=$6,mobile=$7,designation=$8,department=$9,joined_on=$10,employment_type=$11,status=$12,
      details=CASE WHEN $13::jsonb IS NULL THEN details ELSE details||$13::jsonb END,revision=revision+1,updated_at=now()
      WHERE campus_id=$1 AND id=$2 AND revision=$14`,[...values,body.revision]);
    if(saved.rowCount!==1)fail(409,'Faculty record changed. Reload before saving.');
  }else await db.query(`INSERT INTO erp_school.faculty_profile
    (campus_id,id,account_id,employee_code,name,work_email,mobile,designation,department,joined_on,employment_type,status,details)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13::jsonb,'{}'::jsonb))`,values);
  return target;
}
