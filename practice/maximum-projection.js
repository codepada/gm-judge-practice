import {maximumScoreAuthority as authority} from './maximum-metadata.js?practice=1.0.2';
import {proposedMaximumScore} from './maximum-score.js?practice=1.0.2';

// Display read projection only. The accepted calculator and submission payload stay unchanged.
export function practiceCompetitionProjection(competition) {
  if(competition.moduleId!=='r4m-advanced'||competition.ruleVersion!==authority.ruleVersion)throw new Error('PRACTICE_MAXIMUM_RULE_MISMATCH');
  const ids=Object.keys(authority.missionMaximums);
  const configured=Array.isArray(competition.settings?.enabledMissions)?competition.settings.enabledMissions:[];
  const valid=configured.filter(id=>typeof id==='string'&&Object.hasOwn(authority.missionMaximums,id));
  const enabledMissionIds=valid.length?ids.filter(id=>valid.includes(id)):ids;
  return {...competition,scoreMaximum:{version:authority.version,competitionId:competition.id,ruleVersion:authority.ruleVersion,
    fullRuleMaximum:authority.fullRuleMaximum,enabledMissionMaximum:proposedMaximumScore(authority,enabledMissionIds),
    enabledMissionCount:enabledMissionIds.length,enabledMissionIds,missionMaximums:{...authority.missionMaximums}}};
}
