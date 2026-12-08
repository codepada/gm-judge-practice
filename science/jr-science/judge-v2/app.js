const { storage: practiceStorage } = window.parent.scienceRuntime;
import { beginSubmissionEdit } from '../../submission-retry.js';
import { pendingJrSubmission, prepareJrSubmission, verifyJrReceipt, confirmJrSubmission, verifyJrRosterReceipt, jrContent } from './submission-guard.js';
import { showJudgeAssignmentConfirmation } from '../../judge/assignment-confirmation.js?v=judge-assignment-v1';
import { C2_POSITION_LAYOUT, C2_ZONE_POINTS } from '../assets/comp2/position-layout.js';

const MAX_SIGNATURE_EDGE_PX = 640;

const $ = (id) => document.getElementById(id);

const APP_VERSION = 'jr-science-judge-v52';
const MODULE_ID = 'jr-science';
const LEGACY_RULE_VERSION = 'JR_SCIENCE_2026_DRAFT_V1';
const RULE_VERSION = 'JR_SCIENCE_2027_V1';

const CHALLENGES = {
  1: { label: 'Competition One', shortLabel: 'C1', title: 'Logistics Supply', subtitle: 'Build a four-wheeled vehicle powered by rubber-band energy' },
  2: { label: 'Competition Two', shortLabel: 'C2', title: 'Invasive Species', subtitle: 'Build a rubber-band-powered launcher' }
};

const VIOLATION_TYPES = [
  { key: 'accessRestriction', label: 'Unauthorized Access', rule: '4.7', points: 5 },
  { key: 'interference', label: 'Interference', rule: '4.8', points: 5, warningRequired: true },
  { key: 'coachCommunication', label: 'Coach / Parent Communication', shortLabel: 'Coach / Parent', rule: '4.8', points: 5, warningRequired: true },
  { key: 'communicationRule', label: 'Outside Communication', shortLabel: 'Communication', rule: '4.9', points: 5, warningRequired: true },
  { key: 'property', label: 'Property Violation', rule: '4.10', points: 5 },
  { key: 'other', label: 'Other', points: 0 }
];

const C2_ZONES = [
  ...Object.entries(C2_ZONE_POINTS).map(([key, points]) => ({ key, label: key, points }))
];

const LEGACY_WARNING_PENALTY_POINTS = 6;
const WARNING_FREE_COUNT = 1;
const WARNING_PENALTY_POINTS = 5;
const WARNED_VIOLATION_KEYS = new Set(['interference', 'coachCommunication', 'communicationRule']);
const C2_PAIR_BONUS = 50;
const C2_POSITIONS = C2_POSITION_LAYOUT;
const C1_MAX_PROJECTILES = 20;
const C1_TIER_POINTS = [20, 30, 40, 50];
const C1_GRIDS = [
  { key: 'A', points: 10 },
  { key: 'B', points: 20 },
  { key: 'C', points: 30 },
  { key: 'D', points: 40 },
  { key: 'E', points: 50 }
];

document.documentElement.dataset.appVersion = APP_VERSION;

const state = {
  user: null,
  session: null,
  assignments: [],
  competitions: [],
  assignment: null,
  competition: null,
  teams: [],
  resultsByTeam: new Map(),
  submittedScores: new Map(),
  draftsByTeam: new Map(),
  activeChallenge: 1,
  teamListChallenge: 1,
  c1RoundConfirmed: false,
  legacyRoundConfirmed: false,
  loadSequence: 0,
  confirmingRound: false,
  team: null,
  raw: null,
  result: null,
  revision: 0,
  officialBase: null,
  savedRawContent: null,
  draftConflict: false,
  submitting: false,
  viewOnly: false,
  step: 'teams',
  saveTimer: null,
  lockTimer: null,
  correctionTimer: null,
  inspectionCorrectionDeadline: null,
  inspectionCorrectionRemaining: 30,
  realtimeReconnect: true,
  realtimeSocket: null,
  realtimeTimer: null,
  loggingOut: false
};

function serializeSignatureCanvas(canvas) {
  const maxEdge = Math.max(canvas.width, canvas.height);
  if (maxEdge <= MAX_SIGNATURE_EDGE_PX) return canvas.toDataURL('image/png');
  const scale = MAX_SIGNATURE_EDGE_PX / maxEdge;
  const target = document.createElement('canvas');
  target.width = Math.max(1, Math.round(canvas.width * scale));
  target.height = Math.max(1, Math.round(canvas.height * scale));
  const targetContext = target.getContext('2d');
  if (!targetContext) return canvas.toDataURL('image/png');
  targetContext.drawImage(canvas, 0, 0, target.width, target.height);
  return target.toDataURL('image/png');
}

async function api(path, options = {}) { return window.parent.scienceRuntime.request(path, options); }

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function objectValue(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function setTeamStatus(text, kind = '') {
  const el = $('teamStatus');
  if (!el) return;
  el.textContent = text;
  el.className = `status-line ${kind}`.trim();
}

function setFlowStatus(text, kind = '') {
  const el = $('flowStatus');
  if (!el) return;
  el.textContent = text;
  el.className = `status-line ${kind}`.trim();
}

function showError(text) {
  $('loadingScreen').hidden = true;
  $('app').hidden = true;
  $('errorScreen').hidden = false;
  $('errorText').textContent = text;
}

function defaultViolations() {
  return VIOLATION_TYPES.reduce((items, type) => {
    items[type.key] = { warningCount: 0, penaltyCount: 0, note: '' };
    return items;
  }, {});
}

function normalizeViolations(source = {}) {
  const input = objectValue(source);
  const result = defaultViolations();
  VIOLATION_TYPES.forEach((type) => {
    const value = objectValue(input[type.key]);
    result[type.key] = {
      warningCount: nonNegativeInteger(value.warningCount ?? value.warnings, 0),
      penaltyCount: nonNegativeInteger(value.penaltyCount ?? value.penalties, 0),
      note: String(value.note || '')
    };
  });
  return result;
}

function defaultChallenge1() {
  return {
    penaltyRuleVersion: RULE_VERSION,
    inspection: { sizeCheck: '', weightGrams: null, result: '' },
    liveViolations: defaultViolations(),
    liveFinished: false,
    scoreInput: { transportedProjectiles: null },
    signature: '',
    confirmed: false,
    confirmedAt: ''
  };
}

function defaultChallenge2() {
  return {
    penaltyRuleVersion: RULE_VERSION,
    inspection: { sizeCheck: 'NOT_APPLICABLE', weightGrams: null, result: '' },
    liveViolations: defaultViolations(),
    liveFinished: false,
    scoreInput: { zones: { A: 0, B: 0, C: 0, D: 0, E: 0 } },
    signature: '',
    confirmed: false,
    confirmedAt: ''
  };
}

function normalizeChallenge(rawChallenge, challenge) {
  const base = challenge === 1 ? defaultChallenge1() : defaultChallenge2();
  const source = objectValue(rawChallenge);
  const scoreInput = objectValue(source.scoreInput);
  const inspection = { ...base.inspection, ...objectValue(source.inspection) };
  const normalized = {
    ...base,
    ...source,
    inspection,
    liveViolations: normalizeViolations(source.liveViolations),
    scoreInput: { ...base.scoreInput, ...scoreInput },
    signature: String(source.signature || ''),
    confirmed: source.confirmed === true,
    liveFinished: source.liveFinished === true
  };
  if (challenge === 2) {
    normalized.scoreInput.zones = normalizeZones(scoreInput.zones);
    if (scoreInput.positions != null || !Object.values(normalized.scoreInput.zones).some(Boolean)) {
      normalized.scoreInput.positions = normalizePositions(scoreInput.positions);
    }
  }
  return normalized;
}

function normalizeZones(source = {}) {
  const input = objectValue(source);
  return C2_ZONES.reduce((zones, zone) => {
    zones[zone.key] = nonNegativeInteger(input[zone.key], 0);
    return zones;
  }, {});
}

function normalizePositions(source = {}) {
  const input = objectValue(source);
  return Object.fromEntries(C2_POSITIONS.map(position => [position.key, nonNegativeInteger(input[position.key], 0)]));
}

function normalizeC1Grids(source) {
  const input = objectValue(source);
  return C1_GRIDS.reduce((counts, grid) => {
    counts[grid.key] = nonNegativeInteger(input[grid.key], 0);
    return counts;
  }, {});
}

function normalizeRaw(raw = {}, versionHint = RULE_VERSION) {
  const input = objectValue(raw);
  return {
    ...input,
    ruleVersion: input.ruleVersion || versionHint,
    challenge1: normalizeChallenge(input.challenge1, 1),
    challenge2: normalizeChallenge(input.challenge2, 2),
    finalSignature: String(input.finalSignature || '')
  };
}

function nonNegativeInteger(value, fallback = null, max = Infinity) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) return fallback;
  return Math.min(number, max);
}

function nonNegativeWeight(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const text = String(value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return fallback;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function challengeKey(challenge = state.activeChallenge) {
  return challenge === 2 ? 'challenge2' : 'challenge1';
}

function challengeData(challenge = state.activeChallenge) {
  if (!state.raw) state.raw = normalizeRaw();
  return state.raw[challengeKey(challenge)];
}

function markChallengeDirty(challenge = state.activeChallenge) {
  const data = challengeData(challenge);
  if (!data.confirmed) return;
  data.confirmed = false;
  data.confirmedAt = '';
  if (challenge === 1) {
    state.c1RoundConfirmed = false;
    saveNavigation();
  }
}

function activeChallengeFromCompetition(competition) {
  return 1;
}

function challengeSelectionKey() {
  return `${MODULE_ID}:navigation:${state.user.id}:${state.assignment.id}`;
}

function allAssignedConfirmed(challenge) {
  const rows = assignedRows();
  return rows.length > 0 && rows.every(({ team }) => completionForRow(rawForTeam(team), state.resultsByTeam.get(team.id), challenge));
}

function canEnterCompetition2() {
  return testModeEnabled() || state.c1RoundConfirmed;
}

function testModeEnabled() { return state.competition?.settings?.jrScienceTestMode === true; }
function testRaw() {
  return normalizeRaw({ruleVersion:RULE_VERSION,challenge1:{scoreInput:{transportedProjectiles:20}}});
}

function saveNavigation() {
  try {
    practiceStorage.setItem(challengeSelectionKey(), JSON.stringify({
      challenge: state.teamListChallenge
    }));
  } catch {
    // Keep the current selection in memory when browser storage is unavailable.
  }
}

function selectCompetition(challenge) {
  if (state.step !== 'selection' || (challenge === 2 && !canEnterCompetition2())) return;
  state.teamListChallenge = challenge;
  $('teamSearch').value = '';
  renderTeamScreen();
  window.scrollTo(0, 0);
}

async function confirmCompetitionRound() {
  if (state.step !== 'teams' || state.confirmingRound || !allAssignedConfirmed(state.teamListChallenge)) return;
  if (state.teamListChallenge === 1 && state.c1RoundConfirmed) return;
  state.confirmingRound = true;
  $('teamScreen').inert = true;
  $('confirmRoundBtn').disabled = true;
  try {
    await loadJudgeData();
    if (!allAssignedConfirmed(state.teamListChallenge)) {
      renderTeamScreen();
      setTeamStatus('Some teams still need confirmation', 'error');
      return;
    }
    if (state.teamListChallenge === 1) {
      const progress = await api('/api/modules/jr-science/competition-1/confirm', {
        method: 'POST', body: { assignmentId: state.assignment.id }
      });
      state.c1RoundConfirmed = progress.c1RoundConfirmed === true;
    }
    renderSelectionScreen();
  } catch (error) {
    const counts = error.data;
    const detail = error.message === 'JR_SCIENCE_C1_INCOMPLETE' && Number.isSafeInteger(counts?.incomplete)
      ? ` (${counts.completed}/${counts.total} complete; ${counts.incomplete} incomplete)` : '';
    setTeamStatus(`Confirm failed: ${error.message}${detail}`, 'error');
  } finally {
    state.confirmingRound = false;
    $('teamScreen').inert = false;
    $('confirmRoundBtn').disabled = state.teamListChallenge === 1 && state.c1RoundConfirmed;
  }
}

function teamMeta(team) {
  return objectValue(team?.metadata);
}

function teamCodeFor(team, order = null) {
  const meta = teamMeta(team);
  const fieldCode = String(meta.competitionField || meta.field || 'A').trim().toUpperCase() || 'A';
  const resolvedOrder = order ?? assignedRows().find(row => row.team.id === team?.id)?.order ?? 1;
  return `JS${fieldCode}${String(resolvedOrder).padStart(2, '0')}`;
}

function sortTeamsByImportOrder(teams) {
  return [...teams].sort((left, right) => {
    const leftMeta = teamMeta(left);
    const rightMeta = teamMeta(right);
    const leftOrder = Number(leftMeta.importOrder);
    const rightOrder = Number(rightMeta.importOrder);
    if (Number.isFinite(leftOrder) && Number.isFinite(rightOrder) && leftOrder !== rightOrder) return leftOrder - rightOrder;
    if (Number.isFinite(leftOrder) && !Number.isFinite(rightOrder)) return -1;
    if (!Number.isFinite(leftOrder) && Number.isFinite(rightOrder)) return 1;
    return String(leftMeta.competitionField || '').localeCompare(String(rightMeta.competitionField || ''), undefined, { numeric: true })
      || String(leftMeta.tableNumber || '').localeCompare(String(rightMeta.tableNumber || ''), undefined, { numeric: true })
      || String(left.teamNumber || '').localeCompare(String(right.teamNumber || ''), undefined, { numeric: true });
  });
}

function assignedRows() {
  // Keep local numbering stable when completed teams move down or search filters the list.
  return sortTeamsByImportOrder(state.teams.filter(team => team.active))
    .map((team, index) => ({ team, order: index + 1 }));
}

function rawForTeam(team) {
  if (testModeEnabled() && state.teamListChallenge === 2) return testRaw();
  const result = state.resultsByTeam.get(team.id);
  if (normalTerminalCorrection(team, result)) {
    const draft = actorDraftFor(team);
    return normalizeRaw(clone(draft.payload), draft.ruleVersion);
  }
  if (result?.rawInput) return normalizeRaw(clone(result.rawInput), result.ruleVersion || LEGACY_RULE_VERSION);
  const draft = state.draftsByTeam.get(team.id);
  if (draft?.payload) return normalizeRaw(clone(draft.payload), draft.ruleVersion || LEGACY_RULE_VERSION);
  return normalizeRaw();
}

function c1GrossScore(transported) {
  return C1_TIER_POINTS.reduce((total, points, tier) => {
    const count = Math.min(5, Math.max(0, transported - (tier * 5)));
    return total + (count * points);
  }, 0);
}

function calculateViolations(violations, ruleVersion = state.raw?.ruleVersion || RULE_VERSION) {
  const byType = normalizeViolations(violations);
  const legacy = ruleVersion === LEGACY_RULE_VERSION;
  let warningCount = 0;
  VIOLATION_TYPES.forEach((type) => {
    const item = byType[type.key];
    if (legacy ? ['accessRestriction', 'interference', 'communicationRule', 'other'].includes(type.key) : WARNED_VIOLATION_KEYS.has(type.key)) warningCount += item.warningCount;
    item.penaltyDeduction = -(item.penaltyCount * type.points);
  });
  const explicitPenaltyCount = VIOLATION_TYPES.reduce((sum, type) => sum + byType[type.key].penaltyCount, 0);
  const warningPenaltyCount = Math.max(0, warningCount - WARNING_FREE_COUNT);
  const penaltyCount = legacy ? warningPenaltyCount : warningPenaltyCount + explicitPenaltyCount;
  const explicitPenaltyDeduction = VIOLATION_TYPES.reduce((sum, type) => sum + byType[type.key].penaltyDeduction, 0);
  const penaltyDeduction = legacy
    ? -(warningPenaltyCount * LEGACY_WARNING_PENALTY_POINTS)
    : -(warningPenaltyCount * WARNING_PENALTY_POINTS) + explicitPenaltyDeduction;
  return { byType, warningCount, penaltyCount, violationCount: legacy ? warningCount : warningCount + explicitPenaltyCount, penaltyDeduction };
}

function calculate(raw = state.raw) {
  if (state.viewOnly && raw === state.raw && state.result?.calculated
    && !(state.activeChallenge === 1 && normalTerminalCorrection(state.team, state.result))) {
    const saved = clone(state.result.calculated);
    saved.challenge2.pairedZones ||= [];
    saved.challenge2.pairBonus ||= 0;
    return saved;
  }
  const data = normalizeRaw(raw);
  const c1 = data.challenge1;
  const c2 = data.challenge2;
  const c1Grids = c1.scoreInput.zones == null ? null : normalizeC1Grids(c1.scoreInput.zones);
  const transported = c1Grids
    ? C1_GRIDS.reduce((total, grid) => total + c1Grids[grid.key], 0)
    : nonNegativeInteger(c1.scoreInput.transportedProjectiles, null, C1_MAX_PROJECTILES);
  const c1Gross = c1Grids
    ? C1_GRIDS.reduce((total, grid) => total + (c1Grids[grid.key] * grid.points), 0)
    : c1GrossScore(transported || 0);
  const c1Violations = calculateViolations(c1.liveViolations, data.ruleVersion);
  const scoreFloor = data.ruleVersion === LEGACY_RULE_VERSION ? 0 : -Infinity;
  const c1Final = Math.max(scoreFloor, c1Gross + c1Violations.penaltyDeduction);
  const positions = c2.scoreInput.positions == null ? null : normalizePositions(c2.scoreInput.positions);
  const zones = positions ? normalizeZones() : normalizeZones(c2.scoreInput.zones);
  if (positions) C2_POSITIONS.forEach(position => { zones[position.zone] += positions[position.key]; });
  const c2Used = C2_ZONES.reduce((total, zone) => total + zones[zone.key], 0);
  const c2Gross = C2_ZONES.reduce((total, zone) => total + (zones[zone.key] * zone.points), 0);
  const pairedZones = positions ? C2_ZONES.filter(zone => positions[`${zone.key}1`] > 0 && positions[`${zone.key}2`] > 0).map(zone => zone.key) : [];
  const pairBonus = pairedZones.length * C2_PAIR_BONUS;
  const c2Violations = calculateViolations(c2.liveViolations, data.ruleVersion);
  const c2Final = Math.max(scoreFloor, c2Gross + pairBonus + c2Violations.penaltyDeduction);
  const c1Weight = nonNegativeWeight(c1.inspection.weightGrams, null);
  const c2Weight = nonNegativeWeight(c2.inspection.weightGrams, null);
  return {
    challenge1: {
      inspection: c1.inspection,
      zones: c1Grids,
      transportedProjectiles: transported,
      grossScore: c1Gross,
      ...c1Violations,
      finalScore: c1Final,
      confirmed: c1.confirmed === true,
      signed: hasSignature(c1.signature)
    },
    challenge2: {
      inspection: c2.inspection,
      availableProjectilesFromC1: transported || 0,
      zones,
      positions,
      totalProjectilesUsed: c2Used,
      grossScore: c2Gross,
      pairedZones,
      pairBonus,
      ...c2Violations,
      finalScore: c2Final,
      confirmed: c2.confirmed === true,
      signed: hasSignature(c2.signature) || hasSignature(data.finalSignature),
      validProjectileTotal: c2Used <= (transported || 0) && (!positions || Object.values(positions).every(count => count <= 3))
    },
    totalScore: c1Final + c2Final,
    totalWeightGrams: c1Weight !== null && c2Weight !== null ? c1Weight + c2Weight : null
  };
}

function hasSignature(value) {
  return String(value || '').startsWith('data:image/png;base64,');
}

function formatPoints(value) {
  return `${Number(value || 0)} P`;
}

function formatDeduction(value) {
  return value < 0 ? `${value} P` : '0 P';
}

function formatWeight(value) {
  const weight = nonNegativeWeight(value, null);
  if (weight === null) return '-';
  const display = Number.isInteger(weight) ? String(weight) : weight.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${display} g`;
}

function inspectionDisplay(challenge, raw) {
  const result = raw[challengeKey(challenge)].inspection.result;
  if (result === 'PASSED') return { label: 'Passed', tone: 'ok' };
  if (result === 'CORRECTION_REQUIRED') return { label: 'Correction', tone: 'warn' };
  if (result === 'NOT_QUALIFIED') return { label: 'Not Qualified', tone: 'bad' };
  return { label: 'Required', tone: 'warn' };
}

function competitionDisplay(challenge, raw, finalResult) {
  if (challenge === 1) {
    if (raw.challenge1.confirmed) return { label: 'Scored', tone: 'ok' };
    if (raw.challenge1.inspection.result === 'PASSED') return { label: 'Ready', tone: 'ok' };
    if (raw.challenge1.inspection.result === 'CORRECTION_REQUIRED') return { label: 'Correction', tone: 'warn' };
    if (raw.challenge1.inspection.result === 'NOT_QUALIFIED') return { label: 'Not Qualified', tone: 'bad' };
    return { label: 'Waiting', tone: 'warn' };
  }
  if (finalResult?.score !== null && finalResult?.score !== undefined) return { label: 'Scored', tone: 'ok' };
  if (!raw.challenge1.confirmed) return { label: 'Need C1', tone: 'warn' };
  if (raw.challenge2.inspection.result === 'PASSED') return { label: 'Ready', tone: 'ok' };
  if (raw.challenge2.inspection.result === 'CORRECTION_REQUIRED') return { label: 'Correction', tone: 'warn' };
  if (raw.challenge2.inspection.result === 'NOT_QUALIFIED') return { label: 'Not Qualified', tone: 'bad' };
  return { label: 'Waiting', tone: 'warn' };
}

function terminalOfficial(result) {
  return result?.jrScience?.officialStatus === 'ACCEPTED'
    && ['NOT_QUALIFIED', 'ZERO_TRANSPORTED'].includes(result.jrScience.outcome)
    && result.jrScience.terminal?.outcome === result.jrScience.outcome
    && result.submissionId && result.score === 0;
}

function officialForEdit(result) {
  if (!result?.submissionId || !Number.isFinite(result.score)) return false;
  return result.jrScience ? result.jrScience.officialStatus === 'ACCEPTED'
    : hasSubmittedChallenge2Result(result.rawInput, result);
}

function actorDraftFor(team) {
  const result = state.resultsByTeam.get(team.id);
  if (result?.jrScience) {
    if (result.jrScience.draftScopeValid !== true) throw new Error('Draft scope needs Admin review. No draft was changed.');
    return result.jrScience.actorDraft;
  }
  const draft = state.draftsByTeam.get(team.id);
  return draft?.userId === state.user.id && draft.competitionId === team.competitionId ? draft : null;
}

function normalTerminalCorrection(team, result) {
  if (!team || result?.teamId !== team.id || !terminalOfficial(result)
    || state.competition?.id !== team.competitionId || state.competition.ruleVersion !== RULE_VERSION
    || result.ruleVersion !== RULE_VERSION
    || result.jrScience.draftScopeValid !== true) return false;
  const draft = actorDraftFor(team), raw = draft?.payload, c1 = raw?.challenge1;
  const count = c1?.scoreInput?.transportedProjectiles;
  // A working C1 correction may supersede terminal display only for the
  // server-projected actor Draft against this exact accepted Official.
  return draft?.userId === state.user?.id && draft.teamId === team.id
    && draft.eventId === team.eventId && draft.competitionId === team.competitionId
    && (draft.categoryId === null || draft.categoryId === team.categoryId)
    && draft.moduleId === MODULE_ID && draft.status === 'DRAFT'
    && Number.isSafeInteger(draft.revision) && draft.revision > 0
    && draft.revision === result.jrScience.actorDraftRevision
    && draft.ruleVersion === RULE_VERSION && raw?.ruleVersion === RULE_VERSION
    && raw._editBaseSubmissionId === result.submissionId && c1?.confirmed === true
    && c1.penaltyRuleVersion === RULE_VERSION
    && c1.inspection?.result === 'PASSED' && c1.inspection.sizeCheck === 'PASS'
    && nonNegativeWeight(c1.inspection.weightGrams, null) !== null
    && typeof c1.signature === 'string' && hasSignature(c1.signature)
    && c1.signature.slice('data:image/png;base64,'.length).trim().length > 0
    && (typeof count === 'number' || typeof count === 'string')
    && Number.isSafeInteger(Number(count)) && Number(count) > 0 && Number(count) <= C1_MAX_PROJECTILES;
}

function assertTerminalContext() {
  const result = state.resultsByTeam.get(state.team.id);
  if (!result?.jrScience || result.jrScience.draftScopeValid !== true
    || !Number.isSafeInteger(result.jrScience.actorDraftRevision)) {
    throw new Error('Terminal submission unavailable: reload after the JR backend update.');
  }
}

function scoredRaw(raw) {
  const { _editBaseSubmissionId, _terminal, ...input } = clone(raw);
  return input;
}

function hasNewC2CorrectionSignature(raw, result) {
  const signature = raw.challenge2?.signature || raw.finalSignature;
  const officialSignature = result?.rawInput?.challenge2?.signature || result?.rawInput?.finalSignature;
  return typeof signature === 'string' && hasSignature(signature)
    && signature.slice('data:image/png;base64,'.length).trim().length > 0 && signature !== officialSignature;
}

function completionForRow(raw, result, challenge = state.activeChallenge) {
  if (challenge === 1 && typeof result?.jrScience?.c1Complete === 'boolean') return result.jrScience.c1Complete;
  const team = state.teams.find(team => team.id === result?.teamId);
  if (terminalOfficial(result) && !normalTerminalCorrection(team, result)) return true;
  if (challenge === 1) {
    return raw.challenge1?.inspection?.result === 'NOT_QUALIFIED'
      || raw.challenge1?.confirmed === true;
  }
  return raw.challenge1?.inspection?.result === 'NOT_QUALIFIED'
    || hasSubmittedChallenge2Result(raw, result);
}

function hasSubmittedChallenge2Result(raw, result) {
  if (terminalOfficial(result)) return false;
  const challenge2 = raw?.challenge2;
  const calculatedChallenge2 = result?.calculated?.challenge2;
  return Number.isFinite(result?.score)
    && typeof result?.submissionId === 'string'
    && result.submissionId.length > 0
    && challenge2?.confirmed === true
    && calculatedChallenge2?.confirmed === true
    && Number.isFinite(calculatedChallenge2.finalScore);
}

function teamListCompletionGroup(raw, result, challenge) {
  if (challenge !== 2) return completionForRow(raw, result, challenge) ? 1 : 0;
  if (raw.challenge1?.inspection?.result === 'NOT_QUALIFIED') return 2;
  return hasSubmittedChallenge2Result(raw, result) ? 1 : 0;
}

function sortIncompleteRowsFirst(rows, challenge = state.activeChallenge) {
  const allRows = assignedRows();
  const allTeamsComplete = allRows.length > 0 && allRows.every((row) => completionForRow(
    rawForTeam(row.team), state.resultsByTeam.get(row.team.id), challenge
  ));
  if (allTeamsComplete) return [...rows].sort((left, right) => left.order - right.order);
  return [...rows].sort((left, right) => {
    const leftGroup = teamListCompletionGroup(rawForTeam(left.team), state.resultsByTeam.get(left.team.id), challenge);
    const rightGroup = teamListCompletionGroup(rawForTeam(right.team), state.resultsByTeam.get(right.team.id), challenge);
    if (leftGroup !== rightGroup) return leftGroup - rightGroup;
    return left.order - right.order;
  });
}

async function restore() {
  try {
    const data = await api('/api/session/restore');
    state.user = data.user;
    state.session = data.session;
    await boot();
  } catch (error) {
    if (state.loggingOut) return;
    if (error.message === 'UNAUTHENTICATED') window.parent.signOut();
    else showError(`Unable to load Jr.Science. ${error.message}`);
  }
}

async function boot() {
  state.assignments = await api('/api/assignments');
  state.competitions = await api('/api/competitions');
  const preferred = state.assignments.find((assignment) => assignment.id === state.session?.activeAssignmentId);
  const preferredCompetition = preferred ? state.competitions.find((competition) => competition.id === preferred.competitionId) : null;
  state.assignment = preferredCompetition?.moduleId === MODULE_ID
    ? preferred
    : state.assignments.find((assignment) => {
      const competition = state.competitions.find((item) => item.id === assignment.competitionId);
      return competition?.moduleId === MODULE_ID;
    });

  if (!state.assignment) {
    showError('No Jr.Science assignment found for this judge.');
    return;
  }

  await api('/api/session/assignment', { method: 'POST', body: { assignmentId: state.assignment.id } }).catch(() => {});
  state.competition = state.competitions.find((competition) => competition.id === state.assignment.competitionId);
  state.teamListChallenge = activeChallengeFromCompetition(state.competition);
  try {
    const navigation = objectValue(JSON.parse(practiceStorage.getItem(challengeSelectionKey()) || '{}'));
    if (navigation.challenge === 1 || navigation.challenge === 2) state.teamListChallenge = navigation.challenge;
    state.legacyRoundConfirmed = navigation.c1RoundConfirmed === true;
  } catch {
    // The server phase remains the default when browser storage is unavailable.
  }
  $('judgeName').textContent = state.user?.displayName || 'Judge';
  await loadJudgeData();
  if (state.user?.role === 'JUDGE') await showJudgeAssignmentConfirmation({
    moduleId: MODULE_ID, user: state.user, assignment: state.assignment, competition: state.competition,
    sessionId: state.session?.id, extraFields: [
      { label: 'Competition Area', value: [...new Set(state.teams.map((team) => team.metadata?.competitionField || team.metadata?.field).filter(Boolean))].join(', ') || '-' },
      { label: 'Assigned Teams', value: `${state.teams.length} Teams` }
    ], onLogout: logout
  });
  if (state.loggingOut) return;
  $('loadingScreen').hidden = true;
  $('app').hidden = false;
  renderSelectionScreen();
  connectRealtime();
}

let rosterRequest = null;
function loadJudgeData() {
  if (!rosterRequest) rosterRequest = fetchJudgeData().finally(() => { rosterRequest = null; });
  return rosterRequest;
}

async function fetchJudgeData() {
  if (!state.competition || !state.assignment) return;
  const sequence = ++state.loadSequence;
  const resultsData = await api(`/api/judge/roster?assignmentId=${encodeURIComponent(state.assignment.id)}`);
  const { assignment, competition, teams, progress } = resultsData;
  if (sequence !== state.loadSequence) return;
  state.assignments = state.assignments.map(row => row.id === assignment.id ? assignment : row);
  state.assignment = assignment;
  state.competitions = state.competitions.map(row => row.id === competition.id ? competition : row);
  state.competition = competition;
  state.teams = teams;
  state.resultsByTeam = new Map((resultsData.rows || []).map((row) => [row.teamId, row]));
  state.draftsByTeam = new Map(resultsData.drafts.map(draft => [draft.teamId, draft]));
  state.c1RoundConfirmed = progress.c1RoundConfirmed === true;
  state.c1CompetitionProgress = progress;
  if (!canEnterCompetition2()) state.teamListChallenge = 1;
  state.legacyRoundConfirmed = false;
}

function renderChallengeHeader() {
  const challenge = CHALLENGES[state.activeChallenge];
  const meta = teamMeta(state.team);
  $('app').dataset.challenge = String(state.activeChallenge);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.activeChallenge === 1 ? '#BCEEF0' : '#5FEBEF');
  $('headerMissionTitle').textContent = `${challenge.label}${state.testRun || (testModeEnabled() && state.activeChallenge === 2) ? ' / TEST' : ''}`;
  const competitionArea = String(meta.competitionField || meta.field || '').trim();
  $('headerMissionName').textContent = state.activeChallenge === 1 && competitionArea
    ? `Competition Area ${competitionArea} · ${challenge.title}`
    : challenge.title;
}

function assignedFieldsLabel() {
  const fields = [...new Set(state.teams.filter(team => team.active).map(team => {
    const meta = teamMeta(team);
    return String(meta.competitionField || meta.field || '').trim();
  }).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return `Field ${fields.join(', ') || '-'}`;
}

function resetFlowScreen() {
  stopCorrectionTimer();
  stopLockHeartbeat();
  document.body.classList.remove('inspection-locked');
  $('app').classList.remove('inspection-mode');
  $('flowScreen').classList.remove('inspection-page');
  $('flowScreen').classList.remove('compact-flow-page');
  state.team = null;
  state.raw = null;
  state.result = null;
  state.viewOnly = false;
  state.testRun = false;
  $('flowScreen').hidden = true;
  $('backToTeamsBtn').hidden = true;
}

function ensureHeaderControls() {
  const header = document.querySelector('.app-header');
  let controls = document.querySelector('.team-header-controls');
  if (controls) return controls;
  controls = document.createElement('div');
  controls.className = 'team-header-controls';
  controls.append($('judgeName'), $('backToTeamsBtn'));
  header.insertBefore(controls, document.querySelector('.session'));
  return controls;
}

function restoreProgressBlock() {
  const topStack = document.querySelector('.top-stack');
  topStack.append($('progressBlock'));
}

function ensureLogoutButton() {
  let button = $('logoutBtn');
  if (button) return button;
  const session = document.querySelector('.session');
  if (!session) return null;
  button = document.createElement('button');
  button.id = 'logoutBtn';
  button.type = 'button';
  button.textContent = 'Logout';
  session.append(button);
  button.addEventListener('click', logout);
  return button;
}

function renderSelectionScreen() {
  if (state.loggingOut) return;
  resetFlowScreen();
  state.step = 'selection';
  ensureHeaderControls();
  restoreProgressBlock();
  $('app').classList.remove('team-list-mode');
  ensureLogoutButton();
  $('judgeName').hidden = false;
  $('selectionScreen').hidden = false;
  $('teamScreen').hidden = true;
  $('progressBlock').hidden = true;
  $('app').dataset.challenge = 'selection';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#5FEBEF');
  $('headerMissionTitle').textContent = testModeEnabled() ? 'Jr.Science / TEST MODE' : 'Jr.Science';
  $('headerMissionName').textContent = '';
  const rows = assignedRows();
  for (const challenge of [1, 2]) {
    const completed = rows.filter(({ team }) => completionForRow(rawForTeam(team), state.resultsByTeam.get(team.id), challenge)).length;
    $(`competition${challenge}Progress`).textContent = `Completed ${completed} / ${rows.length}`;
    const badge = $(`competition${challenge}CompleteBadge`);
    const isComplete = challenge === 1 ? state.c1RoundConfirmed : rows.length > 0 && completed === rows.length;
    badge.hidden = !isComplete;
    badge.setAttribute('aria-hidden', String(!isComplete));
  }
  const c2Available = canEnterCompetition2();
  $('chooseCompetition2Btn').disabled = !c2Available;
  $('competition2Locked').hidden = c2Available;
  $('competition2Locked').textContent = `Competition 1: ${state.c1CompetitionProgress?.completed || 0} / ${state.c1CompetitionProgress?.total || 0} teams completed`;
  if (c2Available) $('chooseCompetition2Btn').removeAttribute('aria-describedby');
  else $('chooseCompetition2Btn').setAttribute('aria-describedby', 'competition2Locked');
  saveNavigation();
  window.scrollTo(0, 0);
}

function renderTeamListRows(rows, visibleRows) {
  const list = $('teamList');
  list.replaceChildren();
  if (!visibleRows.length) {
    list.innerHTML = '<div class="empty-state">No Jr.Science teams match this search.</div>';
    setTeamStatus(rows.length ? 'Search filtered all teams' : 'No teams assigned', rows.length ? '' : 'error');
    return;
  }

  const tableHead = document.createElement('div');
  tableHead.className = 'team-table-head';
  tableHead.dataset.challenge = String(state.activeChallenge);
  tableHead.setAttribute('aria-hidden', 'true');
  const tableHeadLabels = state.activeChallenge === 1 ? [
    ['No.'],
    ['Field'],
    ['Table', 'Number'],
    ['Team', 'Number'],
    ['Team', 'Name'],
    ['Inspection'],
    ['Score'],
    ['Status']
  ] : [
    ['No.'],
    ['Field'],
    ['Table', 'Number'],
    ['Team', 'Number'],
    ['Team', 'Name'],
    ['Transported'],
    ['Score'],
    ['Status']
  ];
  tableHead.innerHTML = tableHeadLabels.map((label) => `<span>${Array.isArray(label) ? label.map(line => `<b>${line}</b>`).join('') : label}</span>`).join('');
  list.append(tableHead);
  visibleRows.forEach((row) => list.append(renderTeamCard(row)));
  setTeamStatus('', 'team-status-empty');
}

function getVisibleTeamRows(rows) {
  const search = $('teamSearch').value.trim().toLowerCase();
  return sortIncompleteRowsFirst(rows.filter((row) => {
    if (!search) return true;
    const meta = teamMeta(row.team);
    return [
      meta.tableNumber,
      row.team.teamNumber,
      row.team.name
    ].map((value) => String(value ?? '').trim().toLowerCase()).join(' ').includes(search);
  }), state.activeChallenge);
}

function renderTeamScreen() {
  if (state.loggingOut) return;
  resetFlowScreen();
  state.step = 'teams';
  ensureHeaderControls();
  $('app').classList.add('team-list-mode');
  $('logoutBtn')?.remove();
  $('judgeName').hidden = false;
  state.activeChallenge = state.teamListChallenge;
  $('teamScreen').hidden = false;
  $('selectionScreen').hidden = true;
  $('backToTeamsBtn').hidden = false;
  $('teamHomeBtn').hidden = true;
  $('teamSearchBtn').hidden = true;
  $('teamSearchBox').hidden = false;
  $('progressBlock').hidden = false;

  const challenge = CHALLENGES[state.activeChallenge];
  const roundComplete = allAssignedConfirmed(state.activeChallenge);
  const c1Confirmed = state.activeChallenge === 1 && state.c1RoundConfirmed;
  renderChallengeHeader();
  // Both entry points already own one banner/button. Keep the same toolbar
  // parent and order for C1 and C2, including direct C2 entry after reload.
  document.querySelector('.team-navigation').append($('progressBlock'), $('roundConfirmation'), $('teamSearchBox'));
  $('roundConfirmation').hidden = !roundComplete;
  $('confirmRoundBtn').hidden = !roundComplete;
  $('confirmRoundBtn').textContent = c1Confirmed ? 'Confirmed' : state.activeChallenge === 1 ? 'Submit' : 'Confirm';
  $('confirmRoundBtn').disabled = c1Confirmed || state.confirmingRound;
  saveNavigation();

  const rows = assignedRows();
  const visibleRows = getVisibleTeamRows(rows);
  const completed = rows.filter((row) => completionForRow(rawForTeam(row.team), state.resultsByTeam.get(row.team.id), state.activeChallenge)).length;
  const completionText = $('roundCompletionText');
  const completionLabel = c1Confirmed ? 'Completed' : 'Complete';
  if (completionText) completionText.textContent = `${completionLabel} ${completed} / ${rows.length}`;
  $('completedText').textContent = `${completionLabel} ${completed} / ${rows.length}`;
  $('teamCountText').textContent = `${rows.length} teams`;
  $('teamCountText').hidden = state.activeChallenge === 1;
  $('completedBar').style.width = rows.length ? `${Math.round((completed / rows.length) * 100)}%` : '0%';

  renderTeamListRows(rows, visibleRows);
}

function renderTeamCard(row) {
  const team = row.team;
  const raw = rawForTeam(team);
  const result = testModeEnabled() && state.activeChallenge === 2 ? null : state.resultsByTeam.get(team.id);
  const meta = teamMeta(team);
  const terminal = terminalOfficial(result);
  const terminalCorrection = terminal && normalTerminalCorrection(team, result);
  const calc = terminalCorrection ? calculate(raw) : result?.calculated || calculate(raw);
  const c1NotQualifiedInC2 = state.activeChallenge === 2 && !terminalCorrection
    && (terminal || raw.challenge1?.inspection?.result === 'NOT_QUALIFIED');
  const challenge2Submitted = state.activeChallenge === 2 && hasSubmittedChallenge2Result(raw, result);
  const hasStoredScore = result?.score !== null && result?.score !== undefined || state.submittedScores.has(team.id);
  const finalSubmitted = state.activeChallenge === 2 ? challenge2Submitted : hasStoredScore;
  const challengeInspection = raw[challengeKey(state.activeChallenge)]?.inspection;
  const priorNotQualified = c1NotQualifiedInC2;
  // A verified C1 correction resumes C2 at Inspection, even if the old
  // terminal snapshot retained a C2 NQ marker. Next still validates C2 weight.
  const notQualified = !(state.activeChallenge === 2 && terminalCorrection)
    && (challengeInspection?.result === 'NOT_QUALIFIED' || c1NotQualifiedInC2);
  const inspection = notQualified && state.activeChallenge === 2
    ? { label: 'Not Qualified', tone: 'bad' }
    : inspectionDisplay(state.activeChallenge, raw);
  const inspectionPassed = challengeInspection?.result === 'PASSED';
  const missionFinished = state.activeChallenge === 1 ? raw.challenge1.confirmed || notQualified : finalSubmitted || notQualified;
  const needsC1BeforeC2 = state.activeChallenge === 2 && !testModeEnabled() && !notQualified && !raw.challenge1.confirmed && !finalSubmitted;
  const primaryLabel = notQualified ? '0 P' : needsC1BeforeC2 ? 'Locked' : missionFinished ? 'View' : 'Score';
  const scoreStatus = notQualified
    ? '0 P'
    : state.activeChallenge === 1 && missionFinished
      ? formatPoints(calc.challenge1.finalScore)
      : missionFinished ? 'Completed' : '....';
  // A mistaken NOT_QUALIFIED mark must be correctable before an official
  // result exists.  Keep the correction inside the normal judge workflow;
  // the server still owns authorization, scope and Results Guard checks.
  const correctionEligible = notQualified && !finalSubmitted && !priorNotQualified;
  const showEdit = terminal && state.activeChallenge === 1 || correctionEligible || (!notQualified && missionFinished);
  const primaryChallenge = state.activeChallenge;
  const teamCode = teamCodeFor(team, row.order);
  const missionScore = terminal && !terminalCorrection ? 0 : state.activeChallenge === 1 ? calc.challenge1.finalScore : calc.challenge2.finalScore;
  const transportMetaHtml = state.activeChallenge === 1 || state.activeChallenge === 2
    ? `<span>Transported Successfully</span><b>${notQualified ? 0 : calc.challenge1.transportedProjectiles ?? 0} / ${C1_MAX_PROJECTILES}</b>`
    : '<span>Transported Successfully</span><b>....</b>';
  const inspectionCell = state.activeChallenge === 1
    ? `<div class="team-cell team-cell-inspection"><span>Inspection</span><b class="inspection-chip ${inspection.tone}">${inspectionPassed ? inspection.label : '....'}</b></div>`
    : '';

  const card = document.createElement('article');
  card.className = `team-card judge-v2-team-row${transportMetaHtml ? ' has-transport' : ''}`;
  card.dataset.challenge = String(state.activeChallenge);
  card.dataset.teamId = team.id;
  const teamHeading = escapeHtml(`${teamCode} - ${team.name}`);
  const scoreCell = `<div class="team-cell team-score-cell">${c1NotQualifiedInC2 ? '<b data-score-status>0 P</b>' : notQualified ? '<b class="team-not-qualified-icon" aria-label="Not Qualified" title="Not Qualified">×</b>' : missionFinished || !inspectionPassed ? `<b class="inspection-chip ${missionFinished ? 'ok' : 'warn'}" data-score-status>${missionFinished ? formatPoints(missionScore) : scoreStatus}</b>` : '<b class="inspection-chip">Pending</b>'}</div>`;
  const statusCell = c1NotQualifiedInC2
    ? `<div class="team-actions"><span data-c2-terminal-status>${terminal && result.jrScience.outcome === 'ZERO_TRANSPORTED' ? 'COMPLETED' : 'NOT QUALIFIED'}</span>${terminalCorrection ? '<button type="button" class="edit-button" data-team-action="edit-current">Edit</button>' : ''}</div>`
    : `<div class="team-actions ${showEdit ? 'split' : ''}"><button type="button" class="${missionFinished || finalSubmitted ? 'secondary' : ''}" data-team-action="primary" ${needsC1BeforeC2 ? 'disabled' : ''}>${primaryLabel}</button>${showEdit ? '<button type="button" class="edit-button" data-team-action="edit-current">Edit</button>' : ''}</div>`;
  card.innerHTML = state.activeChallenge === 1 ? `
    <span class="team-order" role="group" data-team-heading="${teamHeading}" aria-label="Team ${row.order}, ${teamHeading}"><span class="team-order-number">${row.order}</span></span>
    <span class="team-cell team-cell-field">${escapeHtml(meta.competitionField || meta.field || '-')}</span>
    <span class="team-cell team-cell-table">${escapeHtml(teamCode)}</span>
    <span class="team-cell team-cell-number">${escapeHtml(team.teamNumber)}</span>
    <span class="team-cell team-cell-name">${escapeHtml(team.name)}</span>
    <span class="team-cell team-cell-inspection"><b class="inspection-chip ${inspection.tone}">${inspectionPassed ? inspection.label : '....'}</b></span>
    ${scoreCell}
    ${statusCell}
  ` : `
    <span class="team-order" role="group" data-team-heading="${teamHeading}" aria-label="Team ${row.order}, ${teamHeading}"><span class="team-order-number">${row.order}</span></span>
    <span class="team-cell team-cell-field">${escapeHtml(meta.competitionField || meta.field || '-')}</span>
    <span class="team-cell team-cell-table">${escapeHtml(teamCode)}</span>
    <span class="team-cell team-cell-number">${escapeHtml(team.teamNumber)}</span>
    <span class="team-cell team-cell-name">${escapeHtml(team.name)}</span>
    <span class="team-cell team-transport-note">${escapeHtml(notQualified ? `0 / ${C1_MAX_PROJECTILES}` : `${calc.challenge1.transportedProjectiles ?? 0} / ${C1_MAX_PROJECTILES}`)}</span>
    ${scoreCell}
    ${statusCell}
  `;
  const primaryButton = card.querySelector('[data-team-action="primary"]');
  if (primaryButton) primaryButton.addEventListener('click', () => openTeam(team, missionFinished || finalSubmitted, primaryChallenge, missionFinished || finalSubmitted ? null : 'inspection'));
  const editCurrentButton = card.querySelector('[data-team-action="edit-current"]');
  if (editCurrentButton) editCurrentButton.addEventListener('click', () => openTeam(team, false, state.activeChallenge, null, correctionEligible));
  return card;
}

async function openTeam(team, viewOnly = false, challengeOverride = state.activeChallenge, stepOverride = null, correctionOverride = false) {
  try { await openTeamInternal(team, viewOnly, challengeOverride, stepOverride, correctionOverride); }
  catch (error) { setTeamStatus(error.message, 'error'); }
}

async function openTeamInternal(team, viewOnly = false, challengeOverride = state.activeChallenge, stepOverride = null, correctionOverride = false) {
  if (!viewOnly && challengeOverride === 2 && !canEnterCompetition2()) {
    setTeamStatus('Competition 2 locked: all teams must complete Competition 1 first.', 'error');
    return;
  }
  if (!viewOnly && !testModeEnabled()) {
    await loadJudgeData();
    const latest = state.resultsByTeam.get(team.id);
    if (challengeOverride === 2 && terminalOfficial(latest) && !normalTerminalCorrection(team, latest)) {
      setTeamStatus('This team is complete. Use Competition 1 Edit to correct its Official result.', 'error');
      return;
    }
    const scope = { moduleId: MODULE_ID, competitionId: team.competitionId, userId: state.user.id,
      teamId: team.id, ruleVersion: state.competition.ruleVersion || RULE_VERSION };
    const pending = pendingJrSubmission(scope);
    if (pending && latest?.submissionId === pending.submissionId) {
      try {
        verifyJrRosterReceipt(scope, pending, latest);
        confirmJrSubmission(scope, pending);
        renderTeamScreen();
        setTeamStatus('Previous submission verified. Select Edit for a new correction.', 'ok');
      } catch (error) { setTeamStatus(error.message, 'error'); }
      return;
    }
    if (officialForEdit(latest) && !(challengeOverride === 2 && normalTerminalCorrection(team, latest))
      && !window.confirm('Edit this Official result? The Official result remains unchanged until a signed correction is submitted. A fresh student signature is required.')) return;
  }
  stopCorrectionTimer();
  state.inspectionCorrectionDeadline = null;
  state.inspectionCorrectionRemaining = 30;
  state.activeChallenge = challengeOverride === 2 ? 2 : 1;
  state.testRun = testModeEnabled() && state.activeChallenge === 2;
  const result = state.testRun ? null : state.resultsByTeam.get(team.id);
  const draft = state.testRun || viewOnly ? null : actorDraftFor(team);
  const continuingC2Correction = !viewOnly && state.activeChallenge === 2 && normalTerminalCorrection(team, result);
  let raw = state.testRun ? testRaw() : viewOnly ? rawForTeam(team) : result?.rawInput ? normalizeRaw(clone(result.rawInput), result.ruleVersion)
    : draft?.payload ? normalizeRaw(clone(draft.payload), draft.ruleVersion) : normalizeRaw();
  if (!viewOnly && correctionOverride && raw[challengeKey(state.activeChallenge)]?.inspection?.result === 'NOT_QUALIFIED') {
    raw = normalizeRaw(clone(raw), raw.ruleVersion || LEGACY_RULE_VERSION);
    raw[challengeKey(state.activeChallenge)].inspection.result = '';
    raw[challengeKey(state.activeChallenge)].inspection.confirmedAt = '';
  }
  const submittedForChallenge = state.activeChallenge === 2
    ? hasSubmittedChallenge2Result(raw, result)
    : result?.score !== null && result?.score !== undefined;
  const editingFinal = !viewOnly && officialForEdit(result);
  if (editingFinal) {
    if (result.submissionId && draft?.payload?._editBaseSubmissionId === result.submissionId) raw = normalizeRaw(clone(draft.payload), draft.ruleVersion || LEGACY_RULE_VERSION);
    if (draft?.payload?._editBaseSubmissionId && draft.payload._editBaseSubmissionId !== result.submissionId
      && jrContent(scoredRaw(normalizeRaw(draft.payload))) !== jrContent(scoredRaw(normalizeRaw(result.rawInput)))) {
      setTeamStatus('Saved correction has a stale Official baseline. Ask Admin to review; no draft was changed.', 'error');
      return;
    }
    raw._editBaseSubmissionId = result.submissionId || null;
    // Preserve an in-progress correction's own signature on Home/re-entry;
    // copied ink from the accepted Official still requires a new signature.
    if (!continuingC2Correction || !hasNewC2CorrectionSignature(raw, result)) {
      raw[challengeKey(state.activeChallenge)].signature = '';
      raw[challengeKey(state.activeChallenge)].confirmed = false;
      raw[challengeKey(state.activeChallenge)].confirmedAt = '';
      raw.finalSignature = '';
    }
    if (state.activeChallenge === 1 && raw.challenge1.inspection.result === 'NOT_QUALIFIED') {
      raw.challenge1.inspection.result = '';
      raw.challenge1.inspection.confirmedAt = '';
    }
  }
  const upgradingRules = !viewOnly && raw.ruleVersion !== RULE_VERSION;
  if (upgradingRules) {
    if (!window.confirm('Apply 2027 PDF rules? Both competitions need a new penalty review and signature. Previous warnings and saved results will be retained.')) return;
    raw.ruleVersion = RULE_VERSION;
    for (const key of ['challenge1', 'challenge2']) {
      const data = raw[key];
      data.previousViolations = clone(data.liveViolations);
      data.liveViolations = defaultViolations();
      data.penaltyRuleVersion = '';
      data.confirmed = false;
      data.confirmedAt = '';
      data.signature = '';
      delete data.calculatedOutput;
    }
    raw.finalSignature = '';
    if (raw.challenge1.scoreInput.zones != null) {
      raw.challenge1.previousScoreInput = clone(raw.challenge1.scoreInput);
      raw.challenge1.scoreInput = { transportedProjectiles: null };
    }
    state.c1RoundConfirmed = false;
    saveNavigation();
  }
  if (!state.testRun && !viewOnly && raw.ruleVersion === RULE_VERSION && !raw.challenge1.confirmed) state.activeChallenge = 1;
  if (!state.testRun && state.activeChallenge === 2 && !raw.challenge1.confirmed) {
    setTeamStatus(`${team.teamNumber} needs confirmed Competition 1 first`, 'error');
    return;
  }

  const pending = !viewOnly && !state.testRun ? pendingJrSubmission({ moduleId: MODULE_ID,
    competitionId: team.competitionId, userId: state.user.id, teamId: team.id,
    ruleVersion: state.competition.ruleVersion || RULE_VERSION }) : null;
  if (pending) {
    const evidence = value => {
      const input = scoredRaw(normalizeRaw(value));
      for (const part of ['challenge1', 'challenge2']) {
        delete input[part].confirmed; delete input[part].confirmedAt;
        delete input[part].calculatedOutput;
      }
      return jrContent(input);
    };
    if (draft && draft.revision !== pending.expectedDraftRevision && evidence(draft.payload) !== evidence(pending.rawInput)) {
      setTeamStatus('Saved draft differs from the pending submission. Both are preserved; ask Admin to review.', 'error');
      return;
    }
    raw = normalizeRaw(clone(pending.rawInput));
  }
  state.team = team;
  state.raw = raw;
  state.result = result || null;
  state.revision = Number(draft?.revision || 0);
  state.officialBase = pending ? pending.baseSubmissionId ?? null : result?.submissionId || null;
  state.savedRawContent = jrContent(raw);
  state.draftConflict = false;
  state.viewOnly = viewOnly || (!pending && !editingFinal && Boolean(submittedForChallenge));

  if (!state.viewOnly && !state.testRun) {
    try {
      await api('/api/locks/acquire', { method: 'POST', body: { teamId: team.id } });
      startLockHeartbeat();
    } catch (error) {
      state.team = null;
      state.raw = null;
      setTeamStatus(error.message === 'LOCK_HELD' ? 'This team is locked by another judge' : error.message, 'error');
      return;
    }
  }

  renderStep(pending ? initialStep() : stepOverride || initialStep());
  if (!state.viewOnly && !state.testRun) beginSubmissionEdit(submissionScope());
  if (upgradingRules) scheduleDraftSave();
}

function initialStep() {
  if (state.viewOnly) return state.activeChallenge === 2 ? 'review' : 'review';
  const data = challengeData();
  if (state.activeChallenge === 2 && hasSubmittedChallenge2Result(state.raw, state.result)) return 'review';
  if (data.inspection.result === 'CORRECTION_REQUIRED') return 'inspection';
  if (data.inspection.result !== 'PASSED') return 'inspection';
  if (state.activeChallenge === 2 && nonNegativeWeight(data.inspection.weightGrams, null) === null) return 'inspection';
  if (state.activeChallenge === 1) return data.confirmed ? 'review' : 'scoring';
  return data.confirmed ? 'review' : 'scoring';
}

function renderStep(step) {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  stopCorrectionTimer();
  state.step = step;
  ensureHeaderControls();
  restoreProgressBlock();
  $('app').classList.remove('team-list-mode');
  if ([1, 2].includes(state.activeChallenge) && ['inspection', 'scoring', 'review'].includes(step)) $('logoutBtn')?.remove();
  else ensureLogoutButton();
  $('judgeName').hidden = false;
  renderChallengeHeader();
  const inspectionMode = step === 'inspection';
  document.body.classList.add('inspection-locked');
  $('app').classList.add('inspection-mode');
  $('flowScreen').classList.toggle('inspection-page', inspectionMode);
  $('flowScreen').classList.toggle('compact-flow-page', !inspectionMode);
  $('teamScreen').hidden = true;
  $('selectionScreen').hidden = true;
  $('flowScreen').hidden = false;
  $('backToTeamsBtn').hidden = false;
  $('progressBlock').hidden = true;
  syncFlowViewport();
  if (step === 'inspection') renderInspection();
  if (step === 'correction') renderCorrection();
  if (step === 'live') renderLive();
  if (step === 'scoring') renderScoring();
  if (step === 'review') renderReview();
}

function compactFlowHeaderHtml(title) {
  const team = state.team;
  const meta = teamMeta(team);
  const tableNumber = teamCodeFor(team);
  const order = assignedRows().find(row => row.team.id === team?.id)?.order ?? 1;
  if (state.activeChallenge === 2 && title === 'Scoring') return inspectionHeaderHtml(title, { showSkip: false });
  if (state.activeChallenge === 2 && title === 'Summary') {
    return inspectionHeaderHtml(title, { showSkip: false });
  }
  if (state.activeChallenge === 1 && ['Scoring', 'Summary'].includes(title)) {
    const teamStripClass = title === 'Summary' ? 'c1-review-team-strip' : 'c1-scoring-team-strip';
    return `
      <section class="inspection-header">
        <div class="inspection-team-strip ${teamStripClass}">
          <span class="inspection-team-order">${order}</span>
          <div class="team-name"><strong>${escapeHtml(`${tableNumber} - ${team?.name || 'Team Name'}`)}</strong><span>Team Number <b>${escapeHtml(team?.teamNumber || '-')}</b></span></div>
        </div>
      </section>
    `;
  }
  return `
    <section class="inspection-header">
      <div class="inspection-title-row">
        <div>
          <h2>${escapeHtml(title)}</h2>
          ${state.viewOnly && state.raw?.ruleVersion === LEGACY_RULE_VERSION ? '<small class="historical-rule-label">2026 record</small>' : ''}
        </div>
      </div>
      <div class="inspection-team-strip">
        <div><span>Competition Field</span><b>${escapeHtml(meta.competitionField || meta.field || 'A')}</b></div>
        <div><span>Table Number</span><b>${escapeHtml(tableNumber || '-')}</b></div>
        <div><span>Team Number</span><b>${escapeHtml(team?.teamNumber || '-')}</b></div>
        <div class="team-name"><span>Team Name</span><b>${escapeHtml(team?.name || '-')}</b></div>
      </div>
    </section>
  `;
}

let summaryLayoutMediaQuery = null;
let summaryLayoutChangeHandler = null;

function renderFlow(bodyHtml, title = CHALLENGES[state.activeChallenge].title) {
  if (summaryLayoutMediaQuery && summaryLayoutChangeHandler) {
    summaryLayoutMediaQuery.removeEventListener('change', summaryLayoutChangeHandler);
  }
  summaryLayoutMediaQuery = null;
  summaryLayoutChangeHandler = null;
  const phonePortraitSummary = title === 'Summary'
    && window.matchMedia('(max-width: 560px) and (orientation: portrait)').matches;
  $('flowScreen').innerHTML = `
    <div class="compact-flow-layout${phonePortraitSummary ? ' summary-flow-layout' : ''}">
      ${phonePortraitSummary ? '' : compactFlowHeaderHtml(title)}
      <div class="compact-flow-content">${phonePortraitSummary ? compactFlowHeaderHtml(title) : ''}${bodyHtml}${phonePortraitSummary ? '<p id="flowStatus" class="status-line"></p>' : ''}</div>
      ${phonePortraitSummary ? '' : '<p id="flowStatus" class="status-line"></p>'}
    </div>
  `;
  const actions = $('flowScreen').querySelector('.compact-flow-content > .action-row');
  if (actions) {
    actions.classList.add('flow-actions');
    if (phonePortraitSummary) $('flowScreen').querySelector('.compact-flow-layout').append(actions);
    else $('flowStatus').before(actions);
  }
  if (title === 'Summary') {
    summaryLayoutMediaQuery = window.matchMedia('(max-width: 560px) and (orientation: portrait)');
    let phoneMode = phonePortraitSummary;
    summaryLayoutChangeHandler = () => {
      const nextPhoneMode = summaryLayoutMediaQuery.matches;
      if (nextPhoneMode === phoneMode) return;
      const layout = $('flowScreen').querySelector('.compact-flow-layout');
      const content = layout.querySelector('.compact-flow-content');
      const header = layout.querySelector('.inspection-header, .c2-summary-team-info');
      const status = $('flowStatus');
      const nav = layout.querySelector('.flow-actions');
      if (nextPhoneMode) {
        content.prepend(header);
        content.append(status);
        layout.classList.add('summary-flow-layout');
      } else {
        layout.insertBefore(header, content);
        if (nav) nav.after(status);
        else layout.append(status);
        layout.classList.remove('summary-flow-layout');
      }
      phoneMode = nextPhoneMode;
    };
    summaryLayoutMediaQuery.addEventListener('change', summaryLayoutChangeHandler);
  }
}

function inspectionHeaderHtml(title, { showSkip = true } = {}) {
  const team = state.team;
  const teamCode = teamCodeFor(team);
  const order = assignedRows().find(row => row.team.id === team?.id)?.order ?? 1;
  return `
    <section class="inspection-header">
      <div class="inspection-team-row">
        <span class="inspection-team-order">${order}</span>
        <div class="inspection-team-copy">
          <strong>${escapeHtml(`${teamCode} - ${team?.name || 'Team Name'}`)}</strong>
          <span>Team Number <b>${escapeHtml(team?.teamNumber || '-')}</b></span>
        </div>
        ${showSkip && state.activeChallenge === 1 ? `<button id="skipTeamBtn" class="skip-team-button" type="button" aria-label="Skip team" ${state.viewOnly ? 'disabled' : ''}>×</button>` : ''}
      </div>
    </section>
  `;
}

function renderInspectionFlow(bodyHtml, title, actionsHtml) {
  $('flowScreen').innerHTML = `
    <div class="inspection-layout">
      <div class="inspection-content">
        ${inspectionHeaderHtml(title)}
        ${bodyHtml}
        <p id="flowStatus" class="status-line"></p>
      </div>
      ${actionsHtml}
    </div>
  `;
}

function renderInspection() {
  const c = challengeData();
  const challenge = state.activeChallenge;
  const isC1 = challenge === 1;
  const transportedFromC1 = calculate().challenge2.availableProjectilesFromC1;
  const sizeHtml = isC1 ? `
    <div class="inspection-row">
      <div class="inspection-copy">
        <h3>Size Check</h3>
        <p>Maximum 30 x 30 cm</p>
      </div>
      <div class="segmented compact">
        <button type="button" class="${c.inspection.sizeCheck === 'PASS' ? 'active pass' : ''}" data-size-check="PASS">PASS</button>
        <button type="button" class="${c.inspection.sizeCheck === 'FAIL' ? 'active fail' : ''}" data-size-check="FAIL">FAIL</button>
      </div>
    </div>
  ` : '';

  renderInspectionFlow(`
    <section class="inspection-card">
    ${sizeHtml}
      <label class="inspection-row">
        <div class="inspection-copy">
          <h3>Weight</h3>
          <p>grams</p>
        </div>
        <div class="weight-input inspection-weight-input">
          <input id="weightInput" inputmode="decimal" pattern="[0-9]+([.][0-9]{1,2})?" type="number" min="0" step="0.01" value="${escapeHtml(c.inspection.weightGrams ?? '')}" />
          <span>g</span>
        </div>
      </label>
      ${challenge === 2 ? `
        <div class="inspection-row c2-transport-row">
          <div class="inspection-copy">
            <h3>Transported Successfully</h3>
            <p>(Competition 1)</p>
          </div>
          <div class="c2-transport-count-group">
            <strong class="c2-transport-count">${transportedFromC1}</strong>
          </div>
        </div>
      ` : ''}
    </section>
    <section class="inspection-timer ${state.inspectionCorrectionDeadline ? 'active' : ''}">
      <span>Adjustment Time</span>
      <strong id="inspectionCountdown">${formatInspectionCountdown()}</strong>
      <div class="inspection-timer-actions">
        <button id="startInspectionTimerBtn" class="timer-start" type="button" ${state.viewOnly || state.inspectionCorrectionDeadline || state.inspectionCorrectionRemaining <= 0 ? 'disabled' : ''}>${state.inspectionCorrectionRemaining < 30 ? 'Resume' : 'Start'}</button>
        <button id="pauseInspectionTimerBtn" class="secondary" type="button" ${state.viewOnly || !state.inspectionCorrectionDeadline ? 'disabled' : ''}>Pause</button>
        <button id="resetInspectionTimerBtn" class="secondary" type="button" ${state.viewOnly || (!state.inspectionCorrectionDeadline && state.inspectionCorrectionRemaining >= 30) ? 'disabled' : ''}>Reset</button>
      </div>
    </section>
  `, 'Inspection', `
    <section class="action-row inspection-actions">
      <button id="cancelInspectionBtn" class="secondary" type="button">Back</button>
      <button id="confirmInspectionBtn" type="button">Next</button>
    </section>
  `);

  document.querySelectorAll('[data-size-check]').forEach((button) => {
    button.addEventListener('click', () => {
      markChallengeDirty();
      c.inspection.sizeCheck = button.dataset.sizeCheck;
      c.inspection.result = c.inspection.sizeCheck === 'FAIL' ? 'CORRECTION_REQUIRED' : 'PASSED';
      scheduleDraftSave();
      document.querySelectorAll('[data-size-check]').forEach((sizeButton) => {
        const selected = sizeButton.dataset.sizeCheck === c.inspection.sizeCheck;
        sizeButton.classList.toggle('active', selected);
        sizeButton.classList.toggle('pass', selected && sizeButton.dataset.sizeCheck === 'PASS');
        sizeButton.classList.toggle('fail', selected && sizeButton.dataset.sizeCheck === 'FAIL');
      });
    });
  });
  $('weightInput').addEventListener('input', () => {
    markChallengeDirty();
    c.inspection.weightGrams = $('weightInput').value === '' ? null : Number($('weightInput').value);
    scheduleDraftSave();
  });
  $('skipTeamBtn')?.addEventListener('click', skipTeam);
  $('cancelInspectionBtn').addEventListener('click', backToTeams);
  $('confirmInspectionBtn').addEventListener('click', confirmInspection);
  const startTimerButton = $('startInspectionTimerBtn');
  if (startTimerButton) {
    startTimerButton.addEventListener('click', () => {
      state.inspectionCorrectionDeadline = Date.now() + (Math.max(1, state.inspectionCorrectionRemaining) * 1000);
      startInspectionCorrectionTimer();
      renderInspection();
    });
  }
  const pauseTimerButton = $('pauseInspectionTimerBtn');
  if (pauseTimerButton) {
    pauseTimerButton.addEventListener('click', () => {
      pauseInspectionCorrectionTimer();
      renderInspection();
    });
  }
  const resetTimerButton = $('resetInspectionTimerBtn');
  if (resetTimerButton) {
    resetTimerButton.addEventListener('click', () => {
      resetInspectionCorrectionTimer();
      renderInspection();
    });
  }
  if (state.inspectionCorrectionDeadline) startInspectionCorrectionTimer();
}

async function confirmInspection() {
  const c = challengeData();
  if (state.activeChallenge === 1 && !['PASS', 'FAIL'].includes(c.inspection.sizeCheck)) {
    setFlowStatus('Select PASS or FAIL for size check', 'error');
    return;
  }
  if (nonNegativeWeight(c.inspection.weightGrams, null) === null) {
    setFlowStatus('Weight is required (up to 2 decimal places)', 'error');
    return;
  }
  if (state.activeChallenge === 1) {
    c.inspection.result = c.inspection.sizeCheck === 'PASS' ? 'PASSED' : 'CORRECTION_REQUIRED';
  } else {
    c.inspection.sizeCheck = 'NOT_APPLICABLE';
    c.inspection.result = 'PASSED';
  }
  c.inspection.confirmedAt = new Date().toISOString();
  setFlowStatus('Saving inspection...');
  try {
    await saveInspectionRecord();
    await saveDraftNow();
    if (c.inspection.result === 'PASSED') {
      state.inspectionCorrectionDeadline = null;
      state.inspectionCorrectionRemaining = 30;
      stopCorrectionTimer();
      renderStep('scoring');
      return;
    }
    if (c.inspection.result === 'CORRECTION_REQUIRED') {
      renderInspection();
      setFlowStatus('Inspection saved. Re-check when the size passes.', 'error');
      return;
    }
    await releaseCurrentLock();
    await loadJudgeData();
    renderTeamScreen();
    setTeamStatus('Inspection saved: Not Qualified', 'ok');
  } catch (error) {
    setFlowStatus(`Inspection save failed: ${error.message}`, 'error');
  }
}

async function skipTeam() {
  if (state.viewOnly || state.submitting || !state.team || state.activeChallenge !== 1) return;
  if (!window.confirm('Record this team as Absent / Not Qualified?\nCompetition 1 = 0, Competition 2 = 0, Total = 0.\nThis team will not receive a numeric rank.')) return;
  state.submitting = true;
  try {
    assertTerminalContext();
    await ensureTeamLock();
    clearTimeout(state.saveTimer);
    while (draftSaveInFlight) await draftSaveInFlight;
    // Flush only pre-existing non-NQ edits. The NQ transition is exclusively
    // persisted by the authoritative submission transaction.
    const pending = pendingJrSubmission(submissionScope());
    if (!pending) await saveDraftNow();
    const draft = actorDraftFor(state.team);
    const raw = scoredRaw(pending ? state.raw : draft?.payload || state.result?.rawInput
      || { ruleVersion: state.raw.ruleVersion, challenge1: { inspection: {} } });
    raw.challenge1 ||= {};
    raw.challenge1.inspection = { ...raw.challenge1.inspection, result: 'NOT_QUALIFIED' };
    await submitJrScore(raw, 'NOT_QUALIFIED');
  } catch (error) {
    setFlowStatus(`Skip failed: ${error.message}`, 'error');
  } finally { state.submitting = false; }
}

async function submitJrScore(rawInput, terminalOutcome = null) {
  const scope = submissionScope();
  const team = state.team, raw = state.raw, assignmentId = state.assignment.id, sessionId = state.session.id;
  const pending = pendingJrSubmission(scope);
  if (pending && (jrContent(scoredRaw(normalizeRaw(pending.rawInput))) !== jrContent(scoredRaw(normalizeRaw(rawInput)))
    || (pending.terminalOutcome || null) !== terminalOutcome)) {
    throw new Error('Previous submission unresolved. Restore its exact inputs and retry; no new submission key was created.');
  }
  const body = prepareJrSubmission(scope, pending || {
    teamId: state.team.id, rawInput, baseSubmissionId: state.officialBase,
    expectedDraftRevision: state.revision,
    ...(terminalOutcome ? { terminalOutcome, terminalConfirmed: true } : {}),
  });
  await ensureTeamLock();
  if (state.team !== team || state.raw !== raw || state.assignment.id !== assignmentId || state.session.id !== sessionId) {
    throw new Error('Scoring context changed. Original retry identity preserved; return to the correct team.');
  }
  const result = await api('/api/modules/jr-science/submit', { method: 'POST', body });
  verifyJrReceipt(scope, body, result, sessionId);
  confirmJrSubmission(scope, body);
  await releaseCurrentLock();
  state.viewOnly = true;
  await loadJudgeData();
  renderTeamScreen();
  window.scrollTo(0, 0);
  return result;
}

function formatInspectionCountdown() {
  const remaining = state.inspectionCorrectionDeadline
    ? Math.max(0, Math.ceil((state.inspectionCorrectionDeadline - Date.now()) / 1000))
    : state.inspectionCorrectionRemaining;
  return `00:${String(remaining).padStart(2, '0')}`;
}

function startInspectionCorrectionTimer() {
  stopCorrectionTimer();
  const tick = () => {
    state.inspectionCorrectionRemaining = state.inspectionCorrectionDeadline
      ? Math.max(0, Math.ceil((state.inspectionCorrectionDeadline - Date.now()) / 1000))
      : state.inspectionCorrectionRemaining;
    const el = $('inspectionCountdown');
    if (el) el.textContent = formatInspectionCountdown();
    if (state.inspectionCorrectionRemaining <= 0) {
      state.inspectionCorrectionDeadline = null;
      stopCorrectionTimer();
      renderInspection();
    }
  };
  tick();
  state.correctionTimer = setInterval(tick, 250);
}

function pauseInspectionCorrectionTimer() {
  if (state.inspectionCorrectionDeadline) {
    state.inspectionCorrectionRemaining = Math.max(0, Math.ceil((state.inspectionCorrectionDeadline - Date.now()) / 1000));
  }
  state.inspectionCorrectionDeadline = null;
  stopCorrectionTimer();
}

function resetInspectionCorrectionTimer() {
  state.inspectionCorrectionDeadline = null;
  state.inspectionCorrectionRemaining = 30;
  stopCorrectionTimer();
}

async function saveInspectionRecord() {
  if (pendingJrSubmission(submissionScope())) throw new Error('Previous submission unresolved. Retry its original request before saving inspection.');
  const challenge = state.activeChallenge;
  const c = challengeData(challenge);
  await api('/api/inspections', {
    method: 'POST',
    body: {
      teamId: state.team.id,
      payload: {
        moduleId: MODULE_ID,
        challenge: CHALLENGES[challenge].shortLabel,
        inspection: c.inspection
      },
      confirm: true
    }
  });
}

function renderCorrection() {
  renderFlow(`
    <section class="summary-panel form-stack">
      <div class="timer-card">
        <span class="flow-kicker">Correction Time</span>
        <strong id="correctionCountdown">00:30</strong>
        <p class="rule-note">Teams have 30 seconds to make permitted corrections.</p>
      </div>
    </section>
    <section class="action-row">
      <button id="recheckInspectionBtn" type="button">Re-check Inspection</button>
      <button id="correctionBackBtn" class="secondary" type="button">Team List</button>
    </section>
  `, `${CHALLENGES[state.activeChallenge].shortLabel} Correction`);
  $('recheckInspectionBtn').addEventListener('click', () => renderStep('inspection'));
  $('correctionBackBtn').addEventListener('click', backToTeams);
  startCorrectionTimer();
}

function startCorrectionTimer() {
  let remaining = 30;
  const tick = () => {
    const el = $('correctionCountdown');
    if (el) el.textContent = `00:${String(Math.max(0, remaining)).padStart(2, '0')}`;
    if (remaining <= 0) {
      stopCorrectionTimer();
      return;
    }
    remaining -= 1;
  };
  tick();
  state.correctionTimer = setInterval(tick, 1000);
}

function stopCorrectionTimer() {
  clearInterval(state.correctionTimer);
  state.correctionTimer = null;
}

function renderLive() {
  renderStep('scoring');
  openScoringViolations(state.activeChallenge);
}

function violationRowHtml(type, item) {
  if (type.key === 'other') return `<article class="violation-row rule-violation-note"><h3>Other</h3><textarea data-violation-note="other" aria-label="Other note" maxlength="500" rows="2" placeholder="Note">${escapeHtml(item.note || '')}</textarea></article>`;
  return `
    <article class="violation-row rule-violation-row">
      <div class="rule-violation-name">
        <h3>${escapeHtml(type.shortLabel || type.label)}</h3>
        ${type.warningRequired ? `<label class="warning-check"><input type="checkbox" data-violation-warning="${type.key}" ${item.warningCount ? 'checked' : ''}> Warned <small>${type.rule}</small></label>` : `<small>Verified violation ${type.rule}</small>`}
        ${type.key === 'coachCommunication' ? '<small>Repeat communication; appeal</small>' : ''}
      </div>
      <div class="counter-line penalty">
        <button type="button" data-violation-key="${type.key}" data-delta="-1">-</button>
        <strong>${Number(item.penaltyCount || 0)}</strong>
        <button class="plus" type="button" data-violation-key="${type.key}" data-delta="1">+</button>
      </div>
    </article>
  `;
}

function openScoringViolations(challenge) {
  if (document.getElementById('c1ViolationsDialog')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'c1ViolationsDialog';
  dialog.className = 'c1-violations-dialog';
  dialog.setAttribute('aria-labelledby', 'c1ViolationsTitle');
  dialog.innerHTML = `
    <header class="c1-violations-header">
      <h2 id="c1ViolationsTitle">Violations / Warning</h2><small>2027 / -5 P</small>
    </header>
    <div class="compact-flow-content">
      <section class="summary-panel form-stack violations-panel">
        <div class="live-summary live-summary-inline">
          <div class="summary-row"><span>Warnings</span><strong id="c1WarningTotal"></strong></div>
          <div class="summary-row"><span>Deduction</span><strong id="c1DeductionTotal" class="deduction"></strong></div>
        </div>
        <div class="violation-list">
          ${VIOLATION_TYPES.map((type) => violationRowHtml(type, challengeData(challenge).liveViolations[type.key])).join('')}
        </div>
      </section>
      ${challengeData(challenge).previousViolations ? `<details class="previous-violations"><summary>Previous record (2026)</summary>${Object.entries(challengeData(challenge).previousViolations).filter(([, item]) => item.warningCount || item.note).map(([key, item]) => `<p>${escapeHtml(key)}: ${Number(item.warningCount || 0)} warnings ${escapeHtml(item.note || '')}</p>`).join('')}</details>` : ''}
      <footer class="c1-violations-footer">
        <button id="closeC1ViolationsBtn" class="c1-violations-close" type="button" autofocus>${challengeData(challenge).penaltyRuleVersion === RULE_VERSION ? 'Close' : 'Confirm'}</button>
      </footer>
    </div>
  `;
  document.body.append(dialog);
  const updateCounts = () => {
    const violations = challengeData(challenge).liveViolations;
    const totals = calculateViolations(violations);
    $('c1WarningTotal').textContent = totals.warningCount;
    $('c1DeductionTotal').textContent = formatDeduction(totals.penaltyDeduction);
    dialog.querySelectorAll('[data-violation-key]').forEach((button) => {
      const item = violations[button.dataset.violationKey];
      const type = VIOLATION_TYPES.find(type => type.key === button.dataset.violationKey);
      const count = Number(item.penaltyCount || 0);
      button.closest('.counter-line').querySelector('strong').textContent = count;
      button.disabled = state.viewOnly || (button.dataset.delta === '-1' ? count === 0 : type.warningRequired && !item.warningCount);
    });
    dialog.querySelectorAll('[data-violation-warning]').forEach(input => {
      input.disabled = state.viewOnly || violations[input.dataset.violationWarning].penaltyCount > 0;
    });
  };
  dialog.querySelectorAll('[data-violation-key]').forEach((button) => {
    const type = VIOLATION_TYPES.find((item) => item.key === button.dataset.violationKey);
    button.setAttribute('aria-label', `${button.dataset.delta === '1' ? 'Add verified penalty' : 'Remove penalty'}: ${type.label}`);
    button.addEventListener('click', () => {
      const item = challengeData(challenge).liveViolations[button.dataset.violationKey];
      item.penaltyCount = Math.max(0, Number(item.penaltyCount || 0) + Number(button.dataset.delta));
      markChallengeDirty(challenge);
      scheduleDraftSave();
      updateCounts();
    });
  });
  dialog.querySelectorAll('[data-violation-warning]').forEach(input => {
    input.setAttribute('aria-label', `Warning issued: ${VIOLATION_TYPES.find(type => type.key === input.dataset.violationWarning).label}`);
    input.addEventListener('change', () => {
      challengeData(challenge).liveViolations[input.dataset.violationWarning].warningCount = input.checked ? 1 : 0;
      markChallengeDirty(challenge);
      scheduleDraftSave();
      updateCounts();
    });
  });
  const noteInput = dialog.querySelector('[data-violation-note]');
  const footer = dialog.querySelector('.c1-violations-footer');
  let editingNote = false;
  let keyboardWasOpen = false;
  let noteViewportHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
  let noteViewportWidth = window.innerWidth;
  const updateCloseVisibility = () => {
    const height = window.visualViewport?.height ?? window.innerHeight;
    if (noteViewportWidth !== window.innerWidth) {
      noteViewportHeight = Math.max(window.innerHeight, height);
      noteViewportWidth = window.innerWidth;
    }
    const keyboardOpen = noteViewportHeight - height > 80;
    if (keyboardWasOpen && !keyboardOpen) editingNote = false;
    keyboardWasOpen = keyboardOpen;
    footer.hidden = editingNote || keyboardOpen;
  };
  noteInput.addEventListener('focus', () => {
    editingNote = true;
    updateCloseVisibility();
  });
  noteInput.addEventListener('blur', () => {
    editingNote = false;
    updateCloseVisibility();
  });
  window.visualViewport?.addEventListener('resize', updateCloseVisibility);
  window.addEventListener('resize', updateCloseVisibility);
  noteInput.addEventListener('input', (event) => {
    editingNote = true;
    updateCloseVisibility();
    challengeData(challenge).liveViolations.other.note = event.target.value;
    markChallengeDirty(challenge);
    scheduleDraftSave();
  });
  $('closeC1ViolationsBtn').addEventListener('click', () => {
    if (!state.viewOnly && challengeData(challenge).penaltyRuleVersion !== RULE_VERSION) {
      challengeData(challenge).penaltyRuleVersion = RULE_VERSION;
      markChallengeDirty(challenge);
      scheduleDraftSave();
    }
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    window.visualViewport?.removeEventListener('resize', updateCloseVisibility);
    window.removeEventListener('resize', updateCloseVisibility);
    dialog.remove();
    renderScoring();
    $(`c${challenge}ViolationsBtn`).focus({ preventScroll: true });
    scheduleFlowViewportSync();
  }, { once: true });
  updateCounts();
  $(`c${challenge}ViolationsBtn`).setAttribute('aria-expanded', 'true');
  dialog.showModal();
  syncFlowViewport();
}

function renderScoring() {
  if (state.activeChallenge === 1) {
    renderChallenge1Scoring();
    return;
  }
  renderChallenge2Scoring();
}

function renderChallenge1Scoring() {
  const c = challengeData(1);
  const selected = calculate().challenge1.transportedProjectiles;
  const preview = normalizeRaw(state.raw);
  delete preview.challenge1.scoreInput.zones;
  preview.challenge1.scoreInput.transportedProjectiles = selected;
  const calc = calculate(preview);
  renderFlow(`
    <section class="summary-panel form-stack c1-scoring-panel">
      <h3 class="c1-scoring-heading"><span>Transported Successfully</span><small>Selected: ${selected === null ? '-' : `${selected} / ${C1_MAX_PROJECTILES}`}</small></h3>
      <div class="number-grid projectile-grid">
        ${Array.from({ length: C1_MAX_PROJECTILES + 1 }, (_, value) => `<button type="button" aria-pressed="${selected === value}" class="${selected === value ? 'active' : ''}" data-projectile-count="${value}">${value}</button>`).join('')}
      </div>
    </section>
    <button id="c1ViolationsBtn" class="c1-violations-bar" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Violations / Warning: ${calc.challenge1.warningCount} warnings, deduction ${formatDeduction(calc.challenge1.penaltyDeduction)}">
      <span>${c.penaltyRuleVersion === RULE_VERSION ? 'Violations / Warning' : 'Review Penalties'}</span>
      <b class="deduction">${formatDeduction(calc.challenge1.penaltyDeduction)}</b>
      <span class="c1-violations-arrow" aria-hidden="true">&gt;</span>
    </button>
    <section class="score-summary c1-score-summary">
      <div class="summary-row"><span>Score</span><strong>${formatPoints(calc.challenge1.grossScore)}</strong></div>
      <div class="summary-row"><span>Final Score</span><strong>${formatPoints(calc.challenge1.finalScore)}</strong></div>
    </section>
    <section class="action-row">
      <button id="scoreBackBtn" class="secondary" type="button">Back</button>
      <button id="scoreNextBtn" type="button" ${selected === null || c.penaltyRuleVersion !== RULE_VERSION ? 'disabled' : ''}>Next</button>
    </section>
  `, 'Scoring');

  const storeCount = (count) => {
    delete c.scoreInput.zones;
    c.scoreInput.transportedProjectiles = count;
    markChallengeDirty(1);
    scheduleDraftSave();
  };
  document.querySelectorAll('[data-projectile-count]').forEach((button) => {
    button.addEventListener('click', () => {
      storeCount(Number(button.dataset.projectileCount));
      renderChallenge1Scoring();
    });
  });
  $('c1ViolationsBtn').addEventListener('click', () => openScoringViolations(1));
  $('scoreBackBtn').addEventListener('click', () => renderStep('inspection'));
  $('scoreNextBtn').addEventListener('click', () => {
    if (selected === null || c.penaltyRuleVersion !== RULE_VERSION) return;
    c.liveFinished = true;
    storeCount(selected);
    renderStep('review');
  });
}

function renderChallenge2Scoring() {
  const c = challengeData(2);
  const calc = calculate();
  const available = calc.challenge2.availableProjectilesFromC1;
  const positions = calc.challenge2.positions;
  const valid = Boolean(positions) && calc.challenge2.validProjectileTotal && c.penaltyRuleVersion === RULE_VERSION;
  const isolatedPreview = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .some(link => new URL(link.href).pathname.endsWith('/styles/preview.css'));
  const debugHotspots = isolatedPreview && new URLSearchParams(window.location.search).get('c2HotspotDebug') === '1';
  renderFlow(`
    <div class="c2-ammo">
      <span>Transported Successfully <b>${available}</b></span>
    </div>
    <div class="c2-field-stage">
      <div class="c2-field"${debugHotspots ? ' data-c2-debug="true"' : ''}>
        <img src="/gm-judge-practice/science/jr-science/assets/comp2/com2Area.jpg" alt="Competition 2 field with ten scoring positions" draggable="false" />
        ${C2_POSITIONS.map(position => {
          const count = positions?.[position.key] ?? '-';
          const indicator = isolatedPreview
            ? `<span class="c2-count-indicator ${positions?.[position.key] ? 'selected' : ''}" data-position-indicator="${position.key}" aria-hidden="true">${count}</span>`
            : `<span>${count}</span>`;
          const debugLabel = debugHotspots
            ? `<span class="c2-hotspot-debug-label" aria-hidden="true">${position.key}<br>Hit ${position.hitX.toFixed(2)},${position.hitY.toFixed(2)} ${position.hitWidth.toFixed(2)}×${position.hitHeight.toFixed(2)}%<br>Center ${position.indicatorX.toFixed(2)},${position.indicatorY.toFixed(2)}%</span>`
            : '';
          const geometry = `--col:${position.col};--row:${position.row};--hit-x:${position.hitX}%;--hit-y:${position.hitY}%;--hit-width:${position.hitWidth}%;--hit-height:${position.hitHeight}%`;
          return `<button type="button" class="c2-position ${positions?.[position.key] ? 'selected' : ''}" style="${geometry}" data-position="${position.key}" data-zone="${position.zone}" data-points="${position.points}" ${!positions || state.viewOnly ? 'disabled' : ''} aria-label="Position ${position.key}, ${position.points} points, ${positions?.[position.key] ?? 'unassigned'} projectiles" title="${position.key}: ${position.points} P">${indicator}${debugLabel}</button>`;
        }).join('')}
      </div>
      ${!positions ? '<div class="c2-legacy"><span>Saved totals have no positions.</span><button id="resetC2PositionsBtn" type="button">Reset positions</button></div>' : ''}
    </div>
    <button id="c2ViolationsBtn" class="c1-violations-bar" type="button" aria-haspopup="dialog" aria-expanded="false">
      <span>${c.penaltyRuleVersion === RULE_VERSION ? 'Violations / Warning' : 'Review Penalties'}</span>
      <strong class="c1-warning-count">${calc.challenge2.violationCount}</strong>
      <b class="deduction">${formatDeduction(calc.challenge2.penaltyDeduction)}</b>
      <span class="c1-violations-arrow" aria-hidden="true">&gt;</span>
    </button>
    <div class="c2-score-totals">
      <span>Score <strong>${formatPoints(calc.challenge2.grossScore)}</strong></span>
      <span class="pair-bonus">Bonus (${calc.challenge2.pairedZones.length}/5) <strong>${formatPoints(calc.challenge2.pairBonus)}</strong></span>
      <span>Final Score <strong>${formatPoints(calc.challenge2.finalScore)}</strong></span>
    </div>
    <section class="action-row">
      <button id="scoreBackBtn" class="secondary" type="button">Back</button>
      <button id="scoreNextBtn" type="button" ${valid ? '' : 'disabled'}>Next</button>
    </section>
  `, 'Scoring');
  $('flowScreen').querySelector('.compact-flow-content').classList.add('c2-scoring-content');
  if (!calc.challenge2.validProjectileTotal) setFlowStatus('Selected projectiles exceed the allowed limit.', 'error');
  document.querySelectorAll('[data-position]').forEach(button => {
    button.addEventListener('click', () => openC2PositionPicker(button.dataset.position));
  });
  $('resetC2PositionsBtn')?.addEventListener('click', () => openC2PositionPicker(null));
  $('c2ViolationsBtn').addEventListener('click', () => openScoringViolations(2));
  $('scoreBackBtn').addEventListener('click', () => renderStep('inspection'));
  $('scoreNextBtn').addEventListener('click', () => {
    if (!valid) return;
    c.liveFinished = true;
    scheduleDraftSave();
    renderStep('review');
  });
}

function openC2PositionPicker(key) {
  if (state.viewOnly || $('c2PositionDialog')) return;
  const position = C2_POSITIONS.find(item => item.key === key);
  const calc = calculate().challenge2;
  const current = position ? calc.positions?.[key] ?? 0 : 0;
  const remaining = calc.availableProjectilesFromC1 - calc.totalProjectilesUsed + current;
  const dialog = document.createElement('dialog');
  dialog.id = 'c2PositionDialog';
  const isolatedPreview = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .some(link => new URL(link.href).pathname.endsWith('/styles/preview.css'));
  dialog.className = `c2-position-dialog${position && isolatedPreview ? ' c2-position-dialog-selection' : ''}`;
  dialog.setAttribute('aria-labelledby', 'c2PositionTitle');
  dialog.innerHTML = position && isolatedPreview ? `
    <header class="c2-position-dialog-header">
      <div>
        <h2 id="c2PositionTitle">Position ${key} - ${position.points} P</h2>
        <p>Maximum 3 per position. Available: ${Math.max(0, remaining)}</p>
      </div>
      <button class="c2-position-dialog-close" data-close type="button" aria-label="Close position selection">×</button>
    </header>
    <div class="c2-count-options">${[0, 1, 2, 3].map(count => `<button type="button" data-position-count="${count}" aria-pressed="${count === current}" ${count > current && count > remaining ? 'disabled' : ''}>${count}</button>`).join('')}</div>
  ` : position ? `
    <h2 id="c2PositionTitle">Position ${key} - ${position.points} P</h2>
    <p>Maximum 3 per position. Available: ${Math.max(0, remaining)}</p>
    <div class="c2-count-options">${[0, 1, 2, 3].map(count => `<button type="button" data-position-count="${count}" aria-pressed="${count === current}" ${count > current && count > remaining ? 'disabled' : ''}>${count}</button>`).join('')}</div>
    <button class="secondary" data-close type="button">Close</button>
  ` : `
    <h2 id="c2PositionTitle">Reset positions?</h2>
    <p>The saved Competition 2 score will be cleared.</p>
    <div class="action-row"><button class="secondary" data-close type="button">Cancel</button><button data-reset type="button">Reset</button></div>
  `;
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    const clickedInside = event.clientX >= bounds.left && event.clientX <= bounds.right
      && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    if (!clickedInside) dialog.close();
  });
  const storePositions = positions => {
    challengeData(2).scoreInput.positions = positions;
    delete challengeData(2).scoreInput.zones;
    markChallengeDirty(2);
    scheduleDraftSave();
    dialog.close();
  };
  dialog.querySelector('[data-reset]')?.addEventListener('click', () => storePositions(normalizePositions()));
  dialog.querySelectorAll('[data-position-count]').forEach(button => {
    button.addEventListener('click', () => {
      const count = Number(button.dataset.positionCount);
      const latest = calculate().challenge2;
      if (!latest.positions) return;
      if (count > latest.positions[key] && latest.totalProjectilesUsed - latest.positions[key] + count > latest.availableProjectilesFromC1) return;
      storePositions({ ...latest.positions, [key]: count });
    });
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    renderChallenge2Scoring();
    $('flowScreen').querySelector(`[data-position="${key || C2_POSITIONS[0].key}"]`)?.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function renderReview() {
  if (state.activeChallenge === 1) {
    renderChallenge1Review();
    return;
  }
  renderFinalReview();
}

function challenge1SummaryHtml(calc) {
  const c1 = calc.challenge1;
  return `
    <section class="summary-panel">
      <h3>Competition 1</h3>
      <div class="summary-row"><span>Inspection</span><strong>${escapeHtml(c1.inspection.result || '-')}</strong></div>
      <div class="summary-row"><span>Weight</span><strong>${formatWeight(c1.inspection.weightGrams)}</strong></div>
      <div class="summary-row"><span>Transported Successfully</span><strong>${c1.transportedProjectiles ?? 0} / ${C1_MAX_PROJECTILES}</strong></div>
      <div class="summary-row"><span>Gross Score</span><strong>${formatPoints(c1.grossScore)}</strong></div>
      <div class="summary-row"><span>Warnings</span><strong>${c1.warningCount}</strong></div>
      <div class="summary-row"><span>Deduction</span><strong class="deduction">${formatDeduction(c1.penaltyDeduction)}</strong></div>
      <div class="summary-row"><span>Final C1 Score</span><strong>${formatPoints(c1.finalScore)}</strong></div>
    </section>
  `;
}

function challenge2SummaryHtml(calc) {
  const c2 = calc.challenge2;
  return `
    <section class="summary-panel">
      <h3>Competition 2</h3>
      <div class="summary-row"><span>Weight</span><strong>${formatWeight(c2.inspection.weightGrams)}</strong></div>
      <div class="summary-row"><span>A-E Result</span><strong>${C2_ZONES.map((zone) => `${zone.key}:${c2.zones[zone.key]}`).join(' ')}</strong></div>
      ${c2.positions ? `<div class="c2-position-summary">${C2_POSITIONS.map(position => `<span>${position.key}: <b>${c2.positions[position.key]}</b></span>`).join('')}</div>` : ''}
      <div class="summary-row"><span>Gross Score</span><strong>${formatPoints(c2.grossScore)}</strong></div>
      <div class="summary-row"><span>Pair Bonus (${c2.pairedZones.length}/5)</span><strong>${formatPoints(c2.pairBonus)}</strong></div>
      <div class="summary-row"><span>Warnings</span><strong>${c2.warningCount}</strong></div>
      <div class="summary-row"><span>Deduction</span><strong class="deduction">${formatDeduction(c2.penaltyDeduction)}</strong></div>
      <div class="summary-row"><span>Final C2 Score</span><strong>${formatPoints(c2.finalScore)}</strong></div>
    </section>
  `;
}

function signatureHtml(canvasId, clearId, imageValue, title = 'Student Acknowledgement') {
  if (state.viewOnly && hasSignature(imageValue)) {
    return `
      <section class="summary-panel signature-box">
        <div class="signature-head"><h3>${escapeHtml(title)}</h3></div>
        <img src="${escapeHtml(imageValue)}" alt="Student acknowledgement signature" />
      </section>
    `;
  }
  return `
    <section class="summary-panel signature-box">
      <div class="signature-head">
        <h3>${escapeHtml(title)}</h3>
        <button id="${clearId}" type="button">Clear</button>
      </div>
      <canvas id="${canvasId}" aria-label="Student signature area"></canvas>
      <p>Tap / Sign here</p>
    </section>
  `;
}

function renderChallenge1Review() {
  const c = challengeData(1);
  const calc = calculate();
  const canConfirm = !state.viewOnly && c.penaltyRuleVersion === RULE_VERSION && hasSignature(c.signature) && calc.challenge1.transportedProjectiles !== null && c.inspection.result === 'PASSED';
  renderFlow(`
    <section class="c1-review-summary">
      <dl class="c1-review-facts">
        <div><dt>Inspection</dt><dd>${escapeHtml(c.inspection.result || '-')}</dd></div>
        <div><dt>Weight</dt><dd>${formatWeight(c.inspection.weightGrams)}</dd></div>
        <div><dt>Transported Successfully</dt><dd>${calc.challenge1.transportedProjectiles ?? 0} / ${C1_MAX_PROJECTILES}</dd></div>
        <div><dt>Deduction</dt><dd class="deduction">${formatDeduction(calc.challenge1.penaltyDeduction)}</dd></div>
      </dl>
      <div class="c1-review-total"><span>Final Score</span><strong>${formatPoints(calc.challenge1.finalScore)}</strong></div>
    </section>
    <section class="c1-signature-preview">
      <h3>Student Signature</h3>
      <button id="c1SignaturePreview" type="button" aria-label="Open student signature" aria-haspopup="dialog">
        ${hasSignature(c.signature) ? `<img src="${escapeHtml(c.signature)}" alt="Student signature" />` : '<span class="signature-click-placeholder">Click</span>'}
      </button>
    </section>
    <section class="action-row">
      <button id="reviewBackBtn" class="secondary" type="button">${state.viewOnly ? 'Home' : 'Back'}</button>
      ${state.viewOnly ? '' : `<button id="confirmC1Btn" type="button" ${canConfirm ? '' : 'disabled'}>Confirm</button>`}
    </section>
  `, 'Summary');

  $('flowScreen').querySelector('.compact-flow-content').classList.add('c1-review-content');
  $('reviewBackBtn').addEventListener('click', () => state.viewOnly ? backToTeams() : renderStep('scoring'));
  $('c1SignaturePreview').addEventListener('click', () => openStudentSignature(1));
  if (!state.viewOnly) {
    $('confirmC1Btn').addEventListener('click', confirmChallenge1);
  }
}

function openStudentSignature(challenge) {
  if (document.getElementById('c1SignatureDialog')) return;
  const readOnly = state.viewOnly;
  const currentSignature = () => challengeData(challenge).signature || (challenge === 2 ? state.raw.finalSignature : '') || '';
  let ink = currentSignature();
  let pointerId = null;
  let last = null;
  let imageRevision = 0;
  let loadingImage = false;
  let canvasReady = false;
  const dialog = document.createElement('dialog');
  dialog.id = 'c1SignatureDialog';
  dialog.className = 'c1-signature-dialog';
  dialog.setAttribute('aria-labelledby', 'c1SignatureTitle');
  dialog.innerHTML = `
    <header class="c1-signature-dialog-header"><h2 id="c1SignatureTitle">Student Signature</h2><button id="c1SignatureCloseBtn" class="secondary" type="button" aria-label="Close signature">×</button></header>
    <div class="c1-signature-surface"><canvas id="c1SignatureCanvas" aria-label="Student signature area"></canvas></div>
    <footer class="c1-signature-dialog-footer">
      <button id="clearC1SignatureBtn" class="secondary" type="button" ${readOnly ? 'hidden' : ''}>Clear</button>
      <button id="c1SignatureOkBtn" type="button" autofocus>Save</button>
    </footer>
  `;
  document.body.append(dialog);
  const canvas = $('c1SignatureCanvas');
  const ctx = canvas.getContext('2d');
  const finish = () => {
    if (pointerId === null) return;
    const finishedPointer = pointerId;
    pointerId = null;
    last = null;
    ink = serializeSignatureCanvas(canvas);
    if (canvas.hasPointerCapture(finishedPointer)) canvas.releasePointerCapture(finishedPointer);
  };
  const resize = () => {
    finish();
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvasReady && canvas.width === width && canvas.height === height) return;
    canvasReady = true;
    canvas.width = width;
    canvas.height = height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = '#0876e6';
    const revision = ++imageRevision;
    loadingImage = hasSignature(ink);
    if (!loadingImage) return;
    const image = new Image();
    image.onload = () => {
      if (revision !== imageRevision || !dialog.open) return;
      // Keep existing ink proportional when the device rotates.
      const scale = Math.min(rect.width / image.width, rect.height / image.height);
      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;
      ctx.drawImage(image, (rect.width - drawWidth) / 2, (rect.height - drawHeight) / 2, drawWidth, drawHeight);
      loadingImage = false;
    };
    image.onerror = () => { if (revision === imageRevision) loadingImage = false; };
    image.src = ink;
  };
  const point = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (readOnly || loadingImage || pointerId !== null || event.button !== 0) return;
    event.preventDefault();
    pointerId = event.pointerId;
    canvas.setPointerCapture(pointerId);
    last = point(event);
    ctx.beginPath();
    ctx.arc(last.x, last.y, 1.5, 0, Math.PI * 2);
    ctx.fill();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    const next = point(event);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    last = next;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => {
    canvas.addEventListener(type, (event) => { if (event.pointerId === pointerId) finish(); });
  });
  $('clearC1SignatureBtn').addEventListener('click', () => {
    finish();
    ++imageRevision;
    loadingImage = false;
    ink = '';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  });
  const closeWithoutSaving = () => dialog.close();
  $('c1SignatureCloseBtn').addEventListener('click', closeWithoutSaving);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeWithoutSaving(); });
  $('c1SignatureOkBtn').addEventListener('click', () => {
    finish();
    if (!readOnly && ink !== currentSignature()) {
      challengeData(challenge).signature = ink;
      if (challenge === 2) state.raw.finalSignature = ink;
      markChallengeDirty(challenge);
      scheduleDraftSave();
    }
    dialog.close();
    renderReview();
    $(`c${challenge}SignaturePreview`).focus({ preventScroll: true });
  });
  const observer = new ResizeObserver(resize);
  dialog.addEventListener('close', () => {
    observer.disconnect();
    ++imageRevision;
    dialog.remove();
  }, { once: true });
  dialog.showModal();
  resize();
  observer.observe(canvas);
}

async function confirmChallenge1() {
  const button = $('confirmC1Btn');
  if (state.viewOnly || state.submitting || !button || button.disabled) return;
  const c = challengeData(1);
  const calc = calculate();
  if (calc.challenge1.transportedProjectiles === null) {
    setFlowStatus('Select transported projectiles', 'error');
    return;
  }
  if (!hasSignature(c.signature)) {
    setFlowStatus('Student signature is required', 'error');
    return;
  }
  if (calc.challenge1.transportedProjectiles === 0) {
    if (c.inspection.result !== 'PASSED' || nonNegativeWeight(c.inspection.weightGrams, null) === null) {
      setFlowStatus('Passed C1 inspection and actual weight are required.', 'error'); return;
    }
    if (!window.confirm('Confirm Competition 1 with zero transported ammunition? Competition 1 = 0, Competition 2 = 0, Total = 0. No Competition 2 participation is required.')) return;
    state.submitting = true;
    try {
      assertTerminalContext();
      clearTimeout(state.saveTimer);
      while (draftSaveInFlight) await draftSaveInFlight;
      const pending = pendingJrSubmission(submissionScope());
      if (!pending) {
        c.confirmed = true; c.confirmedAt = new Date().toISOString();
      }
      const input = scoredRaw(state.raw);
      if (pending?.terminalOutcome === 'ZERO_TRANSPORTED') {
        // Explicit retry confirms the same saved request, including its original
        // confirmation time. Changed measurements/counts/signatures still fail.
        input.challenge1.confirmed = pending.rawInput.challenge1.confirmed;
        input.challenge1.confirmedAt = pending.rawInput.challenge1.confirmedAt;
      }
      await submitJrScore(input, 'ZERO_TRANSPORTED');
    } catch (error) { setFlowStatus(`Confirm failed: ${error.message}`, 'error'); }
    finally { state.submitting = false; }
    return;
  }
  const previousConfirmation = { confirmed: c.confirmed, confirmedAt: c.confirmedAt, calculatedOutput: c.calculatedOutput };
  clearTimeout(state.saveTimer);
  const controls = [...$('flowScreen').querySelectorAll('button')];
  const disabledStates = controls.map((control) => control.disabled);
  controls.forEach((control) => { control.disabled = true; });
  setFlowStatus('Confirming Competition 1...');
  try {
    await ensureTeamLock();
    c.confirmed = true;
    c.confirmedAt = new Date().toISOString();
    c.calculatedOutput = calc.challenge1;
    await saveDraftNow();
  } catch (error) {
    Object.assign(c, previousConfirmation);
    controls.forEach((control, index) => { control.disabled = disabledStates[index]; });
    setFlowStatus(`Confirm failed: ${error.message}`, 'error');
    return;
  }
  await releaseCurrentLock();
  await loadJudgeData().catch(() => {});
  renderTeamScreen();
  window.scrollTo(0, 0);
}

function renderFinalReview() {
  const c2 = challengeData(2);
  const calc = calculate();
  const signature = c2.signature || state.raw.finalSignature;
  const canConfirm = !state.viewOnly
    && (state.testRun || state.raw.challenge1.confirmed)
    && c2.penaltyRuleVersion === RULE_VERSION
    && calc.challenge2.validProjectileTotal
    && Boolean(calc.challenge2.positions)
    && hasSignature(signature);
  renderFlow(`
      <section class="c2-review-score" aria-label="Score Summary">
        <h2>Score Summary</h2>
        <dl class="c2-review-facts">
          <div><dt>Weight</dt><dd>${formatWeight(c2.inspection.weightGrams)}</dd></div>
          <div><dt>Transported Successfully</dt><dd>${calc.challenge2.availableProjectilesFromC1}</dd></div>
          <div><dt>Score</dt><dd>${formatPoints(calc.challenge2.grossScore)}</dd></div>
          <div><dt>Warnings</dt><dd>${calc.challenge2.warningCount}</dd></div>
          <div><dt>Deduction</dt><dd class="deduction">${formatDeduction(calc.challenge2.penaltyDeduction)}</dd></div>
          <div><dt>Pair Bonus (${calc.challenge2.pairedZones.length}/5)</dt><dd>${formatPoints(calc.challenge2.pairBonus)}</dd></div>
        </dl>
        <div class="c2-review-total"><span>Final Score</span><strong>${formatPoints(calc.challenge2.finalScore)}</strong></div>
      </section>
      <section class="c2-review-signature">
      <h3>Student Signature</h3>
      <button id="c2SignaturePreview" type="button" aria-label="Open student signature" aria-haspopup="dialog">
        ${hasSignature(signature) ? `<img src="${escapeHtml(signature)}" alt="Student signature" />` : '<span class="signature-click-placeholder">Click to sign</span>'}
      </button>
      </section>
      <section class="action-row">
        <button id="reviewBackBtn" class="secondary" type="button">${state.viewOnly ? 'Home' : 'Back'}</button>
        ${state.viewOnly ? '' : `<button id="confirmFinalBtn" type="button" ${canConfirm ? '' : 'disabled'}>${state.testRun ? 'Finish Test' : 'Confirm'}</button>`}
      </section>
  `, 'Summary');

  $('flowScreen').querySelector('.compact-flow-content').classList.add('c2-review-content');
  $('c2SignaturePreview').addEventListener('click', () => openStudentSignature(2));
  if (!state.viewOnly && !calc.challenge2.positions) setFlowStatus('Set scoring positions before submitting.', 'error');

  $('reviewBackBtn').addEventListener('click', () => state.viewOnly ? backToTeams() : renderStep('scoring'));
  if (!state.viewOnly) {
    $('confirmFinalBtn').addEventListener('click', confirmFinalScore);
  }
}

function submissionScope() {
  return {
    moduleId: MODULE_ID,
    eventId: state.team.eventId,
    competitionId: state.team.competitionId,
    userId: state.user.id,
    teamId: state.team.id,
    ruleVersion: state.competition.ruleVersion || RULE_VERSION
  };
}

async function confirmFinalScore() {
  const button = $('confirmFinalBtn');
  if (state.viewOnly || state.submitting || !button || button.disabled) return;
  const c2 = challengeData(2);
  const signature = c2.signature || state.raw.finalSignature;
  if (!hasSignature(signature)) {
    setFlowStatus('Student signature is required', 'error');
    return;
  }
  c2.confirmed = true;
  c2.confirmedAt ||= new Date().toISOString();
  state.raw.finalSignature = signature;
  if (state.testRun) {
    const score = calculate().challenge2.finalScore;
    clearTimeout(state.saveTimer);
    renderTeamScreen();
    setTeamStatus(`Test completed: ${score} P / Results not saved`, 'ok');
    return;
  }
  const controls = [...$('flowScreen').querySelectorAll('button')];
  const disabledStates = controls.map(control => control.disabled);
  state.submitting = true;
  controls.forEach(control => { control.disabled = true; });
  setFlowStatus('Submitting final score...');
  let scoreAccepted = false;
  try {
    if (!pendingJrSubmission(submissionScope())) await saveDraftNow();
    await ensureTeamLock();
    await submitJrScore(scoredRaw(state.raw));
    scoreAccepted = true;
  } catch (error) {
    if (scoreAccepted) {
      state.viewOnly = true;
      setFlowStatus('Score saved. Reconnect or reload to refresh the team list.', 'ok');
    } else {
      controls.forEach((control, index) => { control.disabled = disabledStates[index]; });
      setFlowStatus(`Submit failed: ${error.message}`, 'error');
    }
  } finally {
    state.submitting = false;
  }
}

function setupSignature(canvasId, clearId, getValue, setValue) {
  const canvas = $(canvasId);
  const clearButton = $(clearId);
  const ctx = canvas.getContext('2d');
  let drawing = false;
  let hasInk = hasSignature(getValue());
  let last = null;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0876e6';
    const existing = getValue();
    if (hasSignature(existing)) {
      const image = new Image();
      image.onload = () => ctx.drawImage(image, 0, 0, rect.width, rect.height);
      image.src = existing;
    }
  };

  const point = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const enableConfirm = () => {
    const button = $('confirmC1Btn') || $('confirmFinalBtn');
    if (button) button.disabled = !hasSignature(getValue());
  };

  requestAnimationFrame(resize);

  canvas.addEventListener('pointerdown', (event) => {
    if (state.viewOnly) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawing = true;
    last = point(event);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!drawing || state.viewOnly) return;
    event.preventDefault();
    const next = point(event);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    last = next;
    hasInk = true;
  });

  const finish = () => {
    if (!drawing) return;
    drawing = false;
    last = null;
    if (hasInk) {
      markChallengeDirty();
      setValue(serializeSignatureCanvas(canvas));
      enableConfirm();
      scheduleDraftSave();
    }
  };

  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  clearButton.addEventListener('click', () => {
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    hasInk = false;
    markChallengeDirty();
    setValue('');
    enableConfirm();
    scheduleDraftSave();
  });
}

function scheduleDraftSave() {
  if (!state.team || state.viewOnly || state.loggingOut) return;
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => {
    saveDraftNow().catch((error) => setFlowStatus(`Draft save failed: ${error.message}`, 'error'));
  }, 350);
}

async function saveDraftNow(options = {}) {
  if (!state.team || state.viewOnly || state.testRun) return null;
  // Autosave and an explicit step transition can be triggered by the same
  // input event. Serialize them so each request observes the revision written
  // by the preceding request. A rejection is propagated to every waiter; it
  // is never retried automatically.
  while (draftSaveInFlight) await draftSaveInFlight;
  const operation = saveDraftNowInternal(options);
  draftSaveInFlight = operation;
  try {
    return await operation;
  } finally {
    if (draftSaveInFlight === operation) draftSaveInFlight = null;
  }
}

async function saveDraftNowInternal(options = {}) {
  if (!state.team || state.viewOnly || state.testRun) return null;
  clearTimeout(state.saveTimer);
  if (state.savedRawContent === jrContent(state.raw)) return actorDraftFor(state.team);
  if (state.draftConflict) throw new Error('Saved draft conflict. Current inputs are preserved on this page; ask Admin to review before leaving.');
  const savedContent = jrContent(state.raw);
  const sentRaw = clone(state.raw);
  if (pendingJrSubmission(submissionScope())) throw new Error('Previous submission unresolved. Draft and recovery data preserved.');
  state.revision += 1;
  const draft = await api('/api/drafts', {
    ...options,
    method: 'POST',
    body: {
      eventId: state.team.eventId,
      competitionId: state.team.competitionId,
      categoryId: state.team.categoryId,
      teamId: state.team.id,
      moduleId: MODULE_ID,
      ruleVersion: state.competition.ruleVersion || RULE_VERSION,
      payload: sentRaw,
      revision: state.revision
    }
  }).catch((error) => {
    if (error.message === 'DRAFT_REVISION_CONFLICT' && error.data?.latestRevision) {
      state.revision = error.data.latestRevision;
      state.draftConflict = true;
      // Preserve unsent inputs; revision reconciliation must not import conflicting content.
    }
    throw error;
  });
  state.revision = draft.revision;
  state.savedRawContent = savedContent;
  const row = state.resultsByTeam.get(state.team.id);
  if (row?.jrScience) { row.jrScience.actorDraft = draft; row.jrScience.actorDraftRevision = draft.revision; }
  state.draftsByTeam.set(state.team.id, draft);
  return draft;
}

function startLockHeartbeat() {
  stopLockHeartbeat();
  state.lockTimer = setInterval(async () => {
    if (!state.team || state.viewOnly || state.loggingOut) {
      stopLockHeartbeat();
      return;
    }
    await api('/api/locks/heartbeat', { method: 'POST', body: { teamId: state.team.id } }).catch(async (error) => {
      if (error.message === 'LOCK_NOT_OWNED' && !state.loggingOut) {
        await api('/api/locks/acquire', { method: 'POST', body: { teamId: state.team.id } }).catch(() => {});
      }
    });
  }, 10000);
}

function stopLockHeartbeat() {
  clearInterval(state.lockTimer);
  state.lockTimer = null;
}

async function ensureTeamLock() {
  if (!state.team || state.testRun) return;
  try {
    await api('/api/locks/heartbeat', { method: 'POST', body: { teamId: state.team.id } });
  } catch (error) {
    if (error.message === 'LOCK_NOT_OWNED') {
      await api('/api/locks/acquire', { method: 'POST', body: { teamId: state.team.id } });
      return;
    }
    throw error;
  }
}

async function releaseCurrentLock() {
  stopLockHeartbeat();
  if (!state.team || state.viewOnly || state.testRun) return;
  await api('/api/locks/release', { method: 'POST', body: { teamId: state.team.id } }).catch(() => {});
}

async function backToTeams() {
  if (state.submitting) { setFlowStatus('Submission in progress. Wait for its result before leaving.', 'error'); return; }
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (state.team && !state.viewOnly) {
    try { await saveDraftNow(); }
    catch (error) { setFlowStatus(`Cannot leave with unsaved inputs: ${error.message}`, 'error'); return; }
    await releaseCurrentLock();
  }
  await loadJudgeData().catch(() => {});
  renderTeamScreen();
}

async function handleHeaderHome() {
  if (state.step === 'teams') {
    renderSelectionScreen();
    return;
  }
  await backToTeams();
}

let draftSaveInFlight = null;
let rosterRefreshTimer;
let rosterRefreshNeeded = false;
function scheduleRosterRefresh(full) {
  rosterRefreshNeeded ||= full;
  clearTimeout(rosterRefreshTimer);
  rosterRefreshTimer = setTimeout(async () => {
    if (state.loggingOut || !['teams', 'selection'].includes(state.step)) return;
    if (rosterRequest) { scheduleRosterRefresh(rosterRefreshNeeded); return; }
    const refreshRoster = rosterRefreshNeeded;
    rosterRefreshNeeded = false;
    try {
      if (refreshRoster) await loadJudgeData();
      else {
        const progress = await api(`/api/modules/jr-science/progress?assignmentId=${encodeURIComponent(state.assignment.id)}`);
        state.c1RoundConfirmed = progress.c1RoundConfirmed === true;
        state.c1CompetitionProgress = progress;
      }
      if (state.step === 'teams') renderTeamScreen();
      else if (state.step === 'selection') renderSelectionScreen();
    } catch {}
  }, 400);
}

function connectRealtime() {}

function renderDesignPreview(screen = 'login') {
  const assignment = screen === 'assignment';
  document.body.innerHTML = `<main class="judge-v2-preview-shell" data-preview-screen="${assignment ? 'assignment' : 'login'}">
    <section class="judge-v2-preview-card">
      <img class="judge-v2-preview-logo" src="/gm-judge-practice/science/jr-science/assets/logo_jr_Science.png" alt="Jr.Science" />
      ${assignment ? `<p class="judge-v2-preview-kicker">Jr.Science</p>
        <h1>Judge Assignment</h1>
        <div class="judge-v2-preview-identity"><strong>ชื่อกรรมการ</strong><span>Judge ID: JUDGE-01</span></div>
        <dl class="judge-v2-preview-details"><div><dt>Competition</dt><dd>Jr.Science</dd></div><div><dt>Competition Area</dt><dd>A</dd></div><div><dt>Assigned Teams</dt><dd>8 Teams</dd></div></dl>
        <div class="judge-v2-preview-actions"><button class="preview-secondary" data-preview="login">Back</button><button data-preview="selection">Next</button></div>` : `<h1>JUDGE ID</h1>
        <label>ID<input value="JUDGE-01" readonly /></label>
        <label>Password<input value="••••••••" readonly /></label>
        <button data-preview="assignment">SIGN IN</button>`}
    </section>
  </main>`;
  document.querySelectorAll('[data-preview]').forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.preview;
    if (next === 'selection') location.href = '/gm-judge-practice/science/jr-science/judge-v2/index.html?demo=1';
    else renderDesignPreview(next);
  }));
}

async function logout() {
  if (state.loggingOut) return;
  state.loggingOut = true;
  const screens = ['selectionScreen', 'teamScreen', 'flowScreen'].map($);
  const previousInert = screens.map(screen => screen.inert);
  screens.forEach(screen => { screen.inert = true; });
  $('logoutBtn').disabled = true;
  $('errorLogoutBtn').disabled = true;
  $('logoutBtn').textContent = 'Wait...';
  $('sessionStatus').hidden = true;
  clearTimeout(state.saveTimer);
  state.realtimeReconnect = false;
  clearTimeout(state.realtimeTimer);
  if (state.realtimeSocket) {
    state.realtimeSocket.onclose = null;
    state.realtimeSocket.onmessage = null;
    state.realtimeSocket.close();
    state.realtimeSocket = null;
  }
  stopLockHeartbeat();
  let savingDraft = Boolean(state.team && !state.viewOnly);
  try {
    if (savingDraft) {
      // Flush the debounce before revoking the session; never silently discard input.
      await saveDraftNow({ timeoutMs: 4000 }).catch(error => {
        if (error.message !== 'UNAUTHENTICATED') throw error;
      });
    }
    savingDraft = false;
    // The server releases every lock belonging to this session atomically.
    await api('/api/auth/logout', { method: 'POST', timeoutMs: 4000 });
    stopCorrectionTimer();
    window.parent.signOut();
  } catch (error) {
    state.loggingOut = false;
    screens.forEach((screen, index) => { screen.inert = previousInert[index]; });
    $('logoutBtn').disabled = false;
    $('errorLogoutBtn').disabled = false;
    $('logoutBtn').textContent = 'Logout';
    const message = savingDraft
      ? `Draft not saved. Still on this page. ${error.message}`
      : `Logout not confirmed. Please try again. ${error.message}`;
    $('sessionStatus').textContent = message;
    $('sessionStatus').hidden = false;
    if (!$('errorScreen').hidden) $('errorText').textContent = message;
    state.realtimeReconnect = true;
    if (state.team && !state.viewOnly) startLockHeartbeat();
    if (state.user) connectRealtime();
  }
}

$('teamSearch').addEventListener('input', () => {
  if (state.step === 'teams') {
    const rows = assignedRows();
    renderTeamListRows(rows, getVisibleTeamRows(rows));
    return;
  }
  renderTeamScreen();
});
$('teamSearch').addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  $('teamSearchBox').hidden = true;
  $('teamSearchBtn').setAttribute('aria-expanded', 'false');
  $('teamSearch').blur();
});
$('teamSearchBtn').addEventListener('click', () => {
  const box = $('teamSearchBox');
  const open = box.hidden;
  box.hidden = !open;
  $('teamSearchBtn').setAttribute('aria-expanded', String(open));
  if (open) $('teamSearch').focus({ preventScroll: true });
  else { $('teamSearch').value = ''; renderTeamScreen(); }
});
document.addEventListener('pointerdown', event => {
  const box = $('teamSearchBox');
  if (!box.hidden && !event.target.closest('#teamSearchBox, #teamSearchBtn')) {
    if (state.step === 'teams' && state.activeChallenge === 1) {
      $('teamSearch').blur();
      return;
    }
    box.hidden = true;
    $('teamSearchBtn').setAttribute('aria-expanded', 'false');
    $('teamSearch').blur();
  }
  const weightInput = $('weightInput');
  if (weightInput && document.activeElement === weightInput && event.target !== weightInput && !event.target.closest('#weightInput')) {
    weightInput.blur();
  }
});
$('teamHomeBtn').addEventListener('click', renderSelectionScreen);
$('confirmRoundBtn').addEventListener('click', confirmCompetitionRound);
$('chooseCompetition1Btn').addEventListener('click', () => selectCompetition(1));
$('chooseCompetition2Btn').addEventListener('click', () => selectCompetition(2));
$('backToTeamsBtn').addEventListener('click', handleHeaderHome);
$('logoutBtn').addEventListener('click', logout);
$('errorLogoutBtn').addEventListener('click', logout);

// Mobile keyboards resize the visual viewport without resizing the layout viewport.
let inspectionInputHeight = 0;
let inspectionInputWidth = 0;
function syncFlowViewport() {
  if (!document.body.classList.contains('inspection-locked')) return;
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  const inspection = state.step === 'inspection';
  const editingWeight = inspection && document.activeElement?.id === 'weightInput';
  const closingKeyboard = inspection && $('flowScreen').classList.contains('inspection-keyboard');
  if (editingWeight || closingKeyboard) {
    if (!inspectionInputHeight || inspectionInputWidth !== window.innerWidth) {
      inspectionInputHeight = Math.max(window.innerHeight, height);
      inspectionInputWidth = window.innerWidth;
    }
  } else {
    inspectionInputHeight = 0;
  }
  const weightKeyboardOpen = (editingWeight || closingKeyboard) && (inspectionInputHeight - height > 80 || (editingWeight && height < 400));
  $('flowScreen').classList.toggle('inspection-keyboard', weightKeyboardOpen);
  $('flowScreen').classList.toggle('inspection-keyboard-tight', weightKeyboardOpen && height < 360);
  document.documentElement.style.setProperty('--flow-height', `${height}px`);
  document.documentElement.style.setProperty('--flow-offset', `${viewport?.offsetTop ?? 0}px`);
  if (!document.activeElement?.matches('input, textarea, [contenteditable="true"]')) {
    window.scrollTo(0, 0);
  } else {
    const content = document.activeElement.closest('.compact-flow-content');
    if (content) {
      const inputBounds = document.activeElement.getBoundingClientRect();
      const contentBounds = content.getBoundingClientRect();
      if (inputBounds.bottom > contentBounds.bottom) {
        content.scrollTop += inputBounds.bottom - contentBounds.bottom + 8;
      }
    }
  }
}

let viewportFrame;
function scheduleFlowViewportSync(event) {
  if (event?.type === 'focusin' && event.target.id === 'weightInput') {
    inspectionInputHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
    inspectionInputWidth = window.innerWidth;
  }
  cancelAnimationFrame(viewportFrame);
  viewportFrame = requestAnimationFrame(syncFlowViewport);
}

window.visualViewport?.addEventListener('resize', scheduleFlowViewportSync);
window.visualViewport?.addEventListener('scroll', scheduleFlowViewportSync);
window.addEventListener('resize', scheduleFlowViewportSync);
document.addEventListener('focusin', scheduleFlowViewportSync);
document.addEventListener('focusout', scheduleFlowViewportSync);

window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
const designPreview = new URLSearchParams(location.search).get('preview');
if (designPreview === 'login' || designPreview === 'assignment') renderDesignPreview(designPreview);
else restore();
