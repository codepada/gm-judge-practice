const { storage: practiceStorage } = window.parent.scienceRuntime;
import { prepareSubmission, confirmSubmission, beginSubmissionEdit } from '../../submission-retry.js';

// Read the existing helper's V1 record; never create another persisted journal.
// Contract tests exercise this adapter against the real, unchanged helper.
const retained = new Map();
const copy = value => JSON.parse(JSON.stringify(value));
const pendingError = () => new Error('Previous submission unresolved. Restore its exact inputs and retry, or ask Admin to verify it. No new submission was created.');
export function jrContent(value) {
  const sort = item => Array.isArray(item) ? item.map(sort) : item && typeof item === 'object'
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, sort(item[key])])) : item;
  return JSON.stringify(sort(value));
}
function key(scope) {
  const values = ['moduleId', 'competitionId', 'userId', 'teamId', 'ruleVersion'].map(name => scope?.[name]);
  if (scope?.moduleId !== 'jr-science' || values.some(value => typeof value !== 'string' || !value)) throw pendingError();
  return 'gm-submission-retry-v1:' + JSON.stringify([...values, scope.scoringGroup || '']);
}
export function pendingJrSubmission(scope) {
  const storageKey = key(scope);
  let serialized;
  try { serialized = practiceStorage.getItem(storageKey); } catch { throw pendingError(); }
  if (!serialized) return retained.has(storageKey) ? copy(retained.get(storageKey)) : null;
  try {
    const entry = JSON.parse(serialized);
    const body = entry.body;
    if (entry.version !== 1 || typeof body?.submissionId !== 'string' || !body.submissionId
      || body.teamId !== scope.teamId || !body.rawInput || body.rawInput.ruleVersion !== scope.ruleVersion) throw pendingError();
    for (const field of ['competitionId', 'moduleId', 'userId']) {
      if (Object.hasOwn(body, field) && body[field] !== scope[field]) throw pendingError();
    }
    if (retained.has(storageKey) && jrContent(retained.get(storageKey)) !== jrContent(body)) throw pendingError();
    retained.set(storageKey, body);
    return copy(body);
  } catch { throw pendingError(); }
}
export function prepareJrSubmission(scope, body) {
  const pending = pendingJrSubmission(scope);
  const withoutId = value => { const { submissionId, ...content } = value; return content; };
  if (pending && jrContent(withoutId(pending)) !== jrContent(withoutId(body))) throw pendingError();
  const prepared = prepareSubmission(scope, pending || body);
  if (pending && prepared.submissionId !== pending.submissionId) throw pendingError();
  retained.set(key(scope), prepared);
  return prepared;
}
export function verifyJrReceipt(scope, body, result, sessionId) {
  const score = result?.score, payload = score?.payload, scored = result?.scoreResult;
  const outcome = body.terminalOutcome || 'NORMAL';
  // A historical nonterminal request can be acknowledged by matching its
  // accepted identity and full evidence; this does not classify it as terminal.
  if (score?.status !== 'ACCEPTED' || score.submissionId !== body.submissionId
    || score.teamId !== scope.teamId || score.competitionId !== scope.competitionId
    || score.moduleId !== scope.moduleId || score.ruleVersion !== scope.ruleVersion
    || score.userId !== scope.userId || score.sessionId !== sessionId
    || (scope.eventId && score.eventId !== scope.eventId)
    || jrContent(payload?.rawInput) !== jrContent(body.rawInput)
    || jrContent(scored?.rawInput) !== jrContent(body.rawInput)
    || !Number.isFinite(payload?.totalScore) || scored?.totalScore !== payload.totalScore
    || jrContent(payload?.calculated) !== jrContent(scored?.calculated)
    || (payload?.scoring?.outcome !== outcome && !(outcome === 'NORMAL'
      && !payload?.scoring?.outcome && !payload?.terminal))) throw new Error('No matching committed JR Science receipt. Retry identity preserved.');
  if (outcome !== 'NORMAL' && (payload?.terminal?.outcome !== outcome
    || payload.terminal.c2ParticipationRequired !== false || payload.totalScore !== 0
    || payload.calculated?.challenge1?.finalScore !== 0 || payload.calculated?.challenge2?.finalScore !== 0)) {
    throw new Error('No matching terminal-zero receipt. Retry identity preserved.');
  }
}
export function confirmJrSubmission(scope, body) {
  // Also rehydrates the shared helper's memory after a page reload, using only
  // the exact pending request that has just been authoritatively verified.
  const prepared = prepareJrSubmission(scope, body);
  confirmSubmission(scope, prepared.submissionId);
  retained.delete(key(scope));
  beginSubmissionEdit(scope);
}

export function verifyJrRosterReceipt(scope, body, row) {
  const proof = row?.jrScience;
  if (row?.teamId !== scope.teamId || row.submissionId !== body.submissionId
    || row.ruleVersion !== scope.ruleVersion || proof?.officialStatus !== 'ACCEPTED'
    || !proof.officialId || proof.officialJudgeUserId !== scope.userId
    || (proof.outcome !== (body.terminalOutcome || 'NORMAL') && !(body.terminalOutcome === undefined && proof.outcome === null))
    || proof.previousSubmissionId !== (body.baseSubmissionId || null)
    || jrContent(row.rawInput) !== jrContent(body.rawInput) || !Number.isFinite(row.score)) {
    throw new Error('Previous submission receipt could not be verified. Recovery data preserved.');
  }
  if (body.terminalOutcome && (row.score !== 0 || proof.terminal?.outcome !== body.terminalOutcome
    || row.calculated?.challenge1?.finalScore !== 0 || row.calculated?.challenge2?.finalScore !== 0
    || proof.officialDraftRevision !== body.expectedDraftRevision + 1)) throw pendingError();
}
