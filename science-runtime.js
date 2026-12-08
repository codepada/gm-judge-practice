import {MemoryStorage} from './practice/runtime.js';
import {calculateJrScienceScore,validateJrScienceFinalInput,JR_SCIENCE_RULE_VERSION as ruleVersion} from './science/scoring.js';
const fail=(code)=>{throw new Error(code)};
export class ScienceRuntime {
  constructor(user,index,config){
    this.user=user; this.storage=new MemoryStorage();
    const field=String.fromCharCode(65+index), id='practice-science';
    this.competition={id,eventId:'practice-event',moduleId:'jr-science',ruleVersion,active:true,status:'ACTIVE',name:'Jr. Science',settings:{activeMission:'C1'}};
    const fieldTeams=['Curiosity Crew','Discovery Sparks','Bright Horizons','Orbit Explorers','Newton Navigators','Lab Trailblazers','Science Voyagers','Photon Pioneers'];
    const practiceA=['Curiosity Crew','Quantum Quest','Nova Makers','Gravity Guild','Photon Forge','Circuit Explorers','Momentum Lab','Vector Voyagers','Solar Sprockets','Cosmic Catalysts'];
    const names=field==='A'?practiceA:[fieldTeams[index]];
    this.teams=names.map((name,n)=>{
      const code=field+String(n+1).padStart(2,'0');
      return {id:'science-'+field+'-'+String(n+1).padStart(2,'0'),eventId:'practice-event',competitionId:id,active:true,teamNumber:'JS-'+code,name,country:'THAILAND',metadata:{competitionField:field,tableNumber:'JS'+code,importOrder:n+1}};
    });
    this.assignment={id:'science-assignment-'+user.id,userId:user.id,competitionId:id,eventId:'practice-event',teamIds:this.teams.map(t=>t.id),active:true,scoringGroup:null};
    this.session={id:'science-'+crypto.randomUUID(),userId:user.id,activeAssignmentId:this.assignment.id};
    this.drafts=new Map();this.results=new Map();this.locks=new Set();this.c1RoundConfirmed=false;
  }
  reset(){this.user=null;this.storage.clear();this.drafts.clear();this.results.clear();this.locks.clear();}
  progress(){
    const total=this.teams.length,completed=this.teams.filter(team=>{
      const r=this.results.get(team.id);
      const c=this.drafts.get(team.id)?.payload?.challenge1;
      return Boolean(r || (c?.confirmed===true&&c.inspection?.result==='PASSED'&&c.signature&&Number.isFinite(c.scoreInput?.transportedProjectiles)));
    }).length;
    return {c1RoundConfirmed:this.c1RoundConfirmed,hasConfirmation:this.c1RoundConfirmed,completed,total};
  }
  async request(path,options){return structuredClone(this.handle(path,options));}
  handle(path,{method='GET',body:b={}}={}){
    if(!this.user)fail('UNAUTHENTICATED');
    if(!path.startsWith('/api/')) fail('PRACTICE_UNSUPPORTED_API');
    const {pathname:p,searchParams:q}=new URL(path,'https://practice.invalid');
    const {user,session,assignment,competition,teams}=this;
    if(p==='/api/session/restore'&&method==='GET') return {user,session};
    if(p==='/api/assignments'&&method==='GET') return [assignment];
    if(p==='/api/competitions'&&method==='GET') return [competition];
    if(p==='/api/session/assignment'&&method==='POST'){if(b.assignmentId!==assignment.id)fail('FORBIDDEN');return assignment;}
    if(p==='/api/auth/logout'&&method==='POST') return {loggedOut:true};
    if(['/api/judge/roster','/api/modules/jr-science/progress'].includes(p)&&method==='GET'){
      if(q.get('assignmentId')!==assignment.id)fail('FORBIDDEN');
      if(p.endsWith('/progress')) return this.progress();
      return {assignment,competition,teams,rows:[...this.results.values()],drafts:[...this.drafts.values()],progress:this.progress()};
    }
    if(p==='/api/modules/jr-science/competition-1/confirm'&&method==='POST'){
      if(b.assignmentId!==assignment.id||this.progress().completed!==teams.length) fail('ROUND_NOT_READY');
      this.c1RoundConfirmed=true; return this.progress();
    }
    const teamId=b.teamId||q.get('teamId'), team=teams.find(t=>t.id===teamId);
    if(!team)fail('FORBIDDEN');
    if(p==='/api/locks/acquire'&&method==='POST'){this.locks.add(teamId);return {teamId,acquired:true};}
    if(p==='/api/locks/release'&&method==='POST'){this.locks.delete(teamId);return {teamId,released:true};}
    if(p==='/api/drafts/latest'&&method==='GET')return this.drafts.get(teamId)||null;
    if(!this.locks.has(teamId))fail('LOCK_REQUIRED');
    if(p==='/api/locks/heartbeat'&&method==='POST')return {teamId,acquired:true};
    if(p==='/api/inspections'&&method==='POST')return {teamId,revision:1};
    if(p==='/api/drafts'&&method==='POST'){
      const old=this.drafts.get(teamId);
      if(b.ruleVersion!==ruleVersion||b.competitionId!==competition.id||b.moduleId!=='jr-science'||b.revision!==(old?.revision||0)+1)fail('DRAFT_CONFLICT');
      const draft={...structuredClone(b),userId:user.id};this.drafts.set(teamId,draft);return draft;
    }
    if(p==='/api/modules/jr-science/submit'&&method==='POST'){
      const old=this.results.get(teamId);
      if(old?.submissionId===b.submissionId){
        if(JSON.stringify(old.rawInput)!==JSON.stringify(b.rawInput))fail('SUBMISSION_CONFLICT');
        return old.receipt;
      }
      const outcome=b.terminalOutcome||'NORMAL';
      if(!['NORMAL','ZERO_TRANSPORTED','NOT_QUALIFIED'].includes(outcome)||!b.submissionId||(old?.submissionId||null)!==(b.baseSubmissionId||null)||b.expectedDraftRevision!==(this.drafts.get(teamId)?.revision||0))fail('SUBMISSION_CONFLICT');
      if(outcome!=='NORMAL'&&b.terminalConfirmed!==true)fail('TERMINAL_CONFIRMATION_REQUIRED');
      if(outcome==='NOT_QUALIFIED'&&b.rawInput?.challenge1?.inspection?.result!=='NOT_QUALIFIED')fail('NOT_QUALIFIED_REQUIRED');
      if(outcome==='ZERO_TRANSPORTED'&&!(b.rawInput?.challenge1?.scoreInput?.transportedProjectiles===0&&b.rawInput?.challenge1?.signature&&b.rawInput?.challenge1?.inspection?.result==='PASSED'))fail('ZERO_TRANSPORTED_EVIDENCE_REQUIRED');
      const scoreResult=outcome==='NORMAL'?validateJrScienceFinalInput(b.rawInput,ruleVersion):calculateJrScienceScore(b.rawInput,ruleVersion);
      if(outcome!=='NORMAL'&&scoreResult.totalScore!==0)fail('EXPECTED_TERMINAL_ZERO');
      const terminal=outcome==='NORMAL'?undefined:{outcome,c2ParticipationRequired:false};
      const payload={rawInput:b.rawInput,totalScore:scoreResult.totalScore,calculated:scoreResult.calculated,scoring:{outcome},terminal};
      const score={submissionId:b.submissionId,teamId,userId:user.id,sessionId:session.id,eventId:competition.eventId,competitionId:competition.id,moduleId:'jr-science',ruleVersion,status:'ACCEPTED',payload};
      const receipt={score,scoreResult:{...scoreResult,rawInput:b.rawInput}};
      this.results.set(teamId,{teamId,submissionId:b.submissionId,score:payload.totalScore,ruleVersion,rawInput:payload.rawInput,calculated:payload.calculated,status:'SUBMITTED',jrScience:{outcome,terminal,officialStatus:'ACCEPTED',officialId:b.submissionId,officialJudgeUserId:user.id,previousSubmissionId:old?.submissionId||null,officialDraftRevision:b.expectedDraftRevision+1},receipt});
      this.drafts.set(teamId,{teamId,revision:b.expectedDraftRevision+1,ruleVersion,payload:b.rawInput});return receipt;
    }
    fail('PRACTICE_UNSUPPORTED_API:'+p);
  }
}
