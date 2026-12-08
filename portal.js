import {PracticeRuntime} from './practice/runtime.js?v=international-judge-x';
import {ScienceRuntime} from './science-runtime.js?v=field-a-ten-teams';
const q=s=>document.querySelector(s), root=q('#frames'), frames=new Map();
const config=await fetch(new URL('./practice/synthetic-config.json?v=international-judge-x',import.meta.url)).then(r=>{if(!r.ok)throw Error('Fixture unavailable');return r.json()});
const pin='1234';
const runtime=new PracticeRuntime(config,pin);
window.practiceRuntime=runtime;
const request=runtime.request.bind(runtime);
runtime.request=async (path,options)=>{
  const result=await request(path,options);
  if(path==='/api/auth/logout'){queueMicrotask(()=>window.signOut());}
  return result;
};
let science=null;
const portal=()=>{for(const frame of frames.values())frame.hidden=true;root.hidden=true;q('#portal').hidden=false;};
window.signOut=()=>{
  for(const frame of frames.values())frame.remove();frames.clear();runtime.reset();science?.reset();science=null;window.scienceRuntime=null;
  portal();q('#choose').hidden=true;q('#login').hidden=false;q('#menu').hidden=true;q('#signOut').hidden=true;
  q('form').reset();q('#loginError').textContent='';q('#judgeId').focus();
};
q('form').addEventListener('submit',async event=>{
  event.preventDefault();
  try{
    const judgeId=q('#judgeId').value.trim().toLowerCase();
    const match=/^(js|r4ma)(0[1-8])$/.exec(judgeId);
    if(!match)throw new Error('INVALID_PRACTICE_ID');
    const [,prefix,number]=match, canonicalId='r4ma'+number;
    const {user}=await runtime.request('/api/auth/login',{method:'POST',body:{judgeId:canonicalId,pin:q('#pin').value}});
    const index=config.judges.findIndex(j=>j.judgeId===canonicalId);
    science=new ScienceRuntime(user,index,config);window.scienceRuntime=science;
    q('#who').textContent=user.displayName+' · Field '+String.fromCharCode(65+index);
    q('#pin').value='';q('#login').hidden=true;q('#choose').hidden=false;q('#menu').hidden=false;q('#signOut').hidden=false;
    openCompetition(prefix==='js'?'science':'r4m');
  }catch(error){q('#loginError').textContent='Invalid practice Judge ID or code.'}
});
q('#menu').onclick=portal;
q('#signOut').onclick=()=>window.signOut();
function openCompetition(name){
  if(!science||!runtime.session)return;
  if(!frames.has(name)){
    const f=document.createElement('iframe');
    f.title=name==='r4m'?'R4M Advanced · 11 missions':'Jr. Science';f.sandbox='allow-scripts allow-same-origin allow-modals';f.referrerPolicy='no-referrer';
    f.src=name==='r4m'?'./vendor/accepted/index.html?practice=international-judge-x2':'./science/jr-science/judge-v2/index.html';
    frames.set(name,f);root.append(f);
  }
  for(const [key,f] of frames)f.hidden=key!==name;
  q('#portal').hidden=true;root.hidden=false;
};

for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>openCompetition(b.dataset.open);
