// Presentation metadata only. No scoring authority, storage or submission side effects.
const ruleVersion = 'R4M_ADVANCED_2027_V1';
const sameIds = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const canonicalIds = ids => [...new Set(ids)].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));

export function proposedMaximumScore(metadata, selectedIds) {
  if (!metadata?.missionMaximums || !Array.isArray(selectedIds)
    || selectedIds.some(id => typeof id !== 'string' || !Object.hasOwn(metadata.missionMaximums, id))) throw new Error('R4M_MAXIMUM_METADATA_UNAVAILABLE');
  return [...new Set(selectedIds)].reduce((sum, id) => sum + metadata.missionMaximums[id], 0);
}

export function validatedMaximumScore(competition) {
  const value = competition?.scoreMaximum;
  if (competition?.moduleId !== 'r4m-advanced' || competition.ruleVersion !== ruleVersion
    || value?.version !== 1 || value.competitionId !== competition.id || value.ruleVersion !== ruleVersion) return null;
  const table = value.missionMaximums;
  if (!table || typeof table !== 'object' || Array.isArray(table)) return null;
  const ids = Object.keys(table);
  if (ids.length !== 11 || ids.some(id => !/^M(?:[1-9]|10|11)$/.test(id)
    || !Number.isSafeInteger(table[id]) || table[id] < 0)) return null;
  const configured = Array.isArray(competition.settings?.enabledMissions) ? competition.settings.enabledMissions : [];
  const valid = configured.filter(id => typeof id === 'string' && Object.hasOwn(table, id));
  const normalized = canonicalIds(valid.length ? valid : ids);
  if (!Array.isArray(value.enabledMissionIds) || !sameIds(value.enabledMissionIds, normalized)
    || value.enabledMissionCount !== normalized.length
    || value.fullRuleMaximum !== proposedMaximumScore(value, ids)
    || value.enabledMissionMaximum !== proposedMaximumScore(value, normalized)) return null;
  return value;
}

/** Presentation provenance only; never included in a canonical scoring payload. */
export function activeMaximumScoreContext(competition, teamId, actorScope = null) {
  const metadata = validatedMaximumScore(competition);
  return metadata && typeof teamId === 'string' && teamId
    ? { version: 1, competitionId: competition.id, teamId, ruleVersion: metadata.ruleVersion,
      actorScope: actorScope ? { ...actorScope } : null,
      enabledMissionIds: [...metadata.enabledMissionIds], maximum: metadata.enabledMissionMaximum } : null;
}

/** Restore only provenance created for this actor/session/reset and a reconciled local draft. */
export function resumedMaximumScoreContext(competition, teamId, record, selection, actorScope) {
  if (!['local', 'synced'].includes(selection) || record?.serverConflict || record?.correctionBaseSubmissionId
    || record?.officialSubmissionStatus === 'submitted' || record?.competitionId !== competition?.id
    || record?.teamId !== teamId || record?.judgeUserId !== actorScope?.userId) return null;
  const context = record.summaryMaximumContext;
  const expected = activeMaximumScoreContext(competition, teamId, actorScope);
  const keys = ['userId', 'sessionId', 'resetGeneration'];
  if (!expected || context?.version !== 1 || keys.some(key => typeof actorScope?.[key] !== 'string'
    || !actorScope[key] || context?.actorScope?.[key] !== actorScope[key])
    || context.competitionId !== expected.competitionId || context.teamId !== expected.teamId
    || context.ruleVersion !== expected.ruleVersion || context.maximum !== expected.maximum
    || !sameIds(context.enabledMissionIds, expected.enabledMissionIds)) return null;
  return expected;
}

export function summaryMaximumScoreText(score, { competition, teamId, context, historical = false } = {}) {
  const metadata = validatedMaximumScore(competition);
  const applicable = !historical && metadata && context?.competitionId === competition.id
    && context.teamId === teamId && context.ruleVersion === metadata.ruleVersion
    && sameIds(context.enabledMissionIds, metadata.enabledMissionIds)
    && context.maximum === metadata.enabledMissionMaximum;
  // No reliable original configuration is bound to legacy Officials/resumed drafts.
  return applicable ? `${score} / ${context.maximum} pts` : `${score} pts`;
}
