import { colorPassLimit, M2_COLOR_FIELDS } from './car-lottery-draft.js?practice=1.0.2';

const LABELS = Object.freeze({ RED: 'RED (2F)', GREEN: 'GREEN (3F)', BLUE: 'BLUE (4F)' });
const categories = [
  ...Object.entries(M2_COLOR_FIELDS).map(([color, key]) => ({ color, key, label: LABELS[color] })),
  { color: null, key: 'dAreaCount', label: 'Automated Platform' },
  { color: null, key: 'parkNonCaCount', label: 'Non-matching Area' }
];

// Presentation only: read the existing review record and authoritative order.
export function pendingM2Reviews(record, input, order) {
  return categories.filter(({ key }) => record?.reviewKeys?.includes(key))
    .map(({ color, key, label }) => ({ key, color, label,
      previous: record.selectiveReview?.confirmedCounts?.[key] ?? input[key] ?? 0,
      eligible: color ? colorPassLimit(key, order, record.checks) : record.checks.filter(check => check === 'PASS').length }));
}

export function m2ReviewNames(record) {
  return categories.filter(({ key }) => record?.reviewKeys?.includes(key))
    .map(({ label }) => label).join(', ') || 'marked counts';
}
