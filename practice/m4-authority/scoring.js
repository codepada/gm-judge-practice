export const MODULE_ID = 'r4m-advanced';
export const RULE_VERSION = 'R4M_ADVANCED_2027_V1';
export const MISSION_MAX = { M1: 90, M2: 1500, M3: 300, M4: 300, M5: 180, M6: 230, M7: 300, M8: 250, M9: 70, M10: 270, M11: 210 };
export const MAX_TOTAL_SCORE = 3700;

const M4_ITEM_BASE_POINTS = [0, 20, 40, 40, 60, 80, 100, 60, 80, 100, 120, 140, 160, 180, 200, 200];

function integer(value, min, max, name) {
  const numberValue = Number(value ?? 0);
  if (!Number.isInteger(numberValue) || numberValue < min || numberValue > max) throw new Error(`INVALID_${name}`);
  return numberValue;
}

function booleanValue(value) {
  return value === true;
}

function m2Item(count, startItem) {
  return count > 0 ? startItem + count - 1 : null;
}

function calculateGeneralPenalties(input = {}) {
  const platformExtensionCount = integer(input.platformExtensionCount, 0, 999, 'PLATFORM_EXTENSION_COUNT');
  const unauthorizedRobotHandlingViolations = integer(input.unauthorizedRobotHandlingViolations, 0, 999, 'UNAUTHORIZED_ROBOT_HANDLING_VIOLATIONS');
  const fieldDamageCount = integer(input.fieldDamageCount, 0, 999, 'FIELD_DAMAGE_COUNT');
  const accessRestriction = input.accessRestriction === true;
  const interference = input.interference === true;
  const propertyViolation = input.propertyViolation === true;
  const platformExtensionPenalty = platformExtensionCount * 50;
  const unauthorizedRobotHandlingPenalty = Math.max(0, unauthorizedRobotHandlingViolations - 1) * 5;
  const fieldDamagePenalty = fieldDamageCount * 5;
  const accessRestrictionPenalty = accessRestriction ? 5 : 0;
  const interferencePenalty = interference ? 5 : 0;
  const propertyViolationPenalty = propertyViolation ? 5 : 0;
  const totalGeneralPenalty = platformExtensionPenalty
    + unauthorizedRobotHandlingPenalty
    + fieldDamagePenalty
    + accessRestrictionPenalty
    + interferencePenalty
    + propertyViolationPenalty;
  return {
    platformExtensionCount,
    platformExtensionPenalty,
    unauthorizedRobotHandlingViolations,
    unauthorizedRobotHandlingPenalty,
    fieldDamageCount,
    fieldDamagePenalty,
    accessRestriction,
    accessRestrictionPenalty,
    interference,
    interferencePenalty,
    propertyViolation,
    propertyViolationPenalty,
    totalGeneralPenalty
  };
}

export function calculateM1(input = {}) {
  const hasIndependentPlatformDState = ['dOther', 'dParkingTower', 'dNonAuto', 'dAuto'].some(key => Object.hasOwn(input, key));
  const legacyMode = input.dMode === 'auto' || input.dAuto === true
    ? 'auto'
    : input.dMode === 'non-auto' || input.dNonAuto === true
      ? 'non-auto'
      : 'none';
  const dOther = hasIndependentPlatformDState
    ? input.dOther === true || input.dNonAuto === true
    : legacyMode === 'non-auto';
  const dParkingTower = hasIndependentPlatformDState
    ? input.dParkingTower === true || input.dAuto === true
    : legacyMode === 'auto';
  const aScore = booleanValue(input.aAchieved) ? 10 : 0;
  const bScore = booleanValue(input.bAchieved) ? 10 : 0;
  const cScore = booleanValue(input.cAchieved) ? 10 : 0;
  const dOtherScore = dOther ? 20 : 0;
  const dParkingTowerScore = dParkingTower ? 40 : 0;
  const dScore = dOtherScore + dParkingTowerScore;
  const dMode = dOther && dParkingTower ? 'both' : dParkingTower ? 'auto' : dOther ? 'non-auto' : 'none';
  const finalScore = aScore + bScore + cScore + dOtherScore + dParkingTowerScore;
  return { mission: 'M1', aAchieved: booleanValue(input.aAchieved), bAchieved: booleanValue(input.bAchieved), cAchieved: booleanValue(input.cAchieved), dOther, dParkingTower, dOtherScore, dParkingTowerScore, dScore, dMode, aScore, bScore, cScore, finalScore, confirmed: true };
}

export function calculateM2(input = {}) {
  const dAreaCount = integer(input.dAreaCount, 0, 9, 'M2_D_AREA_COUNT');
  const parkNonCaCount = integer(input.parkNonCaCount, 0, 9, 'M2_PARK_NON_CA_COUNT');
  const red2FCount = integer(input.red2FCount, 0, 3, 'M2_RED_2F_COUNT');
  const green3FCount = integer(input.green3FCount, 0, 3, 'M2_GREEN_3F_COUNT');
  const blue4FCount = integer(input.blue4FCount, 0, 3, 'M2_BLUE_4F_COUNT');
  const totalCars = dAreaCount + parkNonCaCount + red2FCount + green3FCount + blue4FCount;
  if (totalCars > 9) throw new Error('INVALID_M2_TOTAL_CARS_EXCEEDED');
  const dAreaScore = dAreaCount * 30;
  const parkNonCaScore = parkNonCaCount * 30;
  const red2FScore = red2FCount * 100 + (red2FCount === 3 ? 50 : 0);
  const green3FScore = green3FCount * 150 + (green3FCount === 3 ? 50 : 0);
  const blue4FScore = blue4FCount * 200 + (blue4FCount === 3 ? 50 : 0);
  const finalScore = Math.min(dAreaScore + parkNonCaScore + red2FScore + green3FScore + blue4FScore, MISSION_MAX.M2);
  return { mission: 'M2', dAreaCount, dAreaItem: m2Item(dAreaCount, 1), dAreaScore, parkNonCaCount, parkNonCaItem: m2Item(parkNonCaCount, 10), parkNonCaScore, red2FCount, red2FItem: m2Item(red2FCount, 19), red2FScore, green3FCount, green3FItem: m2Item(green3FCount, 22), green3FScore, blue4FCount, blue4FItem: m2Item(blue4FCount, 25), blue4FScore, totalCars, unscoredCars: 9 - totalCars, finalScore, confirmed: true };
}

export function calculateM3(input = {}) {
  const readCount = (key, name) => {
    if (Object.hasOwn(input, key) && input[key] == null) throw new Error(`INVALID_${name}`);
    return integer(input[key], 0, 4, name);
  };
  const ambulances = readCount('ambulances', 'M3_AMBULANCES');
  const firstFloorPatients = readCount('firstFloorPatients', 'M3_FIRST_FLOOR_PATIENTS');
  const secondFloorPatients = readCount('secondFloorPatients', 'M3_SECOND_FLOOR_PATIENTS');
  if (firstFloorPatients + secondFloorPatients > 4) throw new Error('INVALID_M3_TOTAL_PATIENTS');
  const qualifiedItems = [
    ...Array.from({ length: 4 }, (_, index) => {
      const count = index + 1;
      const baseScore = count * 10;
      return { item: count, group: 'ambulances', baseScore, bonusScore: 0, score: baseScore, qualified: ambulances >= count };
    }),
    ...Array.from({ length: 4 }, (_, index) => {
      const count = index + 1;
      const baseScore = count * 20;
      return { item: count + 4, group: 'firstFloorPatients', baseScore, bonusScore: 0, score: baseScore, qualified: ambulances >= count && firstFloorPatients >= count };
    }),
    ...Array.from({ length: 4 }, (_, index) => {
      const count = index + 1;
      const baseScore = count * 60;
      const bonusScore = count === 4 ? 60 : 0;
      return { item: count + 8, group: 'secondFloorPatients', baseScore, bonusScore, score: baseScore + bonusScore, qualified: ambulances >= count && secondFloorPatients >= count };
    })
  ].filter((item) => item.qualified).map(({ qualified: _qualified, ...item }) => item);
  // Each ambulance can support one patient. Allocate ambulances to the
  // highest-value eligible patients first, then score any remaining
  // ambulances as ambulance-only configurations. Group each floor into one
  // publisher configuration instead of splitting it into smaller items.
  const scoredSecondFloorPatients = Math.min(ambulances, secondFloorPatients);
  const ambulancesAfterSecondFloor = ambulances - scoredSecondFloorPatients;
  const scoredFirstFloorPatients = Math.min(ambulancesAfterSecondFloor, firstFloorPatients);
  const remainingAmbulances = ambulancesAfterSecondFloor - scoredFirstFloorPatients;
  const selectedItems = [
    ...(remainingAmbulances > 0 ? [remainingAmbulances] : []),
    ...(scoredFirstFloorPatients > 0 ? [scoredFirstFloorPatients + 4] : []),
    ...(scoredSecondFloorPatients > 0 ? [scoredSecondFloorPatients + 8] : [])
  ].sort((left, right) => left - right)
    .map(item => qualifiedItems.find(qualifiedItem => qualifiedItem.item === item))
    .filter(Boolean);
  const selectedItem = selectedItems.length === 1 ? selectedItems[0] : null;
  const highestQualifiedScore = Math.max(0, ...qualifiedItems.map(item => item.score));
  const highestQualifiedItems = highestQualifiedScore > 0
    ? qualifiedItems.filter(item => item.score === highestQualifiedScore)
    : [];
  const groupScores = Object.fromEntries(['ambulances', 'firstFloorPatients', 'secondFloorPatients'].map((group) => {
    const groupItems = qualifiedItems.filter((item) => item.group === group);
    const score = Math.max(0, ...groupItems.map((item) => item.score));
    const topItems = groupItems.filter((item) => item.score === score);
    return [group, { score, items: topItems.map((item) => item.item), baseScore: Math.max(0, ...topItems.map((item) => item.baseScore)), bonusScore: Math.max(0, ...topItems.map((item) => item.bonusScore)) }];
  }));
  const bonusScore = selectedItems.reduce((total, item) => total + item.bonusScore, 0);
  const finalScore = selectedItems.reduce((total, item) => total + item.score, 0);
  return { mission: 'M3', ambulances, firstFloorPatients, secondFloorPatients, qualifiedItems, selectedItem, selectedItems, highestQualifiedItems, groupScores, bonusScore, finalScore, confirmed: true };
}

const M4_PASSENGER_FIELDS = [
  'vehicle1BlackPassengers', 'vehicle1WhitePassengers',
  'vehicle2BlackPassengers', 'vehicle2WhitePassengers'
];
const M4_DERIVED_FIELDS = [
  'mission', 'vehicle1Passengers', 'vehicle2Passengers', 'blackPassengers', 'whitePassengers',
  'totalPassengers', 'scoredPassengerCount', 'vehicle1PassengerLoad', 'vehicle2PassengerLoad',
  'selectedItem', 'colorSeparatedCorrectly', 'hasPassengerOverload', 'overloadCount',
  'excessPassengerCount', 'baseScore', 'bonusScore', 'penalty', 'excessPassengerPenalty', 'netScore', 'finalScore'
];

export function transitionM4VehicleCount(input = {}, nextVehicleCount) {
  const vehicleCount = integer(nextVehicleCount, 0, 2, 'M4_VEHICLE_COUNT');
  const previousVehicleCount = Number.isInteger(Number(input.vehicleCount)) ? Number(input.vehicleCount) : 0;
  const next = { ...input, vehicleCount };
  if (input.m4ScoringModelRevision === 2) {
    for (const field of [...M4_DERIVED_FIELDS, 'vehiclePoints', 'passengerPoints']) delete next[field];
    return next;
  }
  if (M4_PASSENGER_FIELDS.every(field => Object.hasOwn(input, field))) {
    for (const field of M4_DERIVED_FIELDS) delete next[field];
  }
  const clearAll = vehicleCount === 0 || previousVehicleCount === 0;
  for (const field of M4_PASSENGER_FIELDS) {
    const vehicleNumber = field.startsWith('vehicle1') ? 1 : 2;
    const mustClear = clearAll || vehicleNumber > vehicleCount || (vehicleNumber === 2 && previousVehicleCount < 2);
    // Missing legacy color fields stay unresolved until the judge explicitly selects them.
    if (mustClear && Object.hasOwn(input, field)) next[field] = 0;
  }
  return next;
}

export function calculateM4Legacy(input = {}) {
  const vehicleCount = integer(input.vehicleCount, 0, 2, 'M4_VEHICLE_COUNT');
  const passengerKeys = [
    ['vehicle1BlackPassengers', 'M4_VEHICLE_1_BLACK_PASSENGERS'],
    ['vehicle1WhitePassengers', 'M4_VEHICLE_1_WHITE_PASSENGERS'],
    ['vehicle2BlackPassengers', 'M4_VEHICLE_2_BLACK_PASSENGERS'],
    ['vehicle2WhitePassengers', 'M4_VEHICLE_2_WHITE_PASSENGERS']
  ];
  const hasAllColorCounts = passengerKeys.every(([key]) => Object.hasOwn(input, key));
  if (Object.keys(input).length > 0 && !hasAllColorCounts) throw new Error('INVALID_M4_COLOR_COUNTS_REQUIRED');
  const counts = Object.fromEntries(passengerKeys.map(([key, name]) => {
    if (Object.hasOwn(input, key) && input[key] == null) throw new Error(`INVALID_${name}`);
    return [key, integer(input[key], 0, 4, name)];
  }));
  const vehicle1BlackPassengers = counts.vehicle1BlackPassengers;
  const vehicle1WhitePassengers = counts.vehicle1WhitePassengers;
  const vehicle2BlackPassengers = counts.vehicle2BlackPassengers;
  const vehicle2WhitePassengers = counts.vehicle2WhitePassengers;
  const blackPassengers = vehicle1BlackPassengers + vehicle2BlackPassengers;
  const whitePassengers = vehicle1WhitePassengers + vehicle2WhitePassengers;
  if (blackPassengers > 4) throw new Error('INVALID_M4_BLACK_PASSENGER_TOTAL');
  if (whitePassengers > 4) throw new Error('INVALID_M4_WHITE_PASSENGER_TOTAL');
  const totalPassengers = blackPassengers + whitePassengers;
  if (totalPassengers > 8) throw new Error('INVALID_M4_TOTAL_PASSENGERS');
  const vehicle1PassengerLoad = vehicle1BlackPassengers + vehicle1WhitePassengers;
  const vehicle2PassengerLoad = vehicle2BlackPassengers + vehicle2WhitePassengers;
  if (vehicleCount === 0 && totalPassengers > 0) throw new Error('INVALID_M4_PASSENGERS_WITHOUT_VEHICLE');
  if (vehicleCount === 1 && (vehicle2BlackPassengers > 0 || vehicle2WhitePassengers > 0)) throw new Error('INVALID_M4_PASSENGERS_WITHOUT_VEHICLE');
  if (vehicleCount === 1 && vehicle1PassengerLoad > 4) throw new Error('INVALID_M4_ONE_VEHICLE_PASSENGER_COUNT');
  const vehicle1Passengers = vehicleCount >= 1 ? vehicle1PassengerLoad : 0;
  const vehicle2Passengers = vehicleCount >= 2 ? vehicle2PassengerLoad : 0;
  const scoredPassengerCount = vehicle1Passengers + vehicle2Passengers;
  const itemPassengers = scoredPassengerCount;
  let selectedItemNumber = null;
  if (vehicleCount === 1) selectedItemNumber = itemPassengers === 0 ? 1 : 2 + itemPassengers;
  if (vehicleCount === 2) selectedItemNumber = itemPassengers === 0 ? 2 : 6 + itemPassengers;
  const colorSeparatedCorrectly = vehicleCount === 2 && totalPassengers === 8 && (
    (vehicle1BlackPassengers === 4 && vehicle1WhitePassengers === 0 && vehicle2BlackPassengers === 0 && vehicle2WhitePassengers === 4)
    || (vehicle1BlackPassengers === 0 && vehicle1WhitePassengers === 4 && vehicle2BlackPassengers === 4 && vehicle2WhitePassengers === 0)
  );
  if (colorSeparatedCorrectly) selectedItemNumber = 15;
  const baseScore = selectedItemNumber === null ? 0 : M4_ITEM_BASE_POINTS[selectedItemNumber];
  const bonusScore = selectedItemNumber === 15 ? 100 : 0;
  const overloadCount = (vehicleCount >= 1 ? Math.max(0, vehicle1PassengerLoad - 4) : 0)
    + (vehicleCount >= 2 ? Math.max(0, vehicle2PassengerLoad - 4) : 0);
  const penalty = selectedItemNumber !== null && selectedItemNumber >= 11 && selectedItemNumber <= 14 ? overloadCount * 20 : 0;
  const netScore = Math.max(0, baseScore + bonusScore - penalty);
  const selectedItem = selectedItemNumber === null ? null : { item: selectedItemNumber, baseScore, bonusScore, score: baseScore + bonusScore };
  return {
    mission: 'M4', vehicleCount,
    vehicle1BlackPassengers, vehicle1WhitePassengers, vehicle2BlackPassengers, vehicle2WhitePassengers,
    vehicle1Passengers, vehicle2Passengers, blackPassengers, whitePassengers, totalPassengers, scoredPassengerCount,
    vehicle1PassengerLoad, vehicle2PassengerLoad, selectedItem, colorSeparatedCorrectly,
    hasPassengerOverload: overloadCount > 0, overloadCount, excessPassengerCount: overloadCount,
    baseScore, bonusScore, penalty, excessPassengerPenalty: penalty, netScore, finalScore: netScore, confirmed: true
  };
}

/** Explicit mission-local contract revision. Unmarked historical inputs retain legacy semantics. */
export const M4_SCORING_MODEL_REVISION = 2;

export function assertCurrentM4ScoringModel(rawInput) {
  const input = rawInput?.missions?.M4;
  if (input == null || (typeof input === 'object' && !Array.isArray(input) && Object.keys(input).length === 0)) return;
  if (input.m4ScoringModelRevision !== M4_SCORING_MODEL_REVISION) throw new Error('INVALID_M4_SCORING_MODEL_REVIEW_REQUIRED');
}

export function calculateM4(input = {}) {
  if (input.m4ScoringModelRevision === undefined) return calculateM4Legacy(input);
  if (input.m4ScoringModelRevision !== M4_SCORING_MODEL_REVISION) throw new Error('INVALID_M4_SCORING_MODEL_REVISION');
  const vehicleCount = integer(input.vehicleCount, 0, 2, 'M4_VEHICLE_COUNT');
  if (!M4_PASSENGER_FIELDS.every(field => Object.hasOwn(input, field))) throw new Error('INVALID_M4_COLOR_COUNTS_REQUIRED');
  const values = M4_PASSENGER_FIELDS.map(field => {
    if (input[field] == null) throw new Error('INVALID_M4_COLOR_COUNTS_REQUIRED');
    return integer(input[field], 0, 4, 'M4_PASSENGER_COUNT');
  });
  const [vehicle1BlackPassengers, vehicle1WhitePassengers, vehicle2BlackPassengers, vehicle2WhitePassengers] = values;
  const blackPassengers = vehicle1BlackPassengers + vehicle2BlackPassengers;
  const whitePassengers = vehicle1WhitePassengers + vehicle2WhitePassengers;
  if (blackPassengers > 4) throw new Error('INVALID_M4_BLACK_PASSENGER_TOTAL');
  if (whitePassengers > 4) throw new Error('INVALID_M4_WHITE_PASSENGER_TOTAL');
  const totalPassengers = blackPassengers + whitePassengers;
  if (totalPassengers > 8) throw new Error('INVALID_M4_TOTAL_PASSENGERS');
  const vehicle1PassengerLoad = vehicle1BlackPassengers + vehicle1WhitePassengers;
  const vehicle2PassengerLoad = vehicle2BlackPassengers + vehicle2WhitePassengers;
  const colorSeparatedCorrectly = totalPassengers === 8 && (
    (vehicle1BlackPassengers === 4 && vehicle1WhitePassengers === 0 && vehicle2BlackPassengers === 0 && vehicle2WhitePassengers === 4)
    || (vehicle1BlackPassengers === 0 && vehicle1WhitePassengers === 4 && vehicle2BlackPassengers === 4 && vehicle2WhitePassengers === 0));
  const vehiclePoints = vehicleCount * 20;
  const passengerPoints = totalPassengers * 20;
  const baseScore = vehiclePoints + passengerPoints;
  const bonusScore = vehicleCount === 2 && colorSeparatedCorrectly ? 100 : 0;
  const overloadCount = Math.max(0, vehicle1PassengerLoad - 4) + Math.max(0, vehicle2PassengerLoad - 4);
  const penalty = overloadCount * 20;
  const netScore = Math.max(0, baseScore + bonusScore - penalty);
  // Preserve publisher references only for exact table configurations. No invented Item 16+.
  const item = bonusScore ? 15 : vehicleCount === 2 ? (totalPassengers ? 6 + totalPassengers : 2)
    : vehicleCount === 1 && vehicle2PassengerLoad === 0 && totalPassengers <= 4 ? (totalPassengers ? 2 + totalPassengers : 1) : null;
  const selectedItem = item === null ? null : { item, baseScore, bonusScore, score: baseScore + bonusScore };
  return { mission: 'M4', m4ScoringModelRevision: M4_SCORING_MODEL_REVISION, vehicleCount,
    vehicle1BlackPassengers, vehicle1WhitePassengers, vehicle2BlackPassengers, vehicle2WhitePassengers,
    vehicle1Passengers: vehicle1PassengerLoad, vehicle2Passengers: vehicle2PassengerLoad,
    blackPassengers, whitePassengers, totalPassengers, scoredPassengerCount: totalPassengers,
    vehicle1PassengerLoad, vehicle2PassengerLoad, selectedItem, colorSeparatedCorrectly,
    hasPassengerOverload: overloadCount > 0, overloadCount, excessPassengerCount: overloadCount,
    vehiclePoints, passengerPoints, baseScore, bonusScore, penalty, excessPassengerPenalty: penalty,
    netScore, finalScore: netScore, confirmed: true };
}

export function calculateM5(input = {}) {
  const batteryCount = integer(input.batteryCount, 0, 5, 'M5_BATTERY_COUNT');
  const baseScore = batteryCount * 30;
  const bonusScore = batteryCount === 5 ? 30 : 0;
  const finalScore = Math.min(baseScore + bonusScore, MISSION_MAX.M5);
  const selectedItem = batteryCount === 0 ? null : { item: batteryCount, baseScore, bonusScore, score: finalScore };
  return { mission: 'M5', batteryCount, selectedItem, baseScore, bonusScore, penaltyScore: 0, finalScore, confirmed: true };
}

export function calculateM6(input = {}) {
  const cartonCount = integer(input.cartonCount, 0, 5, 'M6_CARTON_COUNT');
  const baseScore = cartonCount * 40;
  const bonusScore = cartonCount === 5 ? 30 : 0;
  const finalScore = Math.min(baseScore + bonusScore, MISSION_MAX.M6);
  const selectedItem = cartonCount === 0 ? null : { item: cartonCount, baseScore, bonusScore, score: finalScore };
  return { mission: 'M6', cartonCount, selectedItem, baseScore, bonusScore, finalScore, confirmed: true };
}

export function calculateM7(input = {}) {
  const tireCount = integer(input.tireCount, 0, 5, 'M7_TIRE_COUNT');
  const baseScore = tireCount * 50;
  const bonusScore = tireCount === 5 ? 50 : 0;
  const finalScore = Math.min(baseScore + bonusScore, MISSION_MAX.M7);
  const selectedItem = tireCount === 0 ? null : { item: tireCount, baseScore, bonusScore, score: finalScore };
  return { mission: 'M7', tireCount, selectedItem, baseScore, bonusScore, finalScore, confirmed: true };
}

export function calculateM8(input = {}) {
  const bottleCount = integer(input.bottleCount, 0, 2, 'M8_BOTTLE_COUNT');
  const baseScore = bottleCount * 100;
  const bonusScore = bottleCount === 2 ? 50 : 0;
  const finalScore = Math.min(baseScore + bonusScore, MISSION_MAX.M8);
  const selectedItem = bottleCount === 0 ? null : { item: bottleCount, baseScore, bonusScore, score: finalScore };
  return { mission: 'M8', bottleCount, selectedItem, baseScore, bonusScore, finalScore, confirmed: true };
}

export function calculateM9(input = {}) {
  const paperCount = integer(input.paperCount, 0, 5, 'M9_PAPER_COUNT');
  const baseScore = paperCount * 10;
  const bonusScore = paperCount === 5 ? 20 : 0;
  const finalScore = Math.min(baseScore + bonusScore, MISSION_MAX.M9);
  const selectedItem = paperCount === 0 ? null : { item: paperCount, baseScore, bonusScore, score: finalScore };
  return { mission: 'M9', paperCount, selectedItem, baseScore, bonusScore, finalScore, confirmed: true };
}

export function calculateM10(input = {}) {
  const firstFloorBikes = integer(input.firstFloorBikes, 0, 6, 'M10_FIRST_FLOOR_BIKES');
  const secondFloorBikes = integer(input.secondFloorBikes, 0, 6, 'M10_SECOND_FLOOR_BIKES');
  if (firstFloorBikes + secondFloorBikes > 6) throw new Error('INVALID_M10_DUPLICATE_BIKE_COUNT');
  const firstFloorScore = firstFloorBikes * 20;
  const secondFloorScore = secondFloorBikes * 40;
  const bonusScore = secondFloorBikes === 6 ? 30 : 0;
  const finalScore = Math.min(firstFloorScore + secondFloorScore + bonusScore, MISSION_MAX.M10);
  const selectedItemNumber = firstFloorBikes > 0 && secondFloorBikes === 0
    ? firstFloorBikes
    : secondFloorBikes > 0 && firstFloorBikes === 0 ? 6 + secondFloorBikes : null;
  const selectedItem = selectedItemNumber === null
    ? null
    : { item: selectedItemNumber, baseScore: firstFloorScore + secondFloorScore, bonusScore, score: finalScore };
  return { mission: 'M10', firstFloorBikes, secondFloorBikes, selectedItem, firstFloorScore, secondFloorScore, bonusScore, finalScore, confirmed: true };
}

export function calculateM11(input = {}) {
  const bikeCount = integer(input.bikeCount, 0, 6, 'M11_BIKE_COUNT');
  const baseScore = bikeCount * 30;
  const bonusScore = bikeCount === 6 ? 30 : 0;
  const finalScore = Math.min(baseScore + bonusScore, MISSION_MAX.M11);
  const selectedItem = bikeCount === 0 ? null : { item: bikeCount, baseScore, bonusScore, score: finalScore };
  return { mission: 'M11', bikeCount, selectedItem, baseScore, bonusScore, finalScore, confirmed: true };
}

export const CALCULATORS = { M1: calculateM1, M2: calculateM2, M3: calculateM3, M4: calculateM4, M5: calculateM5, M6: calculateM6, M7: calculateM7, M8: calculateM8, M9: calculateM9, M10: calculateM10, M11: calculateM11 };

export function calculateScore(rawInput = {}) {
  const missions = rawInput.missions || {};
  const calculatedMissions = {};
  for (const mission of Object.keys(MISSION_MAX)) {
    calculatedMissions[mission] = CALCULATORS[mission](missions[mission] || {});
  }
  const missionScores = Object.fromEntries(Object.keys(MISSION_MAX).map((mission) => [mission, calculatedMissions[mission]?.finalScore ?? 0]));
  const missionTotal = Object.values(missionScores).reduce((sum, value) => sum + Number(value), 0);
  const penalties = calculateGeneralPenalties(rawInput.penalties);
  const totalPenalties = penalties.totalGeneralPenalty;
  const totalScore = Math.max(Math.min(missionTotal, MAX_TOTAL_SCORE) - totalPenalties, 0);
  const missionsScored = Object.keys(calculatedMissions).length;
  const fullScoreMissions = Object.entries(missionScores).filter(([mission, score]) => score === MISSION_MAX[mission]).length;
  return {
    rawInput,
    calculated: {
      missions: calculatedMissions,
      missionScores,
      missionTotal,
      penalties,
      totalPenalties,
      totalScore,
      missionsScored,
      fullScoreMissions,
      completionTimeSeconds: rawInput.completionTimeSeconds ?? null,
      totalRobotWeight: rawInput.totalRobotWeight ?? null,
      maxTotalScore: MAX_TOTAL_SCORE
    },
    totalScore
  };
}
