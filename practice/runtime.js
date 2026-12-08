import {calculateScore, RULE_VERSION,assertCurrentM4ScoringModel,M4_SCORING_MODEL_REVISION} from './m4-authority/scoring.js?practice=1.0.2';
import {colorPassLimit, M2_COLOR_FIELDS, validSelectiveReview, carLotteryDraftIdentity} from '../vendor/accepted/r4m-advanced/judge/car-lottery-draft.js?practice=1.0.2';
import {officialCorrectionChanged} from './m4-authority/correction.js?practice=1.0.2';
import {officialEditContent} from '../vendor/accepted/r4m-advanced/judge/official-edit.js?practice=1.0.2';
import {r4mRecoveryEqual as equal, r4mRecoveryCanonical as canonical, r4mSha256Hex as digest} from './hash.js?practice=1.0.2';
import {practicePassword} from './settings.js?practice=1.0.2';
import {practiceCompetitionProjection} from './maximum-projection.js?practice=1.0.2';

const copy = value => value == null ? value : structuredClone(value);
const now = () => new Date().toISOString();
export const ACK_STATEMENT='ข้าพเจ้าได้รับทราบผลคะแนนการแข่งขันที่กรรมการแสดงให้ตรวจสอบแล้ว การลงลายเซ็นนี้เป็นการรับทราบผลคะแนน มิได้หมายถึงการยอมรับหรือรับรองว่าคะแนนดังกล่าวถูกต้อง';
export function fail(code, status=409, data) { throw Object.assign(new Error(code), {status, data}); }
export class MemoryStorage {
  #data = new Map();
  get length(){return this.#data.size;}
  key(index){return [...this.#data.keys()][index] ?? null;}
  getItem(key){return this.#data.get(String(key)) ?? null;}
  setItem(key,value){this.#data.set(String(key),String(value));}
  removeItem(key){this.#data.delete(String(key));}
  clear(){this.#data.clear();}
}

// Practice simulation only: no networking, database, cookies or browser storage.
export class PracticeRuntime {
  constructor(config, password=practicePassword) {
    this.config=copy(config); this.password=password; this.generation=0; this.serial=0;
    this.instance=globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    this.storage=new MemoryStorage(); this.calls=[]; this.queue=Promise.resolve();
    if(config.competition?.ruleVersion!==RULE_VERSION || config.lottery?.mode!=='FIXED') fail('PRACTICE_CONFIG_INVALID');
    const ids=config.judges.flatMap(j=>j.teamIds);
    if(config.teams.length!==86 || config.judges.length!==8 || new Set(ids).size!==86 || ids.length!==86) fail('PRACTICE_ROSTER_INVALID');
    this.reset();
  }
  id(kind){return `practice-${this.instance}-${this.generation}-${kind}-${++this.serial}`;}
  reset(){
    this.generation++; this.session=null; this.user=null; this.storage.clear();this.queue=Promise.resolve();
    for(const k of ['drafts','locks','runs','results','preparations','acks','operations','cancelled','cancellationRequests'])this[k]=new Map();
    this.history=[];
  }
  assignment(judge=this.user){
    if(!judge)fail('UNAUTHENTICATED',401);
    const j=this.config.judges.find(j=>j.id===judge.id);if(!j)fail('FORBIDDEN',403);
    return {id:`assignment-${j.id}`,userId:j.id,eventId:this.config.competition.eventId,competitionId:this.config.competition.id,
      categoryId:null,category:'Competition Catalog',active:true,teamIds:[...j.teamIds],scoringGroup:null};
  }
  requireSession(){if(!this.session||Date.parse(this.session.expiresAt)<=Date.now())fail('UNAUTHENTICATED',401);}
  team(id){this.requireSession();const a=this.assignment();const t=this.config.teams.find(t=>t.id===id);if(!t||!a.teamIds.includes(id))fail('FORBIDDEN',403);return t;}
  active(id){const t=this.team(id);if(this.session.activeAssignmentId!==this.assignment().id)fail('ASSIGNMENT_NOT_ACTIVE',403);return t;}
  scope(scope){const t=this.active(scope?.teamId);if(scope.competitionId!==t.competitionId||scope.categoryId!==t.categoryId)fail('FORBIDDEN',403);return t;}
  scopedBody(b){const t=this.active(b.teamId);if(b.competitionId!==t.competitionId||b.eventId!==t.eventId||b.categoryId!==t.categoryId||b.moduleId!=='r4m-advanced'||b.ruleVersion!==RULE_VERSION)fail('PRACTICE_SCOPE_INVALID',403);return t;}
  run(t){if(!this.runs.has(t.id))this.runs.set(t.id,{...this.scopeOf(t),runId:this.id('run'),runRevision:1});return this.runs.get(t.id);}
  scopeOf(t){return{competitionId:t.competitionId,categoryId:t.categoryId,teamId:t.id};}
  requireLock(t){const lock=this.locks.get(t.id);if(lock?.sessionId!==this.session.id)fail('LOCK_REQUIRED');}
  publication(){return{publicationId:'practice-fixed-publication',competitionId:this.config.competition.id,revision:1,order:[...this.config.lottery.order],publisherId:'practice-publisher',publishedAt:'2026-12-01T00:00:00.000Z',auditId:'practice-not-an-audit'};}
  lottery(t){const r=this.run(t),p=this.publication();return{competitionId:t.competitionId,mode:'FIXED',revision:1,publicationId:p.publicationId,publication:p,locked:true,bound:true,...r,scope:this.scopeOf(t),draw:{randomId:`practice-draw-${r.runId}`,revision:1,scope:this.scopeOf(t),slotOrder:[...p.order]}};}
  rows(){return this.assignment().teamIds.map(id=>{
    const t=this.team(id),s=this.results.get(id),r=this.run(t);
    return{teamId:id,status:s?'SUBMITTED':'NOT_STARTED',score:s?.payload.totalScore??null,
      submissionId:s?.submissionId??null,ruleVersion:RULE_VERSION,submittedTime:s?.createdAt??null,
      ...(s?{operationType:s.payload.operationType??'NORMAL'}:{}),
      zeroScoreContext:{runId:r.runId,runRevision:r.runRevision,expectedScoreRevision:s?.scoreRevision??0,expectedSubmissionId:s?.submissionId??null}};
  });}
  official(t){
    const result=this.results.get(t.id);if(!result)return null;
    const r=this.run(t),lot=this.lottery(t),s=copy(result),rev=s.scoreRevision;
    const operationType=s.payload.operationType??'NORMAL';
    s.officialResult={resultId:s.resultId,scoreRevision:rev,operationType,runId:r.runId,runRevision:r.runRevision};
    s.editBaseline={submissionId:s.submissionId,...s.officialResult,resetGeneration:String(this.generation),...this.scopeOf(t),
      lottery:{mode:'FIXED',drawId:lot.draw.randomId,drawRevision:1,publicationId:lot.publicationId,publicationRevision:1,order:lot.draw.slotOrder},evidenceRevision:operationType==='ZERO_SCORE'?null:rev,carLotteryChecks:[...s.carLotteryChecks]};
    return s;
  }
  validateInput(raw,checks){
    if(!raw||typeof raw!=='object'||!raw.missions||!raw.penalties)fail('INVALID_RAW_INPUT',400);
    if(Object.keys(raw.missions).some(m=>!this.config.competition.settings.enabledMissions.includes(m)))fail('DISABLED_MISSION_INPUT',400);
    const result=calculateScore(raw);const m=raw.missions.M2||{};
    if(checks!==null && (!Array.isArray(checks)||checks.length!==9||checks.some(c=>!['PASS','FAIL'].includes(c))))fail('R4M_CAR_LOTTERY_OUTCOME_REQUIRED',400);
    const selected=['dAreaCount','parkNonCaCount',...Object.values(M2_COLOR_FIELDS)].reduce((n,k)=>n+Number(m[k]||0),0);
    if(selected>(checks||[]).filter(c=>c==='PASS').length)fail('R4M_M2_SELECTION_EXCEEDS_PASSED_CARS');
    for(const k of Object.values(M2_COLOR_FIELDS))if(Number(m[k]||0)>colorPassLimit(k,this.config.lottery.order,checks||[]))fail('M2_COLOR_COUNT_EXCEEDS_PASS');
    if(raw.totalRobotWeight!==null && raw.totalRobotWeight!==undefined && (!Number.isSafeInteger(raw.totalRobotWeight)||raw.totalRobotWeight<0))fail('INVALID_TOTAL_WEIGHT_GRAMS',400);
    // Exact accepted hundredths precision rule (submissionPreparation.ts:143-151).
    const seconds=raw.completionTimeSeconds??0,hundredths=Math.round(seconds*100);
    if(typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<0||!Number.isSafeInteger(hundredths*10)||Math.abs(seconds*100-hundredths)>Number.EPSILON*Math.max(1,Math.abs(seconds*100)))fail('INVALID_COMPLETION_TIME',400);
    return result;
  }
  fingerprint(value){return digest(JSON.stringify(canonical(value)));}
  async memo(type,key,body,work){
    const epoch=this.generation;
    if(typeof key!=='string'||!key)fail('OPERATION_KEY_REQUIRED',400);
    const id=`${this.session.id}:${type}:${key}`,old=this.operations.get(id);
    if(old){if(!equal(old.body,body))fail('CONFLICTING_RETRY');return{...copy(old.result),idempotent:true};}
    const result=await work();if(epoch!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');this.operations.set(id,{body:copy(body),result:copy(result),type});return result;
  }
  request(path,options={}){
    const generation=this.generation,sessionId=this.session?.id;const work=async()=>{
      if(generation!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');
      if(sessionId&&sessionId!==this.session?.id)fail('UNAUTHENTICATED',401);
      const result=await this.handle(path,options);
      if(generation!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');return copy(result);
    };
    const pending=this.queue.then(work);this.queue=pending.catch(()=>{});return pending;
  }
  async handle(path,{method='GET',body:b={},headers={}}={}){
    // Reject absolute URLs, protocol-relative URLs and every unimplemented route.
    if(typeof path!=='string'||!path.startsWith('/api/')||path.startsWith('//'))fail('PRACTICE_UNSUPPORTED_API',404);
    const u=new URL(path,'https://practice.invalid'),p=u.pathname,q=u.searchParams,c=this.config.competition;
    this.calls.push({method,path:p,generation:this.generation});
    if(p==='/api/auth/login'&&method==='POST'){
      const j=this.config.judges.find(j=>j.judgeId===b.judgeId);
      if(!j||b.pin!==this.password)fail('INVALID_CREDENTIALS',401);
      if(this.session&&Date.parse(this.session.expiresAt)>Date.now())fail('JUDGE_SESSION_ALREADY_ACTIVE');
      if(this.session)this.locks.clear();
      this.user={id:j.id,judgeId:j.judgeId,displayName:j.displayName,role:'JUDGE'};
      this.session={id:this.id('session'),userId:j.id,role:'JUDGE',activeAssignmentId:null,expiresAt:new Date(Date.now()+12*3600000).toISOString(),createdAt:now()};
      return{user:this.user,session:this.session};
    }
    if(p==='/api/auth/logout'&&method==='POST'){this.locks.clear();this.session=null;this.user=null;return{loggedOut:true};}
    this.requireSession();
    if(p==='/api/session/restore'&&method==='GET')return{user:this.user,session:this.session};
    if(p==='/api/assignments'&&method==='GET')return[this.assignment()];
    if(p==='/api/competitions'&&method==='GET')return[practiceCompetitionProjection(c)];
    if(p==='/api/categories'&&method==='GET')return this.config.categories;
    if(p.endsWith('/r4m-advanced/reset-generation')&&method==='GET'){
      if(p!==`/api/competitions/${c.id}/r4m-advanced/reset-generation`)fail('FORBIDDEN',403);
      return{competitionId:c.id,sessionId:this.session.id,generation:String(this.generation),enabled:true};
    }
    const protectedPath=/^\/api\/(session\/assignment|locks|drafts|submissions|inspections|r4m-advanced|competitions\/)/.test(p);
    if(protectedPath&&(headers['x-r4m-reset-generation']!==String(this.generation)||headers['x-r4m-competition-id']!==c.id))fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');
    if(p==='/api/session/assignment'&&method==='POST'){
      if(b.assignmentId!==this.assignment().id)fail('FORBIDDEN',403);this.session.activeAssignmentId=b.assignmentId;return this.assignment();
    }
    if(p==='/api/judge/roster'&&method==='GET'){
      if(q.get('assignmentId')!==this.assignment().id)fail('FORBIDDEN',403);
      return{assignment:this.assignment(),competition:practiceCompetitionProjection(c),teams:this.config.teams.filter(t=>this.assignment().teamIds.includes(t.id)).map(t=>({...t,status:this.results.has(t.id)?'SUBMITTED':'NOT_STARTED'})),rows:this.rows(),inspections:[],drafts:[],inspectionRequirement:'NOT_REQUIRED'};
    }
    if(p==='/api/teams'&&method==='GET'){if(q.get('competitionId')!==c.id)fail('FORBIDDEN',403);return this.config.teams.filter(t=>this.assignment().teamIds.includes(t.id));}
    if(p==='/api/modules/r4m-advanced/results'&&method==='GET'){if(q.get('competitionId')!==c.id)fail('FORBIDDEN',403);return{rows:this.rows()};}
    if(p==='/api/inspections'){
      if(method==='POST')fail('PRACTICE_INSPECTION_DISABLED');
      if(method!=='GET')fail('PRACTICE_UNSUPPORTED_API',404);
      if(q.has('teamId')){this.team(q.get('teamId'));return{latest:null,records:[]};}
      if(q.get('competitionId')!==c.id)fail('FORBIDDEN',403);return[];
    }
    if(p==='/api/r4m-advanced/zero-score'&&method==='POST')return this.zeroScore(b);
    if(p.startsWith('/api/locks/')&&method==='POST'){
      const t=this.active(b.teamId),action=p.split('/').at(-1);
      if(action==='acquire'){const lock={teamId:t.id,userId:this.user.id,sessionId:this.session.id,r4mLotteryContext:this.run(t)};this.locks.set(t.id,lock);return lock;}
      if(action==='release'){this.locks.delete(t.id);return{released:true};}
      if(action==='heartbeat'){this.requireLock(t);return this.locks.get(t.id);}
    }
    if(p===`/api/competitions/${c.id}/r4m-advanced/lottery`&&method==='GET')return{competitionId:c.id,mode:'FIXED',revision:1,publicationId:this.publication().publicationId,publication:this.publication(),locked:true};
    if(p===`/api/competitions/${c.id}/r4m-advanced/lottery/effective`&&method==='GET'){
      const t=this.active(q.get('teamId'));if(this.run(t).runId!==q.get('runId'))fail('R4M_LOTTERY_BINDING_INVALID');return this.lottery(t);
    }
    if(p==='/api/drafts/latest'&&method==='GET'){
      const t=this.active(q.get('teamId'));if(q.get('moduleId')!=='r4m-advanced'||q.get('ruleVersion')!==RULE_VERSION)fail('PRACTICE_SCOPE_INVALID',403);
      return this.drafts.get(`${this.user.id}:${t.id}`)||null;
    }
    if(p==='/api/drafts'&&method==='POST'){
      const t=this.scopedBody(b);this.requireLock(t);const key=`${this.user.id}:${t.id}`,old=this.drafts.get(key);
      if(!Number.isSafeInteger(b.revision)||b.revision!==(old?.revision||0)+1){if(old?.revision===b.revision&&equal(old.payload,b.payload))return old;fail('DRAFT_REVISION_CONFLICT');}
      const incoming=b.payload?.rawInput?.missions?.M4,previous=old?.payload?.rawInput?.missions?.M4;
      if(previous?.m4ScoringModelRevision===M4_SCORING_MODEL_REVISION&&incoming?.m4ScoringModelRevision!==M4_SCORING_MODEL_REVISION)fail('INVALID_M4_SCORING_MODEL_DOWNGRADE',400);
      calculateScore(b.payload?.rawInput);const draft={...copy(b),id:old?.id||this.id('draft'),userId:this.user.id,sessionId:this.session.id,createdAt:old?.createdAt||now(),updatedAt:now()};this.drafts.set(key,draft);return draft;
    }
    if(p==='/api/submissions'&&method==='GET'){const t=this.active(q.get('teamId'));if(q.get('moduleId')!=='r4m-advanced')fail('PRACTICE_SCOPE_INVALID',403);return this.official(t);}
    if(p==='/api/r4m-advanced/preparations/prepare'&&method==='POST')return this.prepare(b);
    if(p==='/api/r4m-advanced/preparations/acknowledgements/validate'&&method==='POST')return this.ack(b);
    if(p==='/api/r4m-advanced/preparations/operations/status'&&method==='POST')return this.status(b);
    if(p==='/api/r4m-advanced/preparations/operations/cancel'&&method==='POST')return this.cancel(b);
    if(p==='/api/submissions'&&method==='POST')return this.commit(b);
    fail('PRACTICE_UNSUPPORTED_API',404,{method,path:p});
  }
  async zeroScore(b){
    if(this.config.competition.settings.judgeXEnabled!==true)fail('R4M_JUDGE_X_DISABLED');
    const t=this.scope(b.scope),epoch=this.generation,actorId=this.user.id,sessionId=this.session.id;
    if(!/^[A-Za-z0-9._~-]{16,128}$/.test(b.operationKey??'')||
      !Number.isSafeInteger(b.runRevision)||b.runRevision<1||
      !Number.isSafeInteger(b.expectedScoreRevision)||b.expectedScoreRevision<0||
      (b.expectedScoreRevision===0?b.expectedSubmissionId!==null:typeof b.expectedSubmissionId!=='string'||!b.expectedSubmissionId)||
      (b.correctionReason!==undefined&&(typeof b.correctionReason!=='string'||!b.correctionReason.trim()||b.correctionReason.length>1000))||
      (b.expectedScoreRevision>0&&!b.correctionReason))fail('R4M_ADV_ZERO_SCORE_REQUEST_INVALID',400);
    return this.memo('ZERO_SCORE',b.operationKey,b,async()=>{
      this.requireLock(t);
      const r=this.run(t),old=this.results.get(t.id);
      if(b.runId!==r.runId||b.runRevision!==r.runRevision)fail('R4M_ADV_ZERO_SCORE_RUN_REVISION_STALE');
      if(b.expectedScoreRevision!==(old?.scoreRevision??0)||b.expectedSubmissionId!==(old?.submissionId??null))fail('R4M_ADV_ZERO_SCORE_RESULT_CONFLICT');
      const submissionId='r4m-adv-zero-'+await digest(`R4M_ADVANCED_ZERO_SCORE\0${actorId}\0${b.operationKey}`);
      if(epoch!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');
      const operationType='ZERO_SCORE',operationId='r4m-advanced:ZERO_SCORE:'+this.id('zero');
      const resultId=old?.resultId??this.id('result'),scoreRevision=b.expectedScoreRevision+1,createdAt=now(),scope=this.scopeOf(t);
      const {runId,runRevision}=r;
      const payload={totalScore:0,operationType,resultId,runId,runRevision,scoreRevision};
      const revision={...scope,scoreRevisionId:this.id('revision'),resultId,submissionId,runId,runRevision,
        evidenceRevision:null,operationType,scoreRevision,previousSubmissionId:b.expectedSubmissionId,
        actorId,sessionId,createdAt,reason:b.correctionReason?.trim()??null};
      const score={id:this.id('score'),submissionId,...scope,userId:actorId,sessionId,eventId:t.eventId,moduleId:'r4m-advanced',
        ruleVersion:RULE_VERSION,status:'ACCEPTED',payload,createdAt,scoreRevision,resultId,
        carLotteryChecks:Array(9).fill('UNASSESSED'),practiceOnly:true};
      this.results.set(t.id,copy(score));this.history.push(copy(score));this.drafts.delete(`${actorId}:${t.id}`);
      return{score,revision,operationId,operationType,teamId:t.id,runId,resultId,scoreRevision,idempotent:false,practiceOnly:true};
    });
  }
  async prepare(b){
    const epoch=this.generation,t=this.scope(b.scope);this.requireLock(t);const r=this.run(t);
    return this.memo('PREPARE',b.operationKey,b,async()=>{
      if(this.cancelled.has(`${this.user.id}:${b.operationKey}`))fail('R4M_PREPARE_CANCELLED');
      try{assertCurrentM4ScoringModel(b.payload?.rawInput);}catch(e){fail(e.message,400);}
      const raw=b.payload?.rawInput,checks=b.carLotteryChecks==null?Array(9).fill('FAIL'):b.carLotteryChecks,calculated=this.validateInput(raw,checks);
      const draft=this.drafts.get(`${this.user.id}:${t.id}`);if(!draft||!equal(draft.payload.rawInput,raw))fail('DRAFT_REVISION_CONFLICT');
      const old=this.results.get(t.id),review=draft.payload.correctionReview?.assessment;
      if(review&&(review.reviewKeys?.length||!validSelectiveReview(review,raw.missions.M2||{},this.config.lottery.order)))fail('M2_REVIEW_INCOMPLETE');
      if(old){
        if(draft.payload.correctionBaseSubmissionId!==old.submissionId)fail('OFFICIAL_BASELINE_STALE');
        const proof=draft.payload.correctionReview;
        if(proof&&old.payload.operationType!=='ZERO_SCORE'){const identity=carLotteryDraftIdentity({competition:this.config.competition,team:t,judgeId:this.user.id,sessionId:this.session.id,resetIdentity:{competitionId:t.competitionId,sessionId:this.session.id,generation:String(this.generation)},lottery:this.lottery(t),context:r,submissionId:old.submissionId});if(proof.schemaVersion!==1||!equal(proof.identity,identity)||proof.baselineContent!==JSON.stringify(officialEditContent(old.payload.rawInput)))fail('CORRECTION_REVIEW_SCOPE_INVALID');}
        if(old.payload.operationType!=='ZERO_SCORE'){
          if(!officialCorrectionChanged(old.payload.rawInput,raw,old.carLotteryChecks,checks))fail('NO_SCORING_CHANGES');
          if(old.payload.rawInput.studentSignature===raw.studentSignature)fail('FRESH_SIGNATURE_REQUIRED');
        }
      }
      const preparation={preparationId:this.id('prepare'),proposedSubmissionId:this.id('submission'),proposedScoreRevision:(old?.scoreRevision||0)+1,displayedScoreFingerprint:await this.fingerprint(calculated),runId:r.runId,runRevision:r.runRevision,scope:this.scopeOf(t)};
      if(epoch!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');
      this.preparations.set(preparation.preparationId,{preparation,raw:copy(raw),checks:copy(checks),draftRevision:draft.revision,actorId:this.user.id,sessionId:this.session.id,request:copy(b),base:old?.submissionId??null,cancelled:false});
      return{persisted:true,practiceOnly:true,preparation};
    });
  }
  async ack(b){
    const t=this.scope(b.scope);this.requireLock(t);const p=this.preparations.get(b.preparationId);
    if(!p||p.cancelled||p.sessionId!==this.session.id||p.actorId!==this.user.id||b.runId!==p.preparation.runId)fail('PREPARATION_INVALID');
    return this.memo('ACKNOWLEDGE',b.operationKey,b,async()=>{
      if(!equal(b.rawInput,p.raw)||b.signerRole!=='STUDENT_TEAM_REPRESENTATIVE'||b.signerIdentityRef!==null||b.statementVersion!=='R4M_ADVANCED_SCORE_ACK_TH_V1'||b.statementText!==ACK_STATEMENT||typeof b.signatureBase64!=='string'||!b.signatureBase64||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.signatureBase64)||p.raw.studentSignature!==`data:image/png;base64,${b.signatureBase64}`)fail('SIGNATURE_ACK_MISMATCH',400);
      const acknowledgement={...p.preparation,acknowledgementId:this.id('ack'),statementVersion:b.statementVersion};
      this.acks.set(p.preparation.preparationId,{acknowledgement,request:copy(b)});return{persisted:true,practiceOnly:true,acknowledgement};
    });
  }
  async status(b){
    const t=this.scope(b.scope),run=this.run(t);
    if(!['ACKNOWLEDGE','PREPARE_REJECTION','PREPARE_RECONCILE'].includes(b.operationType))fail('PRACTICE_UNSUPPORTED_OPERATION',400);
    const op=this.operations.get(`${this.session.id}:ACKNOWLEDGE:${b.operationKey}`);
    if(b.operationType==='ACKNOWLEDGE'){
      if(!op)fail('POLICY_BLOCKED',409,{status:'POLICY_BLOCKED'});
      const sent=op.body;
      if(!equal(sent.scope,b.scope)||sent.runId!==b.runId||sent.preparationId!==b.preparationId||!equal(sent.rawInput,b.payload?.rawInput)||sent.signatureBase64!==b.signatureBase64||sent.statementText!==b.statementText||sent.statementVersion!==b.statementVersion||sent.signerRole!==b.signerRole||sent.signerIdentityRef!==b.signerIdentityRef)fail('CONFLICTING_RETRY');
      return{status:'SAME_REQUEST_REPLAY',persistedIdentityRead:true,...op.result};
    }
    const fingerprint=await this.fingerprint({moduleId:'r4m-advanced',ruleVersion:RULE_VERSION,scope:b.scope,runId:run.runId,rawInput:b.payload?.rawInput});
    const identity={actorId:this.user.id,sessionId:this.session.id,scope:b.scope,runId:run.runId,operationKeyDigest:await digest(b.operationKey),requestFingerprint:fingerprint};
    const receipt=this.cancelled.get(`${this.user.id}:${b.operationKey}`);if(receipt){if(receipt.requestFingerprint!==fingerprint||receipt.sessionId!==this.session.id)fail('CONFLICTING_RETRY');return{status:'CANCELLED_CONFIRMED',rejection:copy(receipt)};}
    const prepared=this.operations.get(`${this.session.id}:PREPARE:${b.operationKey}`);
    if(prepared){if(!equal(prepared.body.payload,b.payload)||!equal(prepared.body.scope,b.scope))fail('CONFLICTING_RETRY');fail('R4M_PREPARE_ALREADY_ACCEPTED');}
    if(b.operationType==='PREPARE_REJECTION')fail('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
    if(!b.operationKey?.endsWith('.prepare')||b.judgeId!==this.user.id||b.sessionId!==this.session.id||b.expectedGeneration!==String(this.generation))fail('CANCELLATION_FENCED');
    return{status:'CANCELLABLE',identity,runRevision:run.runRevision,resetGeneration:String(this.generation),lotteryFingerprint:await this.fingerprint(this.config.lottery),baseSubmissionId:this.results.get(t.id)?.submissionId??null};
  }
  async cancel(b){
    const epoch=this.generation;
    const t=this.scope(b.scope);this.requireLock(t);const current=await this.status({...b,operationType:'PREPARE_RECONCILE'});
    if(current.status==='CANCELLED_CONFIRMED'){if(!equal(this.cancellationRequests.get(`${this.user.id}:${b.operationKey}`),b))fail('CONFLICTING_RETRY');return current;}
    if(current.status!=='CANCELLABLE'||b.confirmed!==true||b.judgeId!==this.user.id||b.sessionId!==this.session.id||b.expectedGeneration!==String(this.generation)||b.expectedRunRevision!==current.runRevision||b.expectedBaseSubmissionId!==current.baseSubmissionId||b.expectedLotteryFingerprint!==current.lotteryFingerprint||b.expectedRequestFingerprint!==current.identity.requestFingerprint)fail('CANCELLATION_FENCED');
    if(epoch!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');
    if(!b.reason||b.reason.length>500)fail('R4M_PREPARE_CANCEL_CONFIRMATION_REQUIRED');
    const rejection={...current.identity,receiptId:this.id('cancel'),failureCode:'R4M_PREPARE_CANCELLED',retirementType:'CANCELLED',resetGeneration:String(this.generation),reason:b.reason};
    this.cancelled.set(`${this.user.id}:${b.operationKey}`,rejection);this.cancellationRequests.set(`${this.user.id}:${b.operationKey}`,copy(b));return{status:'CANCELLED_CONFIRMED',rejection};
  }
  async commit(b){
    const epoch=this.generation,t=this.active(b.teamId);this.requireLock(t);const p=this.preparations.get(b.preparationId);
    if(!p||p.cancelled||p.actorId!==this.user.id||p.sessionId!==this.session.id)fail('PREPARATION_INVALID');
    return this.memo('COMMIT',b.commitOperationKey,b,async()=>{
      const a=this.acks.get(b.preparationId),draft=this.drafts.get(`${this.user.id}:${t.id}`),current=this.results.get(t.id);
      if(!a||b.submissionId!==p.preparation.proposedSubmissionId||b.competitionId!==t.competitionId||b.eventId!==t.eventId||b.moduleId!=='r4m-advanced'||b.ruleVersion!==RULE_VERSION||!equal(b.payload?.rawInput,p.raw)||draft?.revision!==p.draftRevision||p.base!==(current?.submissionId??null)||b.statementVersion!==a.request.statementVersion||b.statementText!==a.request.statementText)fail('COMMIT_BINDING_MISMATCH');
      const calculated=this.validateInput(p.raw,p.checks);
      if(!equal(b.payload.calculated,calculated.calculated)||b.payload.totalScore!==calculated.totalScore)fail('SCORE_READBACK_MISMATCH');
      const score={id:this.id('score'),submissionId:b.submissionId,teamId:t.id,userId:this.user.id,eventId:t.eventId,competitionId:t.competitionId,moduleId:'r4m-advanced',ruleVersion:RULE_VERSION,status:'ACCEPTED',payload:{rawInput:copy(p.raw),calculated:calculated.calculated,totalScore:calculated.totalScore,scoring:{moduleId:'r4m-advanced',ruleVersion:RULE_VERSION}},createdAt:now(),scoreRevision:p.preparation.proposedScoreRevision,resultId:current?.payload?.operationType==='ZERO_SCORE'?current.resultId:this.id('result'),carLotteryChecks:copy(p.checks),practiceOnly:true};
      const commitOperationId=this.id('commit');
      const commitIdentity={actorId:this.user.id,competitionId:t.competitionId,categoryId:t.categoryId,teamId:t.id,runId:p.preparation.runId,submissionId:b.submissionId,preparationId:b.preparationId,commitOperationId,operationKeyDigest:await digest(`R4M_ADVANCED_COMMIT\0${b.commitOperationKey}`),requestFingerprint:await this.fingerprint(b),scoreId:score.id,scoreRevisionId:this.id('revision'),scoreRevision:score.scoreRevision,resultId:score.resultId};
      if(epoch!==this.generation)fail('R4M_ADVANCED_STALE_RESET_REAUTHORIZE');
      this.results.set(t.id,copy(score));this.history.push(copy(score));
      return{score,commitOperationId,resultId:score.resultId,scoreRevision:score.scoreRevision,commitIdentity,idempotent:false,practiceOnly:true};
    });
  }
}
