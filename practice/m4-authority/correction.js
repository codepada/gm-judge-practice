import {calculateScore} from './scoring.js?practice=1.0.2';
export function officialCorrectionChanged(baselineRaw, currentRaw, baselineChecks, currentChecks) {
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  const snapshot = (raw, checks) => canonical({ calculated: calculateScore({ ...raw,
    completionTimeSeconds: raw?.completionTimeSeconds ?? 0, totalRobotWeight: raw?.totalRobotWeight ?? 0 }).calculated,
    checks: Array.from({length:9}, (_,index) => checks?.[index] === 'PASS' ? 'PASS' : 'FAIL') });
  return JSON.stringify(snapshot(baselineRaw, baselineChecks)) !== JSON.stringify(snapshot(currentRaw, currentChecks));
}
