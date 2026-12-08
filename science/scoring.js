export const JR_SCIENCE_MODULE_ID = 'jr-science';
export const JR_SCIENCE_LEGACY_RULE_VERSION = 'JR_SCIENCE_2026_DRAFT_V1';
export const JR_SCIENCE_RULE_VERSION = 'JR_SCIENCE_2027_V1';
export const JR_SCIENCE_C1_MAX_PROJECTILES = 20;
export const JR_SCIENCE_C1_TIER_POINTS = [20, 30, 40, 50];
export const JR_SCIENCE_C1_GRID_MAX_COUNT = 3;
export const JR_SCIENCE_C1_GRID_POINTS = { A: 10, B: 20, C: 30, D: 40, E: 50 };
export const JR_SCIENCE_C2_ZONE_POINTS = {
    A: 10,
    B: 20,
    C: 30,
    D: 40,
    E: 50
};
const LEGACY_WARNING_PENALTY_POINTS = 6;
export const JR_SCIENCE_WARNING_FREE_COUNT = 1;
export const JR_SCIENCE_WARNING_PENALTY_POINTS = 5;
export const JR_SCIENCE_C2_POSITION_ZONES = {
    E1: 'E', A1: 'A', C1: 'C', B1: 'B', D1: 'D', C2: 'C', A2: 'A', D2: 'D', E2: 'E', B2: 'B'
};
export const JR_SCIENCE_C2_POSITION_MAX_COUNT = 3;
export const JR_SCIENCE_C2_PAIR_BONUS = 50;
export const JR_SCIENCE_VIOLATION_POINTS = {
    accessRestriction: 5,
    interference: 5,
    coachCommunication: 5,
    communicationRule: 5,
    property: 5,
    other: 0
};
const VIOLATION_KEYS = Object.keys(JR_SCIENCE_VIOLATION_POINTS);
const LEGACY_VIOLATION_KEYS = ['accessRestriction', 'interference', 'communicationRule', 'other'];
const WARNED_VIOLATION_KEYS = ['interference', 'coachCommunication', 'communicationRule'];
const ZONE_KEYS = Object.keys(JR_SCIENCE_C2_ZONE_POINTS);
function objectValue(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function stringValue(value) {
    return String(value ?? '').trim();
}
function toOptionalInteger(value, field, max) {
    if (value === undefined || value === null || value === '')
        return null;
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0)
        throw new Error(`INVALID_${field}`);
    if (max !== undefined && number > max)
        throw new Error(`INVALID_${field}`);
    return number;
}
function toOptionalWeight(value, field) {
    if (value === undefined || value === null || value === '')
        return null;
    const text = String(value).trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(text))
        throw new Error(`INVALID_${field}`);
    const number = Number(text);
    if (!Number.isFinite(number) || number < 0)
        throw new Error(`INVALID_${field}`);
    return number;
}
function toCount(value, field) {
    return toOptionalInteger(value, field) ?? 0;
}
function normalizeSizeCheck(value) {
    const text = stringValue(value).toUpperCase().replace(/\s+/g, '_');
    if (text === 'PASS' || text === 'PASSED')
        return 'PASS';
    if (text === 'FAIL' || text === 'FAILED')
        return 'FAIL';
    if (text === 'NOT_APPLICABLE' || text === 'N/A' || text === 'NO_SIZE_LIMIT')
        return 'NOT_APPLICABLE';
    return '';
}
function normalizeInspectionResult(value, fallback = '') {
    const text = stringValue(value).toUpperCase().replace(/\s+/g, '_');
    if (text === 'PASS' || text === 'PASSED')
        return 'PASSED';
    if (text === 'CORRECTION' || text === 'CORRECTION_REQUIRED')
        return 'CORRECTION_REQUIRED';
    if (text === 'NQ' || text === 'NOT_QUALIFIED')
        return 'NOT_QUALIFIED';
    return fallback;
}
function normalizeInspection(value, challenge) {
    const input = objectValue(value);
    const sizeCheck = normalizeSizeCheck(input.sizeCheck ?? (challenge === 'C2' ? 'NOT_APPLICABLE' : ''));
    const resultFallback = sizeCheck === 'FAIL'
        ? 'CORRECTION_REQUIRED'
        : sizeCheck === 'PASS' || sizeCheck === 'NOT_APPLICABLE'
            ? 'PASSED'
            : '';
    return {
        sizeCheck,
        weightGrams: toOptionalWeight(input.weightGrams, `JR_SCIENCE_${challenge}_WEIGHT_GRAMS`),
        result: normalizeInspectionResult(input.result, resultFallback)
    };
}
function normalizeViolation(value, key, ruleVersion) {
    const input = objectValue(value);
    const warningCount = toCount(input.warningCount ?? input.warnings, `JR_SCIENCE_${key.toUpperCase()}_WARNING_COUNT`);
    const penaltyCount = ruleVersion === JR_SCIENCE_LEGACY_RULE_VERSION ? 0 : toCount(input.penaltyCount ?? input.penalties, `JR_SCIENCE_${key.toUpperCase()}_PENALTY_COUNT`);
    if (ruleVersion === JR_SCIENCE_RULE_VERSION) {
        if (key === 'other' && penaltyCount > 0)
            throw new Error('JR_SCIENCE_OTHER_PENALTY_NOT_DEFINED');
        if (WARNED_VIOLATION_KEYS.includes(key) && penaltyCount > 0 && warningCount === 0)
            throw new Error(`JR_SCIENCE_${key.toUpperCase()}_WARNING_REQUIRED`);
    }
    return {
        warningCount,
        penaltyCount,
        penaltyDeduction: -(penaltyCount * JR_SCIENCE_VIOLATION_POINTS[key]),
        note: stringValue(input.note).slice(0, 500)
    };
}
export function calculateJrScienceViolations(value, ruleVersion = JR_SCIENCE_RULE_VERSION) {
    assertRuleVersion(ruleVersion);
    const input = objectValue(value);
    const byType = {};
    const legacy = ruleVersion === JR_SCIENCE_LEGACY_RULE_VERSION;
    let warningCount = 0;
    if (ruleVersion === JR_SCIENCE_RULE_VERSION && Object.keys(input).some(key => !VIOLATION_KEYS.includes(key)))
        throw new Error('INVALID_JR_SCIENCE_VIOLATION_TYPE');
    for (const key of VIOLATION_KEYS) {
        const item = normalizeViolation(legacy && !LEGACY_VIOLATION_KEYS.includes(key) ? {} : input[key], key, ruleVersion);
        byType[key] = item;
        if (legacy ? LEGACY_VIOLATION_KEYS.includes(key) : WARNED_VIOLATION_KEYS.includes(key))
            warningCount += item.warningCount;
    }
    const explicitPenaltyCount = VIOLATION_KEYS.reduce((sum, key) => sum + byType[key].penaltyCount, 0);
    const warningPenaltyCount = Math.max(0, warningCount - JR_SCIENCE_WARNING_FREE_COUNT);
    const penaltyCount = legacy ? warningPenaltyCount : warningPenaltyCount + explicitPenaltyCount;
    const explicitPenaltyDeduction = VIOLATION_KEYS.reduce((sum, key) => sum + byType[key].penaltyDeduction, 0);
    const penaltyDeduction = legacy
        ? -(warningPenaltyCount * LEGACY_WARNING_PENALTY_POINTS)
        : -(warningPenaltyCount * JR_SCIENCE_WARNING_PENALTY_POINTS) + explicitPenaltyDeduction;
    return {
        warningCount,
        penaltyCount,
        violationCount: legacy ? warningCount : warningCount + explicitPenaltyCount,
        penaltyDeduction,
        byType
    };
}
function c1GrossScore(transportedProjectiles) {
    return JR_SCIENCE_C1_TIER_POINTS.reduce((total, points, tier) => {
        const count = Math.min(5, Math.max(0, transportedProjectiles - (tier * 5)));
        return total + (count * points);
    }, 0);
}
function hasSignature(value) {
    return stringValue(value).startsWith('data:image/png;base64,');
}
function assertRuleVersion(ruleVersion) {
    if (ruleVersion !== JR_SCIENCE_RULE_VERSION && ruleVersion !== JR_SCIENCE_LEGACY_RULE_VERSION)
        throw new Error('UNSUPPORTED_JR_SCIENCE_RULE_VERSION');
}
export function calculateJrScienceScore(input = {}, ruleVersion = JR_SCIENCE_RULE_VERSION) {
    assertRuleVersion(ruleVersion);
    const raw = objectValue(input);
    const c1Input = objectValue(raw.challenge1);
    const c2Input = objectValue(raw.challenge2);
    const c1ScoreInput = objectValue(c1Input.scoreInput);
    const c2ScoreInput = objectValue(c2Input.scoreInput);
    // Grid-based historical records remain readable; current C1 entries store a count.
    let transportedProjectiles = c1ScoreInput.zones == null ? toOptionalInteger(c1ScoreInput.transportedProjectiles, 'JR_SCIENCE_C1_TRANSPORTED_PROJECTILES', JR_SCIENCE_C1_MAX_PROJECTILES) : null;
    const c1Violations = calculateJrScienceViolations(c1Input.liveViolations, ruleVersion);
    let c1Gross = c1GrossScore(transportedProjectiles ?? 0);
    let c1Zones = null;
    if (c1ScoreInput.zones != null) {
        const inputZones = objectValue(c1ScoreInput.zones);
        c1Zones = {};
        transportedProjectiles = 0;
        c1Gross = 0;
        for (const key of Object.keys(JR_SCIENCE_C1_GRID_POINTS)) {
            const count = toOptionalInteger(inputZones[key], `JR_SCIENCE_C1_GRID_${key}_COUNT`, JR_SCIENCE_C1_GRID_MAX_COUNT) ?? 0;
            c1Zones[key] = count;
            transportedProjectiles += count;
            c1Gross += count * JR_SCIENCE_C1_GRID_POINTS[key];
        }
    }
    const zonesInput = objectValue(c2ScoreInput.zones);
    const zones = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    let positions = null;
    if (c2ScoreInput.positions != null) {
        if (typeof c2ScoreInput.positions !== 'object' || Array.isArray(c2ScoreInput.positions))
            throw new Error('INVALID_JR_SCIENCE_C2_POSITIONS');
        const positionsInput = objectValue(c2ScoreInput.positions);
        if (Object.keys(positionsInput).some(key => !Object.hasOwn(JR_SCIENCE_C2_POSITION_ZONES, key)))
            throw new Error('INVALID_JR_SCIENCE_C2_POSITION');
        positions = {};
        for (const key of Object.keys(JR_SCIENCE_C2_POSITION_ZONES)) {
            const count = toOptionalInteger(positionsInput[key], `JR_SCIENCE_C2_POSITION_${key}_COUNT`, JR_SCIENCE_C2_POSITION_MAX_COUNT) ?? 0;
            positions[key] = count;
            zones[JR_SCIENCE_C2_POSITION_ZONES[key]] += count;
        }
    }
    let totalProjectilesUsed = 0;
    let c2Gross = 0;
    for (const zone of ZONE_KEYS) {
        const count = positions ? zones[zone] : toCount(zonesInput[zone], `JR_SCIENCE_C2_ZONE_${zone}_COUNT`);
        zones[zone] = count;
        totalProjectilesUsed += count;
        c2Gross += count * JR_SCIENCE_C2_ZONE_POINTS[zone];
    }
    const availableProjectilesFromC1 = transportedProjectiles ?? 0;
    if (totalProjectilesUsed > availableProjectilesFromC1) {
        throw new Error('INVALID_JR_SCIENCE_C2_PROJECTILE_TOTAL');
    }
    const c2Violations = calculateJrScienceViolations(c2Input.liveViolations, ruleVersion);
    const pairedZones = positions ? ZONE_KEYS.filter(zone => positions[`${zone}1`] > 0 && positions[`${zone}2`] > 0) : [];
    const pairBonus = pairedZones.length * JR_SCIENCE_C2_PAIR_BONUS;
    const c1Inspection = normalizeInspection(c1Input.inspection, 'C1');
    const c2Inspection = normalizeInspection(c2Input.inspection, 'C2');
    const scoreFloor = ruleVersion === JR_SCIENCE_LEGACY_RULE_VERSION ? 0 : -Infinity;
    const c1Final = Math.max(scoreFloor, c1Gross + c1Violations.penaltyDeduction);
    const c2Final = Math.max(scoreFloor, c2Gross + pairBonus + c2Violations.penaltyDeduction);
    const totalWeightGrams = c1Inspection.weightGrams !== null && c2Inspection.weightGrams !== null
        ? c1Inspection.weightGrams + c2Inspection.weightGrams
        : null;
    const calculated = {
        challenge1: {
            inspection: c1Inspection,
            zones: c1Zones,
            transportedProjectiles,
            grossScore: c1Gross,
            violationCount: c1Violations.violationCount,
            warningCount: c1Violations.warningCount,
            penaltyCount: c1Violations.penaltyCount,
            penaltyDeduction: c1Violations.penaltyDeduction,
            finalScore: c1Final,
            signed: hasSignature(c1Input.signature),
            confirmed: c1Input.confirmed === true
        },
        challenge2: {
            inspection: c2Inspection,
            availableProjectilesFromC1,
            zones,
            positions,
            totalProjectilesUsed,
            grossScore: c2Gross,
            pairedZones,
            pairBonus,
            violationCount: c2Violations.violationCount,
            warningCount: c2Violations.warningCount,
            penaltyCount: c2Violations.penaltyCount,
            penaltyDeduction: c2Violations.penaltyDeduction,
            finalScore: c2Final,
            signed: hasSignature(c2Input.signature) || hasSignature(raw.finalSignature),
            confirmed: c2Input.confirmed === true
        },
        violations: {
            challenge1: c1Violations,
            challenge2: c2Violations
        },
        totalScore: c1Final + c2Final,
        totalWeightGrams
    };
    return {
        moduleId: JR_SCIENCE_MODULE_ID,
        ruleVersion,
        rawInput: raw,
        calculated,
        totalScore: calculated.totalScore,
        validation: { ok: true, warnings: [] }
    };
}
export function validateJrScienceFinalInput(input, ruleVersion = JR_SCIENCE_RULE_VERSION) {
    const result = calculateJrScienceScore(input, ruleVersion);
    const c1 = result.calculated.challenge1;
    const c2 = result.calculated.challenge2;
    if (ruleVersion === JR_SCIENCE_RULE_VERSION) {
        if (input.ruleVersion !== ruleVersion)
            throw new Error('JR_SCIENCE_RULE_VERSION_REVIEW_REQUIRED');
        if (input.challenge1?.penaltyRuleVersion !== ruleVersion)
            throw new Error('JR_SCIENCE_C1_PENALTY_REVIEW_REQUIRED');
        if (input.challenge2?.penaltyRuleVersion !== ruleVersion)
            throw new Error('JR_SCIENCE_C2_PENALTY_REVIEW_REQUIRED');
        if (input.challenge1?.scoreInput?.zones != null)
            throw new Error('JR_SCIENCE_C1_TRANSPORTED_COUNT_REQUIRED');
    }
    if (!c1.confirmed)
        throw new Error('JR_SCIENCE_C1_NOT_CONFIRMED');
    if (c1.inspection.result !== 'PASSED')
        throw new Error('JR_SCIENCE_C1_INSPECTION_NOT_PASSED');
    if (c1.inspection.weightGrams === null)
        throw new Error('JR_SCIENCE_C1_WEIGHT_REQUIRED');
    if (c1.transportedProjectiles === null)
        throw new Error('JR_SCIENCE_C1_SCORE_REQUIRED');
    if (!c1.signed)
        throw new Error('JR_SCIENCE_C1_SIGNATURE_REQUIRED');
    if (c2.inspection.result !== 'PASSED')
        throw new Error('JR_SCIENCE_C2_INSPECTION_NOT_PASSED');
    if (c2.inspection.weightGrams === null)
        throw new Error('JR_SCIENCE_C2_WEIGHT_REQUIRED');
    if (!c2.signed)
        throw new Error('JR_SCIENCE_FINAL_SIGNATURE_REQUIRED');
    if (!c2.confirmed)
        throw new Error('JR_SCIENCE_C2_NOT_CONFIRMED');
    if (!c2.positions)
        throw new Error('JR_SCIENCE_C2_POSITIONS_REQUIRED');
    return result;
}
