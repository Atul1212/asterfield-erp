import {PGlite} from '@electric-sql/pglite';

// PGlite uses one PostgreSQL connection. Hold it for the entire transaction
// when a caller checks out a client, just as the real pool does.
export function embeddedDemoPool(){
  const db=new PGlite();
  let available=Promise.resolve();
  const query=async(sql,params)=>{
    const result=params===undefined?(await db.exec(sql)).at(-1):await db.query(sql,params);
    return {rows:result?.rows??[],rowCount:result?.affectedRows??result?.rows?.length??0};
  };
  async function connect(){
    const prior=available;
    let unlock;
    available=new Promise(resolve=>{unlock=resolve});
    await prior;
    let released=false;
    return {
      query(sql,params){
        if(released)throw Error('Demo database connection already released.');
        return query(sql,params);
      },
      release(){
        if(released)return;
        released=true;
        unlock();
      }
    };
  }
  return {
    connect,
    async query(sql,params){
      const client=await connect();
      try{return await client.query(sql,params)}finally{client.release()}
    },
    async end(){await available;await db.close()}
  };
}
