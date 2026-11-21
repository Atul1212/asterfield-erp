import {attendancePanel,collectionsPanel} from './overview-charts.mjs';
import {campusTotals} from './campus-overview.mjs';
import {targetText} from './campus-report.mjs';

function selectPoint(point){
  const panel=point.closest('[data-plot]'),index=point.dataset.plotPoint;
  if(point.getAttribute('aria-pressed')==='true')return;
  for(const p of panel.querySelectorAll('[data-plot-point]')){
    const active=p===point;
    p.setAttribute('aria-pressed',String(active));p.setAttribute('tabindex',active?'0':'-1');
  }
  for(const detail of panel.querySelectorAll('[data-plot-detail]'))detail.hidden=detail.dataset.plotDetail!==index;
}
function filterGrid(panel){
  const name=panel.querySelector('[data-matrix-search]').value.trim().toLowerCase();
  const date=panel.querySelector('[data-matrix-date]').value,mark=panel.querySelector('[data-matrix-mark]').value;
  panel.classList.toggle('single-day',Boolean(date));
  let students=0,marks=0;
  for(const header of panel.querySelectorAll('th[data-day]'))header.hidden=!!date&&header.dataset.day!==date;
  for(const row of panel.querySelectorAll('[data-student]')){
    let matches=0;
    for(const cell of row.querySelectorAll('td')){
      cell.hidden=!!date&&cell.dataset.day!==date;
      const link=cell.querySelector('.matrix-cell');
      const matching=!mark||link.classList.contains(mark);
      cell.classList.toggle('muted-mark',!matching);
      link.tabIndex=matching?0:-1;
      if(matching&&!cell.hidden)matches++;
    }
    row.hidden=!row.dataset.student.includes(name)||!matches;
    if(!row.hidden){students++;marks+=matches;}
  }
  const count=(n,word)=>n+' '+word+(n===1?'':'s');
  panel.querySelector('[data-matrix-count]').textContent=students?count(students,'student')+' · '+count(marks,'matching mark'):'No marks match these filters.';
}

export function wireOverview(view,getSnapshot,saveWeek){
  function replacePanel(panel,html,focus){
    const template=document.createElement('template');template.innerHTML=html;
    const next=template.content.firstElementChild;panel.replaceWith(next);
    next.querySelector(focus)?.focus({preventScroll:true});
  }
  view.addEventListener('pointerover',event=>{
    const p=event.target.closest('[data-plot-point]');if(p&&event.pointerType==='mouse')selectPoint(p);
  });
  view.addEventListener('focusin',event=>{
    const p=event.target.closest('[data-plot-point]');if(p)selectPoint(p);
  });
  view.addEventListener('keydown',event=>{
    if(event.key==='Escape'){const disclosure=view.querySelector('.metric-breakdown[open]');if(disclosure){disclosure.open=false;disclosure.querySelector('summary').focus();return;}}
    const p=event.target.closest('[data-plot-point]');if(!p)return;
    const points=[...p.closest('svg').querySelectorAll('[data-plot-point]')],i=points.indexOf(p);
    const moves={ArrowLeft:Math.max(0,i-1),ArrowRight:Math.min(points.length-1,i+1),Home:0,End:points.length-1,Enter:i,' ':i};
    if(!Object.hasOwn(moves,event.key))return;
    event.preventDefault();const next=points[moves[event.key]];selectPoint(next);next.focus({preventScroll:true});
  });
  view.addEventListener('click',event=>{
    const jump=event.target.closest('[data-report-jump]');
    if(jump){
      const heading=view.querySelector('[data-report-section="'+jump.dataset.reportJump+'"] h2');
      heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});return;
    }
    const course=event.target.closest('[data-course-pick],[data-course-sector]');
    if(course){
      const index=course.dataset.coursePick??course.dataset.courseSector,scope=course.closest('.course-mix');
      for(const button of scope.querySelectorAll('[data-course-pick]'))button.setAttribute('aria-pressed',String(button.dataset.coursePick===index));
      for(const arc of scope.querySelectorAll('[data-course-sector]'))arc.classList.toggle('selected',arc.dataset.courseSector===index);
      for(const detail of scope.querySelectorAll('[data-course-detail]'))detail.hidden=detail.dataset.courseDetail!==index;
      return;
    }
    const p=event.target.closest('[data-plot-point]');if(p){selectPoint(p);return;}
    const pick=event.target.closest('[data-flow-pick]');
    if(pick){const select=view.querySelector('#flow-module');select.value=pick.dataset.flowPick;select.dispatchEvent(new Event('change',{bubbles:true}));select.focus({preventScroll:true});return;}
    const disclosure=view.querySelector('.metric-breakdown[open]');if(disclosure&&!disclosure.contains(event.target))disclosure.open=false;
    const stage=event.target.closest('[data-journey-stage]');
    if(stage){
      const scope=stage.closest('[data-journey]');
      for(const item of scope.querySelectorAll('[data-journey-stage]'))item.setAttribute('aria-pressed',String(item===stage));
      for(const d of scope.querySelectorAll('[data-journey-detail]'))d.hidden=d.dataset.journeyDetail!==stage.dataset.journeyStage;
      return;
    }
    const btn=event.target.closest('[data-fee-mode]');
    if(btn&&btn.getAttribute('aria-pressed')!=='true'){
      const panel=btn.closest('[data-plot]'),snapshot=getSnapshot(),{billed,paid}=campusTotals(snapshot);
      const active=panel.querySelector('[data-plot-point][aria-pressed=true]');
      replacePanel(panel,collectionsPanel(snapshot,billed,paid,btn.dataset.feeMode,Number(active?.dataset.plotPoint??-1)),'[data-fee-mode][aria-pressed=true]');
    }
  });
  view.addEventListener('change',event=>{
    const control=event.target;
    if(control.matches('[data-matrix-date],[data-matrix-mark]')){filterGrid(control.closest('.attendance-matrix'));return;}
    if(!control.matches('[data-attendance-period],[data-compare-week]'))return;
    const panel=control.closest('[data-plot]'),week=panel.querySelector('[data-attendance-period]').value;
    const compare=panel.querySelector('[data-compare-week]')?.checked||false;
    const snapshot=getSnapshot(),{roll,roster}=campusTotals(snapshot),period=control.hasAttribute('data-attendance-period');
    const selected=panel.querySelector('[data-plot-point][aria-pressed=true]')?.dataset.date;
    saveWeek(week);
    replacePanel(panel,attendancePanel(roll,roster,snapshot.snapshotDate,week,compare,period?undefined:selected),period?'[data-attendance-period]':'[data-compare-week]');
  });
  view.addEventListener('input',event=>{
    if(event.target.matches('[data-planning-target]')){
      const slider=event.target,scope=slider.closest('.planning-target'),mark=scope.querySelector('[data-target-mark]');
      mark.setAttribute('x1',slider.value);mark.setAttribute('x2',slider.value);
      scope.querySelector('output').textContent=slider.value+'%';slider.setAttribute('aria-valuetext',slider.value+' percent');
      scope.querySelector('[data-target-gap]').textContent=targetText(Number(slider.dataset.actual),Number(slider.value));
    }
    if(event.target.matches('[data-matrix-search]'))filterGrid(event.target.closest('.attendance-matrix'));
  });
}
