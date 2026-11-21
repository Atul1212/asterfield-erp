import {esc} from './ui.mjs';

const input=(name,value='',required=true)=>`<label>${name}<input class="control" name="${name}" value="${esc(value)}" maxlength="160" ${required?'required':''}></label>`;
const areaOptions=['Technology','Business','Design','Humanities'];
const degreeOptions=['Undergraduate','Postgraduate'];
const iconOptions=['code','briefcase','shapes','book'];
const choices=(name,items,current)=>`<label>${name}<select class="control" name="${name}">${items.map(item=>`<option value="${item}" ${item===current?'selected':''}>${item}</option>`).join('')}</select></label>`;
function editForm(item,kind){
  const value=item?.draft||{},id=item?.id||'';
  const fields=kind==='program'?
    input('title',value.title)+choices('area',areaOptions,value.area)+choices('degree',degreeOptions,value.degree)+input('duration',value.duration)+choices('icon',iconOptions,value.icon)+
    input('description',value.description)+`<label>details<textarea class="control" name="details" required maxlength="1000">${esc(value.details||'')}</textarea></label>`+
    `<label>entry<textarea class="control" name="entry" required maxlength="1000">${esc(value.entry||'')}</textarea></label>`:
    input('day',value.day)+input('month',value.month)+input('title',value.title)+input('category',value.category)+input('location',value.location)+
    `<label>description<textarea class="control" name="description" required maxlength="1000">${esc(value.description||'')}</textarea></label>`;
  return `<form data-op="content-save" data-kind="${kind}" data-id="${esc(id)}" data-revision="${item?.revision||0}">
    ${item?'':input('id')} ${fields}<button class="button primary">Save draft</button></form>`;
}
const actionForm=(item,action,label)=>`<form data-op="content-action" data-id="${esc(item.id)}" data-revision="${item.revision}" data-action="${action}">
  <button class="button outline">${label}</button></form>`;
export function contentConsole(items,history,permissions){
  const can=key=>permissions.includes(key);
  const byKind=kind=>items.filter(item=>item.kind===kind);
  const list=kind=>byKind(kind).map(item=>`<details class="feature-details">
    <summary>${esc(item.draft.title)} · ${item.status} · revision ${item.revision}</summary>
    <p class="muted">Public visitors see the last published version until this draft is published.</p>
    ${can('content.edit')?editForm(item,kind):'<p>Draft editing requires content.edit permission.</p>'}
    <div class="access-actions">
    ${item.status==='Draft'&&can('content.edit')?actionForm(item,'submit','Submit for review'):''}
    ${item.status==='In review'&&can('content.review')?actionForm(item,'approve','Approve draft'):''}
    ${item.status==='Approved'&&can('content.publish')?actionForm(item,'publish','Publish on website'):''}
    ${item.status==='Published'&&can('content.publish')?actionForm(item,'archive','Archive from website'):''}
    </div></details>`).join('')||'<p>No items yet.</p>';
  return `<section class="panel"><h2>Website content</h2><p class="muted">Draft → In review → Approved → Published. A different account reviews and publishes each revision. Public pages keep the last published version during review.</p>
    <a class="button outline" href="/" target="_blank" rel="noopener">Open college website ↗</a></section>
    <div class="access-grid">${[['program','Programmes'],['event','Events']].map(([kind,label])=>`<section class="panel"><h2>${label}</h2>
    ${can('content.edit')?`<details class="feature-details"><summary>Add ${kind}</summary>${editForm(null,kind)}</details>`:''}
    ${list(kind)}</section>`).join('')}</div>
    <section class="panel"><h2>Publish history</h2><ul class="access-audit">${history.map(h=>`<li>${esc(h.created)} UTC · ${esc(h.actor_name)} · ${esc(h.action)} · ${esc(h.content_id)} · revision ${h.revision}</li>`).join('')||'<li>No changes yet.</li>'}</ul></section>`;
}
