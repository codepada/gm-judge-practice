// Authoritative browser layout for the ten printed scoring cards in com2Area.jpg.
// Grid columns are 0..8 and rows are 0..2, matching the 1181x788 field image.
export const C2_ZONE_POINTS = Object.freeze({ A: 10, B: 20, C: 30, D: 40, E: 50 });
export const C2_FIELD_GRID = Object.freeze({ columns: 9, rows: 3, naturalWidth: 1181, naturalHeight: 788 });

export const C2_POSITION_LAYOUT = Object.freeze([
  // col/row index the printed 9x3 grid in the original 1181x788 map.
  Object.freeze({ key: 'E1', zone: 'E', col: 0, row: 0 }),
  Object.freeze({ key: 'A1', zone: 'A', col: 2, row: 0 }),
  Object.freeze({ key: 'C1', zone: 'C', col: 4, row: 0 }),
  Object.freeze({ key: 'B1', zone: 'B', col: 1, row: 1 }),
  Object.freeze({ key: 'D1', zone: 'D', col: 3, row: 1 }),
  Object.freeze({ key: 'C2', zone: 'C', col: 5, row: 1 }),
  Object.freeze({ key: 'A2', zone: 'A', col: 8, row: 1 }),
  Object.freeze({ key: 'D2', zone: 'D', col: 0, row: 2 }),
  Object.freeze({ key: 'E2', zone: 'E', col: 2, row: 2 }),
  Object.freeze({ key: 'B2', zone: 'B', col: 4, row: 2 })
].map(position => {
  const cellWidth = C2_FIELD_GRID.naturalWidth / C2_FIELD_GRID.columns;
  const cellHeight = C2_FIELD_GRID.naturalHeight / C2_FIELD_GRID.rows;
  const hitX = position.col * cellWidth / C2_FIELD_GRID.naturalWidth * 100;
  const hitY = position.row * cellHeight / C2_FIELD_GRID.naturalHeight * 100;
  const hitWidth = cellWidth / C2_FIELD_GRID.naturalWidth * 100;
  const hitHeight = cellHeight / C2_FIELD_GRID.naturalHeight * 100;
  return Object.freeze({
    ...position,
    hitX,
    hitY,
    hitWidth,
    hitHeight,
    indicatorX: hitX + hitWidth / 2,
    indicatorY: hitY + hitHeight / 2,
    points: C2_ZONE_POINTS[position.zone]
  });
}));
