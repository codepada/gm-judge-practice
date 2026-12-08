import { calculateScore } from '../scoring.js?v=r4m-advanced-no-confirm-v2&practice=1.0.2';
import { reviewAssessment, validSelectiveReview } from './car-lottery-draft.js?practice=1.0.2';
import { r4mDraftContent } from './draft-lifecycle.js?practice=1.0.2';

export function officialCorrectionError(kind, differences = []) {
  const error = new Error(`Saved correction needs review (${kind}${differences.length ? `: ${differences.slice(0, 12).join(', ')}` : ''}). The draft and Official result are preserved. Ask Admin to review before editing; no automatic repair was made.`);
  error.kind = 'correction';
  error.code = 'R4M_CORRECTION_RECONCILIATION_REQUIRED';
  error.differences = differences;
  return error;
}

export function validateOfficialEditBaseline(score, identity, resetIdentity) {
  const b = score?.editBaseline, r = score?.officialResult;
  const fail = () => { throw Object.assign(new Error('The Official baseline could not be verified. Return to Team List and ask Admin to check its evidence. No draft was changed.'), { kind: 'correction' }); };
  if (!b || !r || !identity || score.status !== 'ACCEPTED'
    || b.submissionId !== score.submissionId || b.resultId !== r.resultId || b.scoreRevision !== r.scoreRevision
    || b.operationType !== r.operationType || !['NORMAL', 'ZERO_SCORE'].includes(b.operationType)
    || !Number.isSafeInteger(b.scoreRevision) || b.scoreRevision < 1
    || b.resetGeneration !== resetIdentity?.generation || b.competitionId !== resetIdentity?.competitionId
    || ['competitionId', 'categoryId', 'teamId', 'runId', 'runRevision'].some(key => b[key] !== identity[key])
    || b.runId !== r.runId || b.runRevision !== r.runRevision
    || score.teamId !== b.teamId || score.competitionId !== b.competitionId || score.moduleId !== 'r4m-advanced'
    || !b.lottery || b.lottery.mode !== identity.mode || b.lottery.drawId !== identity.drawId
    || b.lottery.drawRevision !== identity.drawRevision || b.lottery.publicationId !== identity.publicationId
    || b.lottery.publicationRevision !== identity.publicationRevision
    || JSON.stringify(b.lottery.order) !== JSON.stringify(identity.order)
    || !Array.isArray(b.carLotteryChecks) || b.carLotteryChecks.length !== 9) fail();
  if (b.operationType === 'NORMAL') {
    if (!score.payload?.rawInput || !Number.isSafeInteger(b.evidenceRevision) || b.evidenceRevision < 1
      || !b.carLotteryChecks.every(value => value === 'PASS' || value === 'FAIL')) fail();
  } else if (b.evidenceRevision !== null || score.payload?.operationType !== 'ZERO_SCORE'
    || score.payload.totalScore !== 0 || !b.carLotteryChecks.every(value => value === 'UNASSESSED')) fail();
  return b;
}

// Compare scoring data, ignoring only the signature that every correction must renew.
export function officialEditContent(rawInput) {
  return JSON.parse(r4mDraftContent({ rawInput: { ...structuredClone(rawInput), studentSignature: null } })).rawInput;
}
export function officialEditDifferences(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
      .flatMap(key => officialEditDifferences(a[key], b[key], path ? `${path}.${key}` : key));
  }
  return [path || 'scoring inputs'];
}

/** Old differing drafts still require explicit reconciliation. Only versioned,
 * scoped drafts created by this review flow may resume through the existing
 * draft concurrency checks; inspection never rewrites either draft. */
export function inspectOfficialCorrectionDrafts(submissionId, baselineRaw, local, server, operationType = 'NORMAL', context = null) {
  const baseline = officialEditContent(baselineRaw), matching = [];
  let resumable = false;
  const readProof = record => record?.payload?.correctionReview || record?.correctionReview;
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [name, record] of [['local', local], ['server', server?.payload]]) {
    if (!record) continue;
    const base = record.correctionBaseSubmissionId;
    // ZERO_SCORE deliberately superseded these unbound scoring inputs. Keep
    // them in storage, but never turn them into an Official correction baseline.
    if (!base && operationType === 'ZERO_SCORE') continue;
    const raw = record.payload?.rawInput || record.rawInput;
    if (base && base !== submissionId) throw officialCorrectionError(`stale ${name} draft`, ['official revision']);
    if (!raw) throw officialCorrectionError(`invalid ${name} draft`);
    const differences = officialEditDifferences(baseline, officialEditContent(raw));
    const proof = readProof(record);
    if (proof) {
      if (!context || proof.schemaVersion !== 1 || !equal(proof.identity, context.identity)
        || proof.baselineContent !== JSON.stringify(baseline)
        || !equal(proof.assessment?.selectiveReview?.baselineChecks, context.checks)
        || !validSelectiveReview(proof.assessment, raw.missions?.M2 || {}, context.identity.order)
        || !equal(proof.assessment.selectiveReview.baselineCounts,
          Object.fromEntries(['red2FCount', 'green3FCount', 'blue4FCount'].map(key => [key, Number(baselineRaw.missions?.M2?.[key] || 0)])))
        || base !== submissionId) throw officialCorrectionError(`invalid scoped ${name} review draft`);
      resumable = true;
    } else if (differences.length) throw officialCorrectionError(`${base ? 'differing correction' : 'unbound'} ${name} draft`, differences);
    if (base === submissionId) matching.push({ name, reason: record.correctionReason || '' });
  }
  if (resumable) {
    const selection = context.lifecycle.restore(local);
    if (selection === 'conflict') throw officialCorrectionError('conflicting local/server drafts');
    const record = ['local', 'synced'].includes(selection) ? local : server?.payload;
    const proof = readProof(record);
    if (!proof) throw officialCorrectionError('review draft baseline conflict');
    return { status: 'RESUME', rawInput: structuredClone(record.payload?.rawInput || record.rawInput),
      assessment: structuredClone(proof.assessment), reason: record.correctionReason || '', selection };
  }
  const reasons = [...new Set(matching.map(d => d.reason.trim()).filter(Boolean))];
  if (reasons.length > 1) throw officialCorrectionError('conflicting local/server drafts', ['correction reason']);
  return { status: matching.length ? 'MATCHING' : 'NEW', reason: reasons[0] || '' };
}

export function officialBaselineAssessment(saved, checks, input = {}, resumed = null) {
  if (resumed) {
    const content = record => JSON.stringify({ checks: record.checks, invalidatedKeys: record.invalidatedKeys,
      reviewKeys: record.reviewKeys, selectiveReview: record.selectiveReview });
    if (saved && content(saved) !== content(resumed)) throw officialCorrectionError('conflicting local Car Lottery review');
    return resumed;
  }
  if (saved && (JSON.stringify(saved.checks) !== JSON.stringify(checks)
    || saved.invalidatedKeys.length || saved.reviewKeys.length)) {
    throw officialCorrectionError('differing local Car Lottery draft', ['Car Lottery assessment', ...saved.invalidatedKeys]);
  }
  return reviewAssessment(saved || { checks: [...checks], invalidatedKeys: [], reviewKeys: [] }, input, true);
}

// Draft-only metadata. It never replaces Official evidence or enters PREPARE.
export function officialCorrectionReview(baselineRaw, identity, assessment) {
  if (!baselineRaw || !identity || !assessment?.selectiveReview) return undefined;
  return { schemaVersion: 1, baselineContent: JSON.stringify(officialEditContent(baselineRaw)), identity,
    assessment: structuredClone({ checks: assessment.checks, invalidatedKeys: assessment.invalidatedKeys,
      reviewKeys: assessment.reviewKeys, selectiveReview: assessment.selectiveReview }) };
}

/** Compare normalized competition data; signature/reason/derived client fields do not create a correction. */
export function officialCorrectionChanged(baselineRaw, currentRaw, baselineChecks, currentChecks) {
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  const snapshot = (raw, checks) => canonical({ calculated: calculateScore({ ...raw,
    completionTimeSeconds: raw?.completionTimeSeconds ?? 0, totalRobotWeight: raw?.totalRobotWeight ?? 0 }).calculated,
    checks: Array.from({length:9}, (_,index) => checks?.[index] === 'PASS' ? 'PASS' : 'FAIL') });
  return JSON.stringify(snapshot(baselineRaw, baselineChecks)) !== JSON.stringify(snapshot(currentRaw, currentChecks));
}
