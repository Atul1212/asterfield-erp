import {randomUUID} from 'node:crypto';
import {documents} from '../public/document-types.mjs';
import {failure,fieldValue} from './domain.mjs';

export function officeDocument(state,module,input,actor){
  const def=documents[module],rows=state.documents[module];
  const prior=input.id?rows.find(row=>row.id===input.id):null;
  if(input.id&&!prior)throw failure('Document not found.',404);
  if(prior&&prior.revision!==input.revision)throw failure('Document changed. Reload before continuing.',409);
  if(prior?.cancelled)throw failure('This document was cancelled.',409);
  if(input.reopen){
    const source=state.snapshot.modules[module].records.find(r=>r.id===prior?.recordId);
    if(!source||prior.stage===def.stages.length-1||(source.revision??1)===prior.sourceRevision)
      throw failure('Only an open document with a changed source can be reopened.',409);
    const fields=Object.fromEntries(def.fields.map(f=>[f.name,input[f.name]??prior[f.name]]));
    const [closed]=officeDocument(state,module,{id:prior.id,revision:prior.revision,cancel:true,reason:input.reason},actor);
    const afterCancellation={...state,documents:{...state.documents,[module]:rows.map(row=>row.id===prior.id?closed.data:row)}};
    const [replacement]=officeDocument(afterCancellation,module,{recordId:source.id,...fields},actor);
    replacement.data.reopenedFrom=prior.id;
    closed.data.reopenedAs=replacement.data.id;
    return [replacement,closed];
  }
  if(input.cancel){
    if(!prior||prior.stage===def.stages.length-1)throw failure('Only an open document may be cancelled.',409);
    const reason=fieldValue({type:'text',name:'reason'},input.reason);
    return [{module,kind:'document',data:{...prior,status:'Cancelled',cancelled:true,revision:prior.revision+1,history:[...prior.history,{at:new Date().toISOString(),by:actor,status:'Cancelled',reason}]}}];
  }
  const stage=prior?prior.stage+1:0;
  if(!def.stages[stage])throw failure('Document already completed.',409);
  const source=state.snapshot.modules[module].records.find(r=>r.id===(prior?.recordId??input.recordId));
  if(!source)throw failure('Select a source record from this module.');
  const doc=prior?{...prior}:{id:'DOC-'+randomUUID(),recordId:source.id,sourceRevision:source.revision??1,creator:actor};
  if(!prior)for(const field of def.fields)doc[field.name]=fieldValue(field,input[field.name]);
  Object.assign(doc,{stage,status:def.stages[stage],revision:stage+1,history:[...doc.history??[],{at:new Date().toISOString(),by:actor,status:def.stages[stage]}]});
  const change={module,kind:'document',data:doc},changes=[change];
  const final=stage===def.stages.length-1;
  const patch=(fields)=>changes.push({module,kind:'record',data:{...source,...fields,revision:(source.revision??1)+1}});
  const check=(bad,msg)=>{if(bad)throw failure(msg,409)};
  if(final&&['09','11','15','16','17','18','19','20'].includes(module)){
    check((source.revision??1)!==doc.sourceRevision,'Source record changed during review. Cancel and reopen the request.');
  }
  if(module==='02')check(doc.startOn>doc.endOn,'Term ends before it starts.');
  if(module==='09'){
    const student=state.snapshot.modules['05'].records.find(r=>r.id===doc.studentId);
    check(!student||!state.snapshot.modules['07'].records.some(r=>r.status==='Registered'&&r.links.includes(student.id)&&source.links.some(id=>r.links.includes(id))),'Student is outside this course roster.');
    if(final){
      const present=new Set(source.presentStudentIds);if(doc.mark==='Present')present.add(student.id);else present.delete(student.id);
      patch({presentStudentIds:[...present]});
    }
  }
  if(module==='11'){
    check(source.status==='Published','Published results require a separate revision.');
    check(doc.revisedScore>source.maximumScore,'Moderated marks exceed maximum.');
    if(final)patch({score:doc.revisedScore,status:'Moderated'});
  }
  if(module==='12'){
    const paid=state.snapshot.modules['13'].records.filter(r=>r.status==='Posted'&&r.links.includes(source.id)).reduce((n,r)=>n+r.amountInPaise,0);
    check(doc.amountInPaise>source.amountInPaise-paid,'Award exceeds outstanding balance.');
    if(final){
      const net=source.amountInPaise-doc.amountInPaise;
      patch({amountInPaise:net,grossInPaise:source.grossInPaise??source.amountInPaise,status:net===paid?'Settled':paid?'Part paid':source.status});
    }
  }
  if(module==='13'){
    check(doc.amountInPaise!==source.amountInPaise,'Statement amount must match receipt.');
    check(rows.some(r=>!r.cancelled&&r.id!==doc.id&&(r.recordId===doc.recordId||r.bankReference===doc.bankReference)),'Receipt or bank reference already under reconciliation.');
  }
  if(module==='14'){
    check(rows.some(r=>!r.cancelled&&r.id!==doc.id&&r.recordId===source.id&&r.period===doc.period),'Employee already has a payslip for this period.');
    doc.netInPaise=doc.basicInPaise+doc.allowanceInPaise-doc.deductionInPaise;
    check(doc.netInPaise<0,'Deductions exceed gross pay.');
    if(final)doc.journal=[{account:'Salary expense',debit:doc.basicInPaise+doc.allowanceInPaise},{account:'Salary payable',credit:doc.netInPaise},{account:'Deductions payable',credit:doc.deductionInPaise}];
  }
  if(module==='15'){
    check(source.status!=='On loan'||source.dueOn>=doc.newDueOn,'Select a current loan and a later due date.');
    if(final)patch({dueOn:doc.newDueOn});
  }
  if(module==='16'&&final){check(source.status!=='Occupied','Bed has no occupant.');patch({mealPlan:doc.mealPlan})}
  if(module==='17'&&final){check(source.status!=='Active','Pass is inactive.');patch({route:doc.route,stop:doc.stop})}
  if(module==='18'){
    doc.totalInPaise=doc.quantity*doc.unitPriceInPaise;
    check(!Number.isSafeInteger(doc.totalInPaise),'Purchase total too large.');
    if(final)patch({status:'In service',lastReceivedQuantity:doc.quantity});
  }
  if(module==='19'&&final)patch({status:'Accepted'});
  if(module==='20'&&final)patch({status:'Resolved'});
  if(module==='21'&&final)doc.simulatedDeliveries=doc.recipients;
  if(module==='22'&&final){
    doc.evidence=source.links.map(id=>Object.values(state.snapshot.modules).flatMap(g=>g.records).find(r=>r.id===id)).filter(Boolean);
    patch({status:'Compiled'});
  }
  return changes;
}
