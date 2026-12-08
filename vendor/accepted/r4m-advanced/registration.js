const observers=new WeakMap();
const meta=t=>t?.metadata&&typeof t.metadata==='object'?t.metadata:{};
export const teamNumber=t=>String(t?.teamNumber||'').startsWith('~r4ma-internal:')||meta(t).r4mRegistration?.generatedTeamNumber===true?'':String(t?.teamNumber||'');
export const schoolName=t=>typeof meta(t).schoolName==='string'?meta(t).schoolName.trim():'';
export const registrationIdentity=t=>[teamNumber(t),schoolName(t)].filter(Boolean).join(' · ');
export function registrationColumns(competition,teams=[]){
 if(competition?.moduleId!=='r4m-advanced'&&competition?.id!=='r4m-advanced')return{teamNumber:true,schoolName:false};
 return competition.registrationColumns??{teamNumber:teams.some(t=>t.active!==false&&Boolean(teamNumber(t))),schoolName:teams.some(t=>t.active!==false&&Boolean(schoolName(t)))};
}
export function registrationTitle(competition,teams=[]){const c=registrationColumns(competition,teams);return c.teamNumber?c.schoolName?'Team Number / School Name':'Team Number':c.schoolName?'School Name':'';}
export function registrationRow(row,team){row.dataset.r4mTeamId=team.id;return row;}
export function registrationExportHeaders(headers,config){
 if(config?.id!=='r4m-advanced')return headers;
 const c=registrationColumns(config.registrationCompetition,config.registrationTeams),out=[];
 for(const h of headers){if(h==='Team Number'){if(c.teamNumber)out.push(h);if(c.schoolName)out.push('School Name');}else out.push(h);}return out;
}
export function registrationExportValues(headers,values,team,config){
 if(config?.id!=='r4m-advanced')return values;
 const c=registrationColumns(config.registrationCompetition,config.registrationTeams),out=[];
 headers.forEach((h,i)=>{if(h==='Team Number'){if(c.teamNumber)out.push(teamNumber(team));if(c.schoolName)out.push(schoolName(team));}else out.push(values[i]);});return out;
}

/** Display only. Keys remain UUIDs; no navigation, scoring, storage or HTTP writes. */
export function presentRegistration(root,competition,teams=[]){
 if(!root)return;
 observers.get(root)?.disconnect();observers.delete(root);
 if(competition?.moduleId!=='r4m-advanced')return;
 const owner=root.firstElementChild;
 const columns=registrationColumns(competition,teams),byId=new Map(teams.map(t=>[t.id,t]));
 function decorate(){
  for(const table of root.querySelectorAll('table')){
   const head=table.querySelector('thead tr');if(!head)continue;
   const index=table.dataset.registrationIndex!==undefined?Number(table.dataset.registrationIndex):[...head.children].findIndex(h=>h.textContent.trim()==='Team Number');if(index<0)continue;
   const rows=[...table.querySelectorAll('tbody tr')];
   if(rows.some(r=>r.children.length>1&&!r.dataset.r4mTeamId))continue;
   if(!table.dataset.registrationReady){
    table.dataset.registrationReady='yes';table.dataset.registrationIndex=String(index);table.classList.toggle('r4m-registration-mixed',columns.teamNumber&&columns.schoolName);
    if(!columns.teamNumber||columns.schoolName){
     if(!document.getElementById('r4m-registration-css')){const link=document.createElement('link');link.id='r4m-registration-css';link.rel='stylesheet';link.href='/gm-judge-practice/vendor/accepted/r4m-advanced/registration.css';document.head.append(link);}
     const col=table.querySelector('colgroup')?.children[index];
     if(columns.schoolName){const school=document.createElement('th');school.textContent='School Name';school.className='r4m-registration-school';
      if(columns.teamNumber){head.children[index].after(school);if(col){const c=col.cloneNode();c.className='col-school-name';col.after(c);}}
      else head.children[index].replaceWith(school);
     }else{head.children[index].remove();col?.remove();}
    }
   }
   for(const row of rows){
    if(row.children.length===1){row.children[0].colSpan=head.children.length;continue;}
    if(row.dataset.registrationReady)continue;row.dataset.registrationReady='yes';
    if(columns.schoolName){const t=byId.get(row.dataset.r4mTeamId),cell=document.createElement('td');cell.className='r4m-registration-school';cell.textContent=schoolName(t)||'-';cell.title=schoolName(t);
     if(columns.teamNumber)row.children[index]?.after(cell);else row.children[index]?.replaceWith(cell);
    }else if(!columns.teamNumber)row.children[index]?.remove();
   }
  }
 }
 decorate();const observer=new MutationObserver(()=>{
  // A shared Admin outlet may now belong to another competition/page. Never decorate its replacement.
  if(root.firstElementChild!==owner){observer.disconnect();if(observers.get(root)===observer)observers.delete(root);return;}
  decorate();
 });observer.observe(root,{childList:true,subtree:true});observers.set(root,observer);
}

export function presentRegistrationHeader(valueNode,team,competition,teams=[]){
 if(!valueNode)return;
 const cell=valueNode.closest('.info-cell'),title=registrationTitle(competition,teams);if(!cell)return;
 const variant=Boolean(schoolName(team))||!title;
 if(variant&&!document.getElementById('r4m-registration-css')){const link=document.createElement('link');link.id='r4m-registration-css';link.rel='stylesheet';link.href='/gm-judge-practice/vendor/accepted/r4m-advanced/registration.css';document.head.append(link);}
 cell.classList.toggle('r4m-registration-header-cell',variant);
 cell.closest('.team-grid')?.classList.toggle('r4m-registration-no-identity',!title);
 cell.hidden=!title;const label=cell.querySelector('.info-label');if(label){label.textContent=title||'Team Number';label.title=title;}
 valueNode.textContent=registrationIdentity(team)||'-';valueNode.title=registrationIdentity(team);
}
