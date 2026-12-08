import {practiceStorage,practiceRequest} from '/gm-judge-practice/practice/bridge.js?practice=1.0.2';
const localStorage=practiceStorage,sessionStorage=practiceStorage;
const styleId = 'judge-assignment-confirmation-style';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function ensureStyles() {
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    .judge-assignment-screen{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:24px;background:var(--page-bg,#f5f7fb);overflow:auto}
    .judge-assignment-panel{width:min(680px,100%);background:#fff;border:1px solid #d9e1ea;border-radius:18px;box-shadow:0 12px 40px #172b4d1c;padding:28px}
    .judge-assignment-logo{display:block;width:78px;height:66px;object-fit:contain;margin:0 auto 8px}
    .judge-assignment-r4m-logo{display:block;width:clamp(72px,10vw,96px);height:64px;object-fit:contain;margin:0 auto 12px}
    .judge-assignment-gm-logo{display:block;width:150px;height:105px;object-fit:contain;margin:0 auto 2px}
    .judge-assignment-jr{text-align:center;max-width:390px;border:0;box-shadow:none;padding:26px 24px;background:#fff}
    .judge-assignment-jr .judge-assignment-kicker{display:none}
    .judge-assignment-jr h1{margin-bottom:8px;color:#07884a;font-size:clamp(1.75rem,7vw,2.25rem);line-height:1.12}
    .judge-assignment-jr .judge-assignment-identity{border:0;margin-bottom:30px;padding:0;color:#555}
    .judge-assignment-jr .judge-assignment-name{font-size:1.15rem;font-weight:500}
    .judge-assignment-jr .judge-assignment-id{display:none}
    .judge-assignment-jr h2{display:none}
    .judge-assignment-jr-details{display:grid;gap:24px;text-align:left;margin:0 0 30px}
    .judge-assignment-jr-details > div{position:relative;min-height:40px}
    .judge-assignment-jr-details span{display:block;color:#85898c;font-size:1rem;font-weight:600}
    .judge-assignment-jr-details strong{display:block;margin-top:4px;color:#116a94;font-size:1.15rem}
    .judge-assignment-jr-details img{position:absolute;right:12px;bottom:-7px;width:58px;height:58px;object-fit:contain}
    .judge-assignment-jr .judge-assignment-actions{margin-top:6px}
    .judge-assignment-kicker{margin:0 0 8px;color:#52657b;font-size:.85rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
    .judge-assignment-panel h1{margin:0 0 24px;font-size:clamp(1.7rem,4vw,2.35rem)}
    .judge-assignment-identity{border-bottom:1px solid #e5eaf0;padding-bottom:18px;margin-bottom:20px}
    .judge-assignment-name{font-size:1.25rem;font-weight:800;overflow-wrap:anywhere}
    .judge-assignment-id{margin-top:6px;color:#52657b;font-weight:700;overflow-wrap:anywhere}
    .judge-assignment-panel h2{margin:0 0 12px;font-size:1rem;letter-spacing:.04em;text-transform:uppercase;color:#52657b}
    .judge-assignment-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px;margin:0 0 28px}
    .judge-assignment-details div{min-width:0}.judge-assignment-details dt{font-size:.8rem;color:#68788a;font-weight:700}.judge-assignment-details dd{margin:3px 0 0;font-weight:700;overflow-wrap:anywhere}
    .judge-assignment-actions{display:flex;justify-content:space-between;gap:12px}.judge-assignment-actions button{min-height:44px;padding:0 20px;border-radius:10px;font:inherit;font-weight:800;cursor:pointer}.judge-assignment-logout{background:#fff;border:1px solid #cbd5e1;color:#334155}.judge-assignment-next{background:#1677df;border:1px solid #1677df;color:#fff}
    @media(max-width:520px){.judge-assignment-screen{padding:14px}.judge-assignment-panel{padding:22px 18px;border-radius:14px}.judge-assignment-jr{padding:24px 26px}.judge-assignment-details{grid-template-columns:1fr}.judge-assignment-actions button{flex:1;padding:0 12px}}
  `;
  document.head.append(style);
}

function fields({ assignment, competition, moduleId, extra = [] }) {
  const result = [{ label: 'Competition', value: competition?.name || competition?.moduleId || '-' }];
  if (assignment?.category && (moduleId === 'gm-basic' || moduleId === 'gm-advanced')) result.push({ label: 'Category', value: assignment.category });
  if (assignment?.scoringGroup) result.push({ label: 'Scoring Group', value: assignment.scoringGroup });
  if (assignment?.field) result.push({ label: 'Competition Area', value: assignment.field });
  if (moduleId !== 'gm-advanced' && (assignment?.startTeamId || assignment?.endTeamId)) result.push({ label: 'Team Range', value: `${assignment.startTeamId || '-'} – ${assignment.endTeamId || '-'}` });
  if (assignment?.teamCount != null) result.push({ label: 'Assigned Teams', value: `${assignment.teamCount} Teams` });
  return [...result, ...extra.filter((item) => item?.value != null && item.value !== '')];
}

export function assignmentConfirmationKey(moduleId, userId, sessionId) {
  return `judge-assignment-confirmed:${moduleId}:${userId}:${sessionId}`;
}

export async function showJudgeAssignmentConfirmation({ moduleId, user, assignment, competition, sessionId, extraFields = [], onLogout }) {
  const key = assignmentConfirmationKey(moduleId, user?.id || user?.judgeId || '', sessionId || '');
  if (sessionStorage.getItem(key) === '1') return true;
  ensureStyles();
  const screen = document.createElement('section');
  screen.className = 'judge-assignment-screen';
  screen.setAttribute('aria-label', 'Judge Assignment');
  const isJrScience = moduleId === 'jr-science';
  const assignmentFields = fields({ assignment, competition, moduleId, extra: extraFields });
  const detailRows = assignmentFields.map((item) => `<div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`).join('');
  const jrCompetition = assignmentFields.find((item) => item.label === 'Competition')?.value || 'Jr.Science';
  const jrArea = assignmentFields.find((item) => item.label === 'Competition Area')?.value || '-';
  const jrTeams = assignmentFields.find((item) => item.label === 'Assigned Teams')?.value || '-';
  const logo = moduleId === 'jr-science' ? '<img class="judge-assignment-logo" src="/gm-judge-practice/vendor/accepted/jr-science/assets/logo_jr_Science.png" alt="Jr.Science" />' : '';
  const gmLogo = isJrScience ? '<img class="judge-assignment-gm-logo" src="/gm-judge-practice/vendor/accepted/gm-basic/assets/logo_GM.png" alt="GreenMech" />' : '';
  const r4mLogo = moduleId === 'r4m-advanced' ? '<img class="judge-assignment-r4m-logo" src="/gm-judge-practice/vendor/accepted/assets/r4m_logo.png" alt="R4M" />' : '';
  const jrDetails = isJrScience ? `<div class="judge-assignment-jr-details">
      <div><span>Competition</span><strong>${escapeHtml(jrCompetition)}</strong>${logo}</div>
      <div><span>Competition Area</span><strong>${escapeHtml(jrArea)}</strong></div>
      <div><span>Assigned Teams</span><strong>${escapeHtml(jrTeams)}</strong></div>
    </div>` : `<dl class="judge-assignment-details">${detailRows}</dl>`;
  screen.innerHTML = `<div class="judge-assignment-panel${isJrScience ? ' judge-assignment-jr' : ''}">
    ${gmLogo}${r4mLogo}
    <p class="judge-assignment-kicker">${escapeHtml(competition?.name || competition?.moduleId || 'Competition')}</p>
    <h1>Judge Assignment</h1>
    <div class="judge-assignment-identity"><div class="judge-assignment-name">${escapeHtml(user?.displayName || 'Judge')}</div><div class="judge-assignment-id">Judge ID: ${escapeHtml(user?.judgeId || '-')}</div></div>
    <h2>Your Assignment</h2>${jrDetails}
    <div class="judge-assignment-actions"><button class="judge-assignment-logout" type="button">Logout</button><button class="judge-assignment-next" type="button">Next →</button></div>
  </div>`;
  document.body.append(screen);
  return new Promise((resolve) => {
    const logout = screen.querySelector('.judge-assignment-logout');
    const next = screen.querySelector('.judge-assignment-next');
    logout.addEventListener('click', async () => { logout.disabled = true; await onLogout?.(); resolve(false); });
    next.addEventListener('click', () => { sessionStorage.setItem(key, '1'); screen.remove(); resolve(true); });
  });
}

window.showJudgeAssignmentConfirmation = showJudgeAssignmentConfirmation;
