import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {identityStore} from '../../production/identity.mjs';
import {schoolStore} from '../../production/school-store.mjs';
import {serveSchoolApi} from '../../production/school-api.mjs';
import {capabilities,localCookie} from '../../local-access.mjs';

const key=()=>randomBytes(24).toString('hex');
const displayRoles={registrar:'School Admin',faculty:'Teacher',parent:'Parent',accounts:'Accounts',student:'Student',
  admissions:'Admissions Desk',librarian:'Library Desk',transport:'Transport Desk',payroll:'Payroll Desk'};
export function schoolLocalBridge({pool,issuer,institution,campus,credentials,cloudPreview=false}){
  const cookie=(token,age)=>'__Host-erp-session='+token+'; Path=/; Secure; HttpOnly; '+
    (cloudPreview?'SameSite=None; Partitioned':'SameSite=Lax')+'; Max-Age='+age;
  const ids=new Map(credentials.map(row=>[row.username,row]));
  const byId=new Map(credentials.map(row=>[row.accountId,row]));
  const hashes=new Map(credentials.map(({username,password})=>{
    const salt=randomBytes(16);
    return [username,{salt,hash:scryptSync(password,salt,32)}];
  }));
  const scope={institution,campus};
  const store=identityStore(pool),school=schoolStore(pool),attempts=new Map(),limits=new Map(),localAdmins=new Map();

  async function localMembership(id){
    if(!localAdmins.has(id))localAdmins.set(id,(async()=>{
      const {rows:[account]}=await pool.query(`INSERT INTO erp_identity.account(issuer,subject) VALUES($1,$2)
        ON CONFLICT(issuer,subject) DO UPDATE SET active=true RETURNING id`,[issuer,'local-admin-'+id]);
      await pool.query(`INSERT INTO erp_identity.membership(account_id,institution_id,campus_id,role)
        VALUES($1,$2,$3,'registrar') ON CONFLICT DO NOTHING`,[account.id,institution,campus]);
      return {account_id:account.id,institution_id:institution,campus_id:campus,role:'registrar'};
    })().catch(error=>{localAdmins.delete(id);throw error}));
    return localAdmins.get(id);
  }
  function rate(req){
    const now=Date.now(), address=req.socket.remoteAddress??'loopback';
    for(const [id,item] of attempts)if(item.expires<=now)attempts.delete(id);
    const state=limits.get(address);
    if(!state||state.until<=now){limits.set(address,{until:now+60_000,count:1});return true}
    state.count++;
    return state.count<=30;
  }
  return async({req,res,pathname,url,origin,send,input,local,studentMapping})=>{
    const session=(req.headers.cookie??'').match(/(?:^|;\s*)__Host-erp-session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
    const localAdmin=local?.super&&!local.mustChange;
    if(pathname==='/api/access/student-mapping'&&['GET','POST'].includes(req.method)){
      if(!localAdmin||!studentMapping){send(403,{error:'Super Admin access required.'});return true;}
      const {rows}=await pool.query('SELECT id,name,status FROM erp_school.student WHERE campus_id=$1 ORDER BY name,id',[campus]);
      send(200,studentMapping(local,campus,rows,req.method==='POST'?await input():undefined));
      return true;
    }
    if(pathname==='/api/access/login'&&req.method==='POST'){
      const body=await input(),name=String(body.username??'').trim().toUpperCase();
      if(!ids.has(name))return false;
      if(!rate(req)){send(429,{error:'Too many sign-in attempts. Try again in a minute.'});return true}
      const salt=hashes.get(name),password=body.password;
      if(typeof password!=='string'||password.length>128||!timingSafeEqual(scryptSync(password,salt.salt,32),salt.hash)){
        send(401,{error:'Invalid username or password.'});return true;
      }
      const challenge='school-'+key();
      attempts.set(challenge,{name,expires:Date.now()+5*60_000,tries:0});
      send(200,{challenge});return true;
    }
    if(pathname==='/api/access/verify'&&req.method==='POST'){
      const body=await input();
      if(typeof body.challenge!=='string'||!body.challenge.startsWith('school-'))return false;
      const attempt=attempts.get(body.challenge);
      if(!attempt||attempt.expires<=Date.now()||attempt.tries>=5){
        attempts.delete(body.challenge);
        send(401,{error:'Sign-in expired. Sign in again.'});return true;
      }
      if(body.code!=='112233'){attempt.tries++;send(401,{error:'Invalid verification code.'});return true}
      attempts.delete(body.challenge);
      const token=await store.openSession(issuer,attempt.name,session);
      if(!token){send(403,{error:'This school account has no active membership.'});return true}
      send(200,{school:true},{'Set-Cookie':[cookie(token,28800),localCookie('',0,cloudPreview)]});
      return true;
    }
    if(pathname==='/api/access/logout'&&req.method==='POST'&&session){
      await store.closeSession(session);
      if(!local){send(200,{saved:true},{'Set-Cookie':cookie('',0)});return true}
      res.setHeader('Set-Cookie',cookie('',0));
      return false;
    }
    if(pathname==='/api/access/me'&&req.method==='GET'){
      if(localAdmin){
        const {token,...user}=local;
        send(200,{user:{...user,schoolScope:scope},capabilities});
        return true;
      }
      if(!local&&session){
        const membership=(await store.memberships(session)).filter(item=>item.institution_id===institution&&item.campus_id===campus);
        const account=byId.get(membership[0]?.account_id);
        if(account){
          send(200,{user:{id:account.accountId,username:account.username,super:false,mustChange:false,schoolOnly:true,schoolScope:scope,
            permissions:[],roles:membership.map(m=>displayRoles[m.role]??m.role)},capabilities:{}});
          return true;
        }
      }
      return false;
    }
    if(pathname.startsWith('/api/school/')){
      const publicRoute=pathname==='/api/school/admissions';
      const memberships=publicRoute?[]:localAdmin?[await localMembership(local.id)]:local?[]:
        (await store.memberships(session)).filter(m=>m.institution_id===institution&&m.campus_id===campus);
      await serveSchoolApi({req,res,url,origin,school,memberships,publicCampus:campus});
      return true;
    }
    return false;
  };
}
