import { validLotteryOrder } from '../lottery-authority.js?practice=1.0.2';

export const M2_COLOR_FIELDS = Object.freeze({ RED: 'red2FCount', GREEN: 'green3FCount', BLUE: 'blue4FCount' });
export const M2_SHARED_FIELDS = Object.freeze(['dAreaCount', 'parkNonCaCount']);
const fields = [...M2_SHARED_FIELDS, ...Object.values(M2_COLOR_FIELDS)];
const canonical = value => JSON.stringify(value, Object.keys(value).sort());
const empty = () => ({ checks: Array(9).fill('UNASSESSED'), invalidatedKeys: [], reviewKeys: [] });

export function normalizeCarLotteryAssessment(value) {
  return Array.from({ length: 9 }, (_, i) => ['PASS', 'FAIL', 'UNASSESSED'].includes(value?.[i]) ? value[i] : 'UNASSESSED');
}

/** Only identities already supplied by authorized server reads may select a local record. */
export function carLotteryDraftIdentity({ competition, team, judgeId, sessionId, resetIdentity, lottery, context, teamResult, submissionId }) {
  if (!competition?.id || team?.competitionId !== competition.id || !team.categoryId || !team.id
    || !judgeId || !sessionId || resetIdentity?.sessionId !== sessionId || resetIdentity.competitionId !== competition.id
    || !resetIdentity.generation || !competition.ruleVersion || !['FIXED', 'RANDOM'].includes(lottery?.mode) || lottery.error) return null;
  const fixed = lottery.mode === 'FIXED';
  const run = fixed ? context : teamResult?.teamId === team.id ? teamResult.zeroScoreContext : null;
  if (!run?.runId || !Number.isSafeInteger(run.runRevision) || run.runRevision < 1) return null;
  if (fixed && (context.competitionId !== competition.id || context.categoryId !== team.categoryId || context.teamId !== team.id
    || lottery.runId !== run.runId || lottery.runRevision !== run.runRevision || lottery.bound !== true)) return null;
  const metadata = team.metadata || {};
  const drawId = fixed ? lottery.draw?.randomId : metadata.r4mMission2RandomId;
  const drawRevision = fixed ? lottery.draw?.revision : metadata.r4mMission2Revision;
  const order = fixed ? lottery.draw?.slotOrder : metadata.r4mMission2Order;
  if (typeof drawId !== 'string' || !drawId || !Number.isSafeInteger(drawRevision) || drawRevision < 1 || !validLotteryOrder(order)) return null;
  if (fixed && (!lottery.publication?.publicationId || !Number.isSafeInteger(lottery.publication.revision)
    || lottery.publication.revision < 1 || JSON.stringify(order) !== JSON.stringify(lottery.publication.order))) return null;
  return Object.freeze({ competitionId: competition.id, categoryId: team.categoryId, teamId: team.id, ruleVersion: competition.ruleVersion,
    runId: run.runId, runRevision: run.runRevision, judgeId, sessionId, resetGeneration: resetIdentity.generation,
    mode: lottery.mode, drawId, drawRevision, publicationId: fixed ? lottery.publication.publicationId : null,
    publicationRevision: fixed ? lottery.publication.revision : null, order: Object.freeze([...order]), submissionId: submissionId || null });
}

/** No network, timers, migration of legacy records, or asynchronous restore. */
export class CarLotteryLocalDraft {
  constructor(storage, identity) {
    if (!identity) throw new Error('CAR_LOTTERY_LOCAL_SCOPE_UNAVAILABLE');
    this.storage = storage;
    this.identity = identity;
    this.key = `r4m-advanced:car-lottery-assessment:v1:${encodeURIComponent(canonical(identity))}`;
    this.version = 0;
  }
  read() {
    const saved = this.storage.getItem(this.key);
    if (!saved) { this.version = 0; return null; }
    const record = JSON.parse(saved);
    if (record?.schemaVersion !== 1 || canonical(record.identity || {}) !== canonical(this.identity)
      || !Number.isSafeInteger(record.version) || record.version < 1 || !Array.isArray(record.checks) || record.checks.length !== 9
      || record.checks.some(value => !['PASS', 'FAIL', 'UNASSESSED'].includes(value))
      || !['invalidatedKeys', 'reviewKeys'].every(key => Array.isArray(record[key]) && record[key].every(value => fields.includes(value)))) {
      throw new Error('CAR_LOTTERY_LOCAL_DRAFT_INVALID');
    }
    if (record.selectiveReview && !validSelectiveReview(record, record.selectiveReview.confirmedCounts, this.identity.order)) {
      throw new Error('CAR_LOTTERY_LOCAL_DRAFT_INVALID');
    }
    this.version = record.version;
    return record;
  }
  write(value) {
    if (!['invalidatedKeys', 'reviewKeys'].every(key => Array.isArray(value[key]) && value[key].every(item => fields.includes(item)))) {
      throw new Error('CAR_LOTTERY_LOCAL_DRAFT_INVALID');
    }
    const expected = this.version;
    const latest = this.read();
    if ((latest?.version || 0) !== expected) throw new Error('CAR_LOTTERY_LOCAL_DRAFT_CHANGED');
    const record = { schemaVersion: 1, identity: this.identity, checks: normalizeCarLotteryAssessment(value.checks),
      invalidatedKeys: [...value.invalidatedKeys], reviewKeys: [...value.reviewKeys],
      ...(value.selectiveReview ? { selectiveReview: structuredClone(value.selectiveReview) } : {}),
      version: expected + 1, updatedAt: new Date().toISOString() };
    this.storage.setItem(this.key, JSON.stringify(record));
    this.version = record.version;
    return record;
  }
}

export function initialCarLotteryAssessment(input = {}) {
  return { ...empty(), reviewKeys: fields.filter(key => Number(input[key] || 0) > 0) };
}

/** Option B keeps confirmed scores until a Judge explicitly chooses a new count. */
export function reviewAssessment(record, input, official = false) {
  if (record.selectiveReview) return record;
  const counts = Object.fromEntries(Object.values(M2_COLOR_FIELDS).map(key => [key, Number(input[key] || 0)]));
  return { ...record, selectiveReview: { schemaVersion: 1, official,
    baselineChecks: [...record.checks], baselineCounts: { ...counts },
    confirmedKeys: Object.values(M2_COLOR_FIELDS).filter(key => official || counts[key] > 0),
    confirmedChecks: Object.fromEntries(Object.values(M2_COLOR_FIELDS).map(key => [key, [...record.checks]])),
    confirmedCounts: { ...counts } } };
}
const sameColor = (a, b, key, order) => order.every((color, index) => M2_COLOR_FIELDS[color] !== key || a[index] === b[index]);
export function changeCarLotteryAssessment(record, index, check, input, order) {
  if (!Number.isInteger(index) || index < 0 || index >= 9 || !['PASS', 'FAIL', 'UNASSESSED'].includes(check)
    || !validLotteryOrder(order)) throw new Error('CAR_LOTTERY_ASSESSMENT_INVALID');
  if (record.checks[index] === check) return null;
  record = reviewAssessment(record, input);
  const checks = [...record.checks];
  checks[index] = check;
  const key = M2_COLOR_FIELDS[order[index]], reference = record.selectiveReview;
  const reviewKeys = new Set(record.reviewKeys);
  const restored = (sameColor(checks, reference.confirmedChecks[key], key, order)
      && input[key] === reference.confirmedCounts[key])
    || (sameColor(checks, reference.baselineChecks, key, order) && input[key] === reference.baselineCounts[key]);
  if (restored) reviewKeys.delete(key);
  else if (reference.official || reference.confirmedKeys?.includes(key) || Number(input[key] || 0) > 0 || reviewKeys.has(key)) reviewKeys.add(key);
  // Unentered zero-valued missions remain zero without adding a new submission gate.
  return { record: { ...record, checks, reviewKeys: [...reviewKeys] }, input: { ...input } };
}

export function confirmCarLotteryCount(record, key, value, input, order) {
  if (!Object.values(M2_COLOR_FIELDS).includes(key)) return { ...record,
    invalidatedKeys: record.invalidatedKeys.filter(item => item !== key), reviewKeys: record.reviewKeys.filter(item => item !== key) };
  if (!Number.isInteger(value) || value < 0 || value > colorPassLimit(key, order, record.checks)) {
    throw new Error('M2_COLOR_COUNT_EXCEEDS_PASS');
  }
  record = reviewAssessment(record, input);
  const selectiveReview = structuredClone(record.selectiveReview);
  selectiveReview.confirmedChecks[key] = [...record.checks];
  selectiveReview.confirmedCounts[key] = value;
  selectiveReview.confirmedKeys = [...new Set([...(selectiveReview.confirmedKeys || []), key])];
  return { ...record, selectiveReview, invalidatedKeys: record.invalidatedKeys.filter(item => item !== key),
    reviewKeys: record.reviewKeys.filter(item => item !== key) };
}

/** Validate persisted review data before it can restore a correction. */
export function validSelectiveReview(record, input, order) {
  const r = record?.selectiveReview, keys = Object.values(M2_COLOR_FIELDS);
  const validChecks = checks => Array.isArray(checks) && checks.length === 9
    && checks.every(check => ['PASS', 'FAIL', 'UNASSESSED'].includes(check));
  if (r?.schemaVersion !== 1 || typeof r.official !== 'boolean' || !validLotteryOrder(order)
    || !Array.isArray(r.confirmedKeys) || !r.confirmedKeys.every(key => keys.includes(key))
    || !validChecks(record.checks) || !validChecks(r.baselineChecks) || record.invalidatedKeys?.length
    || !Array.isArray(record.reviewKeys) || !record.reviewKeys.every(key => fields.includes(key))) return false;
  return keys.every(key => validChecks(r.confirmedChecks?.[key])
    && [r.baselineCounts?.[key], r.confirmedCounts?.[key], input[key] ?? 0].every(n => Number.isInteger(n) && n >= 0 && n <= 3)
    && Number(input[key] || 0) === r.confirmedCounts[key]
    && (record.reviewKeys.includes(key) || sameColor(record.checks, r.confirmedChecks[key], key, order)
      || (sameColor(record.checks, r.baselineChecks, key, order) && Number(input[key] || 0) === r.baselineCounts[key])
      || (!r.official && !r.confirmedKeys.includes(key) && Number(input[key] || 0) === 0)));
}

export function colorPassLimit(key, order, checks) {
  const color = Object.keys(M2_COLOR_FIELDS).find(color => M2_COLOR_FIELDS[color] === key);
  if (!color) return 9;
  return order.reduce((count, item, i) => count + Number(item === color && checks?.[i] === 'PASS'), 0);
}
