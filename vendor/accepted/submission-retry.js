import {practiceStorage,practiceRequest} from '/gm-judge-practice/practice/bridge.js?practice=1.0.2';
const localStorage=practiceStorage,sessionStorage=practiceStorage;
// Unacknowledged submissions retain their identity across retries and reloads.
// This is a manual-retry journal, not an automatic offline submission queue.
const attempts = new Map();
const PREFIX = 'gm-submission-retry-v1:';

function scopeKey(scope) {
  const parts = ['moduleId', 'competitionId', 'userId', 'teamId', 'ruleVersion'].map(name => scope?.[name]);
  if (parts.some(value => typeof value !== 'string' || !value)) {
    throw new Error('Cannot prepare submission without its judge, team and competition scope.');
  }
  return PREFIX + JSON.stringify([...parts, scope.scoringGroup || '']);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

function content(body) {
  const { submissionId, ...input } = body;
  return JSON.stringify(canonical(input));
}

function readAttempt(key) {
  let saved;
  try {
    saved = practiceStorage.getItem(key);
  } catch {
    throw new Error('Cannot access score retry storage on this device. Allow browser storage before submitting.');
  }
  if (!saved) return attempts.get(key) || null;
  try {
    const entry = JSON.parse(saved);
    if (entry.version !== 1 || !entry.body || typeof entry.body.submissionId !== 'string' || !entry.body.submissionId) throw new Error();
    return { body: entry.body, confirmed: false };
  } catch {
    // Do not silently discard an uncertain submission and give its retry a new ID.
    throw new Error('Saved score retry data could not be read. Ask the administrator to check the saved score before retrying.');
  }
}

function newSubmissionId(moduleId) {
  const unique = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  return `${moduleId}-${unique}`;
}

export function prepareSubmission(scope, body) {
  const key = scopeKey(scope);
  const snapshot = JSON.parse(JSON.stringify(body));
  if (snapshot.teamId !== scope.teamId) throw new Error('Submission team does not match the active team.');
  const previous = readAttempt(key);
  if (previous && content(previous.body) === content(snapshot)) {
    attempts.set(key, previous);
    return JSON.parse(JSON.stringify(previous.body));
  }
  snapshot.submissionId = newSubmissionId(scope.moduleId);
  try {
    practiceStorage.setItem(key, JSON.stringify({ version: 1, body: snapshot }));
  } catch {
    throw new Error('Could not save the pending score on this device. Free browser storage before submitting; the score has not been sent.');
  }
  attempts.set(key, { body: snapshot, confirmed: false });
  return JSON.parse(JSON.stringify(snapshot));
}

export function confirmSubmission(scope, submissionId) {
  const key = scopeKey(scope);
  const attempt = attempts.get(key);
  if (!attempt || attempt.body.submissionId !== submissionId) throw new Error('Submission acknowledgement does not match the pending score.');
  attempt.confirmed = true;
  // Keep the receipt in memory until a new editing session, but do not fill
  // browser storage with every completed team's score and signature.
  try {
    const saved = practiceStorage.getItem(key);
    if (saved && JSON.parse(saved).body?.submissionId === submissionId) practiceStorage.removeItem(key);
  } catch {
    // The retained pending record still has the same ID, so a retry is safe.
  }
}

export function beginSubmissionEdit(scope) {
  const key = scopeKey(scope);
  if (attempts.get(key)?.confirmed) attempts.delete(key);
}

// Called only after the R4M controller verifies a server-issued rejection
// receipt. This is retirement, not acknowledgement of an official score.
export function retireRejectedSubmission(scope, submissionId) {
  if (scope?.moduleId !== 'r4m-advanced') throw new Error('Rejected-operation retirement is only supported for R4M Advanced.');
  const key = scopeKey(scope);
  const attempt = readAttempt(key);
  if (attempt && attempt.body.submissionId !== submissionId) throw new Error('Submission rejection identity mismatch.');
  practiceStorage.removeItem(key);
  if (practiceStorage.getItem(key)) throw new Error('Could not retire the rejected submission on this device.');
  attempts.delete(key);
}
