import {esc} from './ui.mjs';
import {documentTypes} from './person-document-types.mjs';

export const documentsUrl=(kind,id)=>'/api/access/person-documents?'+new URLSearchParams({kind,owner:id});

export function documentPanel(kind,id,{rows,history,rights}){
  const types=documentTypes[kind], active=rows.filter(row=>row.status!=='Superseded');
  const uploadForm=row=>`<form data-op="person-upload" data-kind="${esc(kind)}" data-owner="${esc(id)}" ${row?
    'data-replace="'+esc(row.id)+'" data-revision="'+row.revision+'"':''}>
    ${row?`<input type="hidden" name="category" value="${esc(row.category)}">`:
      `<label>Category<select class="control" name="category" required>${types.map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('')}</select></label>`}
    <label>Document label<input class="control" name="label" value="${esc(row?.label??'')}" maxlength="120" required></label>
    <label>File<input class="control" type="file" accept=".pdf,.jpeg,.jpg,.png" name="file" required></label>
    <button class="button primary">${row?'Save replacement':'Save document'}</button></form>`;
  const record=row=>'<li><a href="/api/access/person-document/'+esc(row.id)+'" download>'+esc(row.label)+'</a> · '+
    esc(row.status)+' · '+Math.ceil(row.size/1024)+' KB · '+esc(row.created_at.slice(0,10))+
    (rights.review&&row.status==='Submitted'? `<form data-op="person-review" data-document="${esc(row.id)}" data-revision="${row.revision}">
      <label>Decision<select class="control" name="status"><option>Verified</option><option>Rejected</option></select></label>
      <label>Review note<input class="control" name="note" maxlength="300" placeholder="Required for rejection"></label>
      <button class="button outline">Save review</button></form>`:'')+
    (rights.write&&row.status!=='Superseded'?'<details class="feature-details"><summary>Replace this file</summary>'+uploadForm(row)+'</details>':'')+'</li>';
  return `<section class="desk-card"><header><h2>Digital documents</h2></header>
    <h3>Required checklist</h3><ul class="access-audit">${types.filter(([, ,required])=>required).map(([key,label])=>
      '<li>'+esc(label)+' · '+( ['Verified','Submitted','Rejected'].find(status=>active.some(row=>row.category===key&&row.status===status))??'Missing')+'</li>').join('')}</ul>
    <ul class="access-audit">${active.map(record).join('')||'<li>No files uploaded.</li>'}</ul>
    ${rights.write?`<details class="feature-details"><summary>Upload a document</summary>
      <p>PDF, JPEG or PNG up to 3 MB per file. Replaced files stay in document history.</p>${uploadForm()}</details>`:''}
    ${history.length?`<details class="feature-details"><summary>Document history</summary>
      <ul class="access-audit">${history.map(row=>'<li>'+esc((rows.find(r=>r.id===row.document_id)?.label??'Document')+' · '+row.action+' · '+row.created_at+(row.note?' · '+row.note:''))+'</li>').join('')}</ul>
      <ul>${rows.filter(row=>row.status==='Superseded').map(record).join('')}</ul></details>`:''}
  </section>`;
}
