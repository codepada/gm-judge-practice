// Shared Admin/Judge read boundary. Never writes, creates a draw, or chooses a Run.
export function validLotteryOrder(order) {
  return Array.isArray(order) && order.length === 9 && order.every(c => ['RED','GREEN','BLUE'].includes(c))
    && ['RED','GREEN','BLUE'].every(c => order.filter(value => value === c).length === 3);
}
function fail(code) { throw new Error(code); }
function validPublication(p,competitionId) {
  return p && p.competitionId === competitionId && typeof p.publicationId === 'string' && p.publicationId.length > 0
    && Number.isSafeInteger(p.revision) && p.revision > 0 && validLotteryOrder(p.order)
    && typeof p.publisherId === 'string' && p.publisherId.length > 0 && typeof p.auditId === 'string' && p.auditId.length > 0
    && typeof p.publishedAt === 'string' && Number.isFinite(Date.parse(p.publishedAt));
}
export async function readGlobalLottery(request,competitionId) {
  let data;
  try { data = await request(`/api/competitions/${encodeURIComponent(competitionId)}/r4m-advanced/lottery`); }
  catch (error) {
    // Only the server's explicit absence proof enables the unchanged legacy path.
    // Partial/altered schema, forbidden access, 404 and network failures do not.
    if (error.message === 'R4M_FIXED_LOTTERY_SCHEMA_UNAVAILABLE' && error.data?.schemaInstalled === false && error.data?.mode === 'RANDOM') {
      return {competitionId,mode:'RANDOM',publication:null,publicationId:null,revision:0,locked:null,schemaInstalled:false};
    }
    throw error;
  }
  if (!data || data.competitionId !== competitionId || !['RANDOM','FIXED'].includes(data.mode)
    || !Number.isSafeInteger(data.revision) || data.revision < 0 || typeof data.locked !== 'boolean') fail('R4M_LOTTERY_RESPONSE_INVALID');
  if (data.mode === 'FIXED') {
    if (!validPublication(data.publication,competitionId) || data.publication.publicationId !== data.publicationId) fail('R4M_LOTTERY_PUBLICATION_INVALID');
  } else if (data.publication !== null || data.publicationId !== null) fail('R4M_LOTTERY_RESPONSE_INVALID');
  return {...data,schemaInstalled:true};
}
export async function readTeamRunLottery(request,scope,context) {
  const global = await readGlobalLottery(request,scope.competitionId);
  if (global.mode === 'RANDOM') return {...global,scope,draw:null,bound:false};
  if (!context || context.competitionId !== scope.competitionId || context.categoryId !== scope.categoryId || context.teamId !== scope.teamId
    || typeof context.runId !== 'string' || !context.runId || !Number.isSafeInteger(context.runRevision) || context.runRevision < 1) fail('R4M_LOTTERY_RUN_CONTEXT_REQUIRED');
  const path = `/api/competitions/${encodeURIComponent(scope.competitionId)}/r4m-advanced/lottery/effective?teamId=${encodeURIComponent(scope.teamId)}&runId=${encodeURIComponent(context.runId)}`;
  const effective = await request(path);
  if (global.locked !== true) fail('R4M_LOTTERY_START_LOCK_INVALID');
  if (!effective || effective.mode !== 'FIXED' || effective.bound !== true || effective.runId !== context.runId
    || effective.runRevision !== context.runRevision || effective.scope?.competitionId !== scope.competitionId
    || effective.scope?.categoryId !== scope.categoryId || effective.scope?.teamId !== scope.teamId) fail('R4M_LOTTERY_BINDING_INVALID');
  const p = effective.publication; const draw = effective.draw;
  if (!validPublication(p,scope.competitionId) || p.publicationId !== global.publicationId || p.revision !== global.publication.revision
    || p.publisherId !== global.publication.publisherId || p.publishedAt !== global.publication.publishedAt || p.auditId !== global.publication.auditId
    || JSON.stringify(p.order) !== JSON.stringify(global.publication.order)) fail('R4M_LOTTERY_REVISION_STALE');
  if (!draw || typeof draw.randomId !== 'string' || !draw.randomId || !Number.isSafeInteger(draw.revision) || draw.revision < 1
    || draw.scope?.competitionId !== scope.competitionId || draw.scope?.categoryId !== scope.categoryId || draw.scope?.teamId !== scope.teamId
    || !validLotteryOrder(draw.slotOrder) || JSON.stringify(draw.slotOrder) !== JSON.stringify(p.order)) fail('R4M_LOTTERY_DRAW_INVALID');
  return {...global,...effective,locked:global.locked,schemaInstalled:true};
}
