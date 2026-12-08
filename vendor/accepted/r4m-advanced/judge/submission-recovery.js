import {practiceStorage,practiceRequest} from '/gm-judge-practice/practice/bridge.js?practice=1.0.2';
const localStorage=practiceStorage,sessionStorage=practiceStorage;
// R4M-only journal for reconciling uncertain PREPARE / ACK / COMMIT outcomes.
// It stores request identities locally so retries after reload cannot mint a
// replacement submission key while the server may already have accepted one.
const R4M_RECOVERY_PREFIX = 'r4m-advanced:submission-recovery:v1:';

function r4mRecoveryCanonical(value) {
  if (Array.isArray(value)) return value.map(r4mRecoveryCanonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, r4mRecoveryCanonical(value[key])]));
  }
  return value;
}

function r4mRecoveryEqual(left, right) {
  return JSON.stringify(r4mRecoveryCanonical(left)) === JSON.stringify(r4mRecoveryCanonical(right));
}

function r4mRecoveryKey(scope) {
  const fields = ['moduleId', 'competitionId', 'userId', 'teamId', 'ruleVersion', 'sessionId', 'resetGeneration'];
  const values = fields.map(field => scope?.[field]);
  if (values.some(value => typeof value !== 'string' || !value) || scope.moduleId !== 'r4m-advanced') {
    throw new Error('Cannot reconcile an R4M submission without its Judge, team and competition scope.');
  }
  return R4M_RECOVERY_PREFIX + JSON.stringify(values);
}

function r4mRecoveryRead(scope) {
  const key = r4mRecoveryKey(scope);
  let serialized;
  try { serialized = practiceStorage.getItem(key); }
  catch { throw new Error('Cannot access the saved R4M submission recovery record. Allow browser storage before retrying.'); }
  if (!serialized) return null;
  try {
    const entry = JSON.parse(serialized);
    if (entry.version !== 1 || !entry.body?.submissionId || !entry.intent || !entry.operations) throw new Error();
    return { key, entry };
  } catch {
    throw new Error('The saved R4M submission outcome is unresolved because its recovery record is invalid. Do not submit again; ask an administrator to check the score.');
  }
}

function r4mRecoveryWrite(record) {
  try { practiceStorage.setItem(record.key, JSON.stringify(record.entry)); }
  catch { throw new Error('Could not save the R4M operation identity on this device. The request was not sent. Free browser storage and retry.'); }
}

function assertR4MSamePendingSubmission(scope, intent) {
  const record = r4mRecoveryRead(scope);
  if (record && !r4mRecoveryEqual(record.entry.intent, intent)) {
    throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  }
  return record ? JSON.parse(JSON.stringify(record.entry)) : null;
}

function beginR4MSubmissionRecovery(scope, intent, body) {
  const key = r4mRecoveryKey(scope);
  const existing = r4mRecoveryRead(scope);
  if (existing) {
    if (!r4mRecoveryEqual(existing.entry.intent, intent) || existing.entry.body.submissionId !== body.submissionId) {
      throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
    }
    return JSON.parse(JSON.stringify(existing.entry));
  }
  const entry = { version: 1, scope: JSON.parse(JSON.stringify(scope)), intent: JSON.parse(JSON.stringify(intent)),
    body: JSON.parse(JSON.stringify(body)), operations: {}, responses: {}, stage: 'PREPARE_PENDING' };
  r4mRecoveryWrite({ key, entry });
  return JSON.parse(JSON.stringify(entry));
}

function getR4MRecoveryOperation(scope, submissionId, operation) {
  const record = r4mRecoveryRead(scope);
  if (!record) return null;
  if (record.entry.body.submissionId !== submissionId) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  const request = record.entry.operations[operation];
  return request ? JSON.parse(JSON.stringify(request)) : null;
}

function recordR4MRecoveryOperation(scope, submissionId, operation, request) {
  const record = r4mRecoveryRead(scope);
  if (!record || record.entry.body.submissionId !== submissionId) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  const previous = record.entry.operations[operation];
  if (previous && !r4mRecoveryEqual(previous, request)) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  record.entry.operations[operation] = JSON.parse(JSON.stringify(request));
  record.entry.stage = `${operation}_PENDING`;
  r4mRecoveryWrite(record);
}

function getR4MRecoveryResponse(scope, submissionId, operation) {
  const record = r4mRecoveryRead(scope);
  if (!record) return null;
  if (record.entry.body.submissionId !== submissionId) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  const response = record.entry.responses[operation];
  return response ? JSON.parse(JSON.stringify(response)) : null;
}

function recordR4MRecoveryResponse(scope, submissionId, operation, response) {
  const record = r4mRecoveryRead(scope);
  if (!record || record.entry.body.submissionId !== submissionId) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  if (operation === 'commit' && record.entry.responses.commit?.commitIdentity
    && !r4mRecoveryEqual(record.entry.responses.commit.commitIdentity, response?.commitIdentity)) {
    throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  }
  record.entry.responses[operation] = JSON.parse(JSON.stringify(response));
  record.entry.stage = `${operation}_VERIFIED`;
  r4mRecoveryWrite(record);
}

function r4mSha256Bytes(bytes) {
  // Identical SHA-256 for NORMAL and ZERO_SCORE receipts on HTTP LAN.
  const constants = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bytes.length * 8 / 0x100000000));
  view.setUint32(padded.length - 4, bytes.length * 8);
  const rotate = (value, count) => (value >>> count) | (value << (32 - count));
  const words = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const x = words[i - 15], y = words[i - 2];
      words[i] = (words[i - 16] + (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3))
        + words[i - 7] + (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10))) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const t1 = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + constants[i] + words[i]) >>> 0;
      const t2 = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] = (hash[i] + value) >>> 0; });
  }
  const digest = new Uint8Array(32);
  const output = new DataView(digest.buffer);
  hash.forEach((value, i) => output.setUint32(i * 4, value));
  return digest;
}


async function r4mSha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  let digest;
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    try { digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)); }
    catch { /* compute the same hash locally if Web Crypto is unavailable */ }
  }
  digest ??= r4mSha256Bytes(bytes);
  return [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function resolveRejectedR4MSubmission(scope, readStatus, retireAttempt) {
  let record;
  try { record = r4mRecoveryRead(scope); }
  catch { return false; } // The Submit controller reports the original storage error.
  const entry = record?.entry;
  // An accepted PREPARE or any attempted ACK/COMMIT needs exact-identity
  // recovery, even if a later request returned a validation/auth error.
  if (!entry?.operations.prepare || entry.responses.prepare || entry.operations.ack || entry.operations.commit) return false;
  const request = entry.operations.prepare;
  let result;
  try {
    result = await readStatus({ operationType: 'PREPARE_REJECTION', operationKey: request.operationKey,
      scope: request.scope, ...(request.runId ? { runId: request.runId } : {}), payload: request.payload });
  } catch { return false; }
  const receipt = result?.rejection;
  if (!['REJECTED_CONFIRMED','CANCELLED_CONFIRMED'].includes(result?.status) || !receipt?.receiptId || !receipt.failureCode
    || (result.status === 'CANCELLED_CONFIRMED' && (receipt.retirementType !== 'CANCELLED'
      || receipt.failureCode !== 'R4M_PREPARE_CANCELLED' || receipt.resetGeneration !== scope.resetGeneration))
    || receipt.actorId !== scope.userId || receipt.sessionId !== scope.sessionId
    || !r4mRecoveryEqual(receipt.scope, request.scope) || receipt.scope.teamId !== scope.teamId
    || receipt.scope.competitionId !== scope.competitionId || !receipt.runId
    || (request.runId && receipt.runId !== request.runId)
    || receipt.operationKeyDigest !== await r4mSha256Hex(request.operationKey)
    || receipt.requestFingerprint !== await r4mSha256Hex(JSON.stringify(r4mRecoveryCanonical({
      moduleId: scope.moduleId, ruleVersion: scope.ruleVersion, scope: request.scope,
      runId: receipt.runId, rawInput: request.payload?.rawInput
    })))) return false;
  // A delayed response may not retire a newer operation or phase.
  try {
    if (!r4mRecoveryEqual(r4mRecoveryRead(scope)?.entry, entry)) return false;
    retireAttempt(scope, entry.body.submissionId);
    practiceStorage.removeItem(record.key);
    return !r4mRecoveryRead(scope);
  } catch { return false; }
}

function pendingR4MSubmission(scope) {
  const entry = r4mRecoveryRead(scope)?.entry;
  return entry ? JSON.parse(JSON.stringify(entry)) : null;
}

async function recoverPendingR4MSubmission(scope, intent, actions) {
  const entry = pendingR4MSubmission(scope);
  if (!entry || r4mRecoveryEqual(entry.intent, intent) || !entry.operations.prepare
    || Object.keys(entry.operations).some(phase => phase !== 'prepare') || Object.keys(entry.responses || {}).length
    || !['PREPARE_PENDING','prepare_PENDING','CANCEL_PENDING'].includes(entry.stage)
    || !r4mRecoveryEqual(entry.scope, scope)) return false;
  const request = entry.operations.prepare;
  const current = () => actions.isCurrent() && r4mRecoveryEqual(pendingR4MSubmission(scope), entry);
  let cancellation = entry.cancellationRequest;
  if (!cancellation) {
    let candidate;
    try {
      candidate = await actions.readStatus({ operationType: 'PREPARE_RECONCILE', operationKey: request.operationKey,
        scope: request.scope, ...(request.runId ? { runId: request.runId } : {}), payload: request.payload,
        judgeId: scope.userId, sessionId: scope.sessionId, expectedGeneration: scope.resetGeneration });
    } catch { return false; }
    const identity = candidate?.identity;
    if (!current() || candidate?.status !== 'CANCELLABLE' || identity?.actorId !== scope.userId
      || identity.sessionId !== scope.sessionId || !identity.runId || !r4mRecoveryEqual(identity.scope, request.scope)
      || candidate.resetGeneration !== scope.resetGeneration || !Number.isSafeInteger(candidate.runRevision) || candidate.runRevision < 1
      || !/^[a-f0-9]{64}$/.test(candidate.lotteryFingerprint || '')
      || !(candidate.baseSubmissionId === null || typeof candidate.baseSubmissionId === 'string')
      || (request.runId && identity.runId !== request.runId)
      || identity.operationKeyDigest !== await r4mSha256Hex(request.operationKey)
      || identity.requestFingerprint !== await r4mSha256Hex(JSON.stringify(r4mRecoveryCanonical({ moduleId: scope.moduleId,
        ruleVersion: scope.ruleVersion, scope: request.scope, runId: identity.runId, rawInput: request.payload?.rawInput })))) {
      throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
    }
    cancellation = { scope: request.scope, operationKey: request.operationKey, payload: request.payload, runId: identity.runId,
      judgeId: scope.userId, sessionId: scope.sessionId, expectedGeneration: scope.resetGeneration,
      expectedRunRevision: candidate.runRevision, expectedBaseSubmissionId: candidate.baseSubmissionId,
      expectedLotteryFingerprint: candidate.lotteryFingerprint, expectedRequestFingerprint: identity.requestFingerprint,
      confirmed: true, reason: 'Judge corrected the draft before submission acceptance' };
  }
  if (!current()) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  if (!actions.confirm('Cancel the previous unaccepted attempt? Your current score, time and signature will be kept. No score will be submitted.')) return 'DECLINED';
  if (!current()) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  actions.preserveDraft();
  // Native confirmation and Safari suspension can outlast the scoring lock.
  // Revalidate through the normal lock API after confirmation, never bypass it.
  await actions.ensureLock();
  if (!current()) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  const next = { ...entry, cancellationRequest: cancellation, stage: 'CANCEL_PENDING' };
  r4mRecoveryWrite({ key: r4mRecoveryKey(scope), entry: next });
  // One cancellation identity, including its expected state, survives response
  // loss/reload. Never create a new cancellation or score from a failed reply.
  let response;
  try { response = await actions.cancel(cancellation); }
  catch (error) {
    if (!error?.status || error.status >= 500) throw new Error('R4M_PREPARE_CANCEL_UNRESOLVED');
    throw error;
  }
  if (!r4mRecoveryEqual(pendingR4MSubmission(scope), next)) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  const verified = await resolveRejectedR4MSubmission(scope, async () => response, actions.retireAttempt);
  if (!verified) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  return true;
}

async function validateR4MCommitReadback(scope, submissionId, response) {
  const record = r4mRecoveryRead(scope);
  const entry = record?.entry;
  const prepareRequest = entry?.operations?.prepare;
  const commitRequest = entry?.operations?.commit;
  const preparation = entry?.responses?.prepare?.preparation;
  const identity = response?.commitIdentity;
  if (!entry || entry.body.submissionId !== submissionId || !prepareRequest || !commitRequest || !preparation || !identity) return false;

  const requiredText = ['actorId', 'competitionId', 'categoryId', 'teamId', 'runId', 'submissionId',
    'preparationId', 'commitOperationId', 'operationKeyDigest', 'requestFingerprint', 'scoreId',
    'scoreRevisionId', 'resultId'];
  if (requiredText.some(field => typeof identity[field] !== 'string' || !identity[field].trim())
    || !Number.isSafeInteger(identity.scoreRevision) || identity.scoreRevision < 1
    || !/^[a-f0-9]{64}$/.test(identity.operationKeyDigest)
    || !/^[a-f0-9]{64}$/.test(identity.requestFingerprint)) return false;

  const expectedScope = prepareRequest.scope;
  const expectedOperationKey = commitRequest.commitOperationKey;
  if (typeof expectedOperationKey !== 'string') return false;
  const expectedKeyDigest = await r4mSha256Hex(`R4M_ADVANCED_COMMIT\0${expectedOperationKey}`);
  const score = response.score;
  // COMMIT stores this canonical payload, not the browser-only summary fields
  // (maxTotalScore, correctionReason, and duplicated time/weight). Compare its
  // complete shape, including all signed inputs and calculated score values.
  const expectedPayload = {
    rawInput: commitRequest.payload?.rawInput,
    calculated: commitRequest.payload?.calculated,
    totalScore: commitRequest.payload?.totalScore,
    scoring: { moduleId: scope.moduleId, ruleVersion: scope.ruleVersion }
  };
  const matches = identity.actorId === scope.userId
    && identity.competitionId === expectedScope?.competitionId
    && identity.categoryId === expectedScope?.categoryId
    && identity.teamId === scope.teamId && identity.teamId === commitRequest.teamId
    && identity.runId === preparation.runId
    && identity.submissionId === preparation.proposedSubmissionId
    && identity.submissionId === commitRequest.submissionId
    && identity.preparationId === preparation.preparationId
    && identity.preparationId === commitRequest.preparationId
    && identity.commitOperationId === response.commitOperationId
    && identity.operationKeyDigest === expectedKeyDigest
    && identity.scoreId === score?.id
    && identity.scoreRevision === preparation.proposedScoreRevision
    && identity.scoreRevision === response.scoreRevision
    && identity.resultId === response.resultId
    && score?.submissionId === identity.submissionId
    && score?.teamId === identity.teamId && score?.userId === identity.actorId
    && score?.competitionId === identity.competitionId
    && score?.moduleId === scope.moduleId && score?.ruleVersion === scope.ruleVersion
    && r4mRecoveryEqual(score?.payload, expectedPayload);
  if (!matches) return false;

  const previouslyVerifiedIdentity = entry.responses.commit?.commitIdentity;
  return !previouslyVerifiedIdentity || r4mRecoveryEqual(previouslyVerifiedIdentity, identity);
}

function clearR4MSubmissionRecovery(scope, submissionId) {
  const record = r4mRecoveryRead(scope);
  if (!record) return;
  if (record.entry.body.submissionId !== submissionId) throw new Error('R4M_SUBMISSION_OUTCOME_UNRESOLVED');
  try { practiceStorage.removeItem(record.key); }
  catch { /* Retaining the same operation identity is safer than replacing it. */ }
}

export {
  r4mSha256Hex,
  resolveRejectedR4MSubmission,
  pendingR4MSubmission,
  recoverPendingR4MSubmission,
  r4mRecoveryEqual,
  assertR4MSamePendingSubmission,
  beginR4MSubmissionRecovery,
  getR4MRecoveryOperation,
  recordR4MRecoveryOperation,
  getR4MRecoveryResponse,
  recordR4MRecoveryResponse,
  validateR4MCommitReadback,
  clearR4MSubmissionRecovery
};
