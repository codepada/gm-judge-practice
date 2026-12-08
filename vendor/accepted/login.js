import {practiceStorage,practiceRequest} from '/gm-judge-practice/practice/bridge.js?practice=1.0.2';
const localStorage=practiceStorage,sessionStorage=practiceStorage;
const $ = (id) => document.getElementById(id);
const LOGIN_PARAMS = new URLSearchParams(location.search);
const FORCE_LOGOUT = LOGIN_PARAMS.get('logout') === '1';
const REQUIRE_FRESH_AUTHORIZATION = LOGIN_PARAMS.get('reauthorize') === '1';
const R4M_LOGGED_OUT_KEY = 'r4mAdvancedLoggedOut';
const R4M_BASIC_LOGGED_OUT_KEY = 'r4mBasicLoggedOut';
// The shared GM login remains the entry point. After authentication, Jr.Science
// opens the PDF-aligned judge workflow; the Jr.Science brand is introduced only
// after the authenticated hand-off, never on the main login screen.
const JR_SCIENCE_JUDGE_PATH = '/gm-judge-practice/vendor/accepted/jr-science/judge-v2/index-preview.html?practice=1.0.2';
const GM_BASIC_JUDGE_PATH = '/gm-judge-practice/vendor/accepted/gm-basic/judge/index.html?appv=gm-basic-judge-v14&practice=1.0.2';
const GM_ADVANCED_PAGES = {
  'continuity-stages': '/gm-judge-practice/vendor/accepted/gm-advanced/judge/continuity-stages.html?practice=1.0.2',
  'science-energy': '/gm-judge-practice/vendor/accepted/gm-advanced/judge/science-energy.html?practice=1.0.2',
  'creative-stage': '/gm-judge-practice/vendor/accepted/gm-advanced/judge/creative-stage.html?practice=1.0.2',
  'overall-design': '/gm-judge-practice/vendor/accepted/gm-advanced/judge/overall-design.html?practice=1.0.2'
};
const GM_ADVANCED_INDEX_PATH = '/gm-judge-practice/vendor/accepted/gm-advanced/judge/index.html?practice=1.0.2-international-judge-x2';
let starting = true;
let loginBusy = false;
let logoutPending = FORCE_LOGOUT;

async function api(path,options={}) { return practiceRequest(path,options); }

function setStatus(text, kind = 'muted') {
  $('login-status').className = kind;
  $('login-status').textContent = text;
}

function openApp(path) {
  location.replace(path);
}

function toQueryString(values) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const text = query.toString();
  return text ? `?${text}` : '';
}

function resolveGmAdvancedJudgeTarget(assignments, competitions) {
  const gmAdvancedAssignments = assignments.filter(item => {
    const competition = competitions.find((entry) => entry.id === item.competitionId);
    return competition && competition.moduleId === 'gm-advanced' && item.active !== false;
  });
  if (!gmAdvancedAssignments.length) return null;

  const withGroup = gmAdvancedAssignments.filter(item => item.scoringGroup && GM_ADVANCED_PAGES[item.scoringGroup]);
  if (!withGroup.length) {
    return { assignment: null, status: 'not-ready' };
  }

  const assignmentByGroup = withGroup.filter(item => GM_ADVANCED_PAGES[item.scoringGroup]);
  if (assignmentByGroup.length === 0) return { assignment: null, status: 'not-ready' };
  // A judge can have the same scoring group in multiple categories. Sending
  // them to the first row silently opens the wrong team's roster.
  if (assignmentByGroup.length > 1) return { assignment: null, status: 'multiple' };
  const assignment = assignmentByGroup[0];

  const basePath = GM_ADVANCED_PAGES[assignment.scoringGroup];
  const query = toQueryString({
    assignmentId: assignment.id,
    competitionId: assignment.competitionId,
    scoringGroup: assignment.scoringGroup
  });
  return { assignment, status: 'ready', path: `${basePath}${query}` };
}

async function routeLoggedInUser(user) {
  try {
    localStorage.removeItem(R4M_LOGGED_OUT_KEY);
    localStorage.removeItem(R4M_BASIC_LOGGED_OUT_KEY);
  } catch {}
  if (user.role === 'ADMIN') {
    setStatus('Login successful. Opening Admin...', 'success');
    openApp('/gm-judge-practice/vendor/accepted/admin/index.html?practice=1.0.2');
    return;
  }
  if (user.role === 'HEAD_JUDGE') {
    setStatus('Login successful. Opening R4M Chief Judge...', 'success');
    openApp('/gm-judge-practice/vendor/accepted/r4m-advanced/chief-judge/index.html?practice=1.0.2-international-judge-x2');
    return;
  }
  if (user.role === 'PRINTER') {
    setStatus('Login successful. Checking printer assignment...', 'muted');
    const [assignments, competitions] = await Promise.all([
      api('/api/assignments'),
      api('/api/competitions')
    ]);
    const assignedCompetitions = assignments
      .map((assignment) => competitions.find((competition) => competition.id === assignment.competitionId))
      .filter(Boolean);
    const r4mAdvancedOnly = assignedCompetitions.length > 0
      && assignedCompetitions.every((competition) => competition.moduleId === 'r4m-advanced');
    setStatus(r4mAdvancedOnly ? 'Opening R4M Printer...' : 'Opening Printer...', 'success');
    openApp(r4mAdvancedOnly ? '/gm-judge-practice/vendor/accepted/r4m-advanced/printer/index.html?practice=1.0.2' : '/gm-judge-practice/vendor/accepted/jr-programmer/printer/index.html?practice=1.0.2');
    return;
  }

  setStatus('Login successful. Checking assignments...', 'muted');
  const [assignments, competitions] = await Promise.all([
    api('/api/assignments'),
    api('/api/competitions')
  ]);
  if (!assignments.length) throw new Error('This ID has no assigned work');

  const assignedCompetitions = assignments
    .map((assignment) => competitions.find((competition) => competition.id === assignment.competitionId))
    .filter(Boolean);
  const jrScienceAssignment = assignedCompetitions.find((competition) => competition.moduleId === 'jr-science');
  if (jrScienceAssignment && assignedCompetitions.every((competition) => competition.moduleId === 'jr-science')) {
    setStatus('Opening Jr Science...', 'success');
    openApp(JR_SCIENCE_JUDGE_PATH);
    return;
  }
  const gmAdvancedAssignment = assignedCompetitions.find((competition) => competition.moduleId === 'gm-advanced');
  if (gmAdvancedAssignment && assignedCompetitions.every((competition) => competition.moduleId === 'gm-advanced')) {
    setStatus('Opening GM Advanced...', 'success');
    const target = resolveGmAdvancedJudgeTarget(assignments, competitions);
    if (target && target.status === 'ready' && target.path) {
      openApp(target.path);
      return;
    }
    if (target && target.status === 'multiple') {
      openApp(`${GM_ADVANCED_INDEX_PATH}${toQueryString({ multiple: '1' })}`);
      return;
    }
    openApp(GM_ADVANCED_INDEX_PATH);
    return;
  }
  const gmBasicAssignment = assignedCompetitions.find((competition) => competition.moduleId === 'gm-basic');
  if (gmBasicAssignment && assignedCompetitions.every((competition) => competition.moduleId === 'gm-basic')) {
    setStatus('Opening GM Basic...', 'success');
    openApp(GM_BASIC_JUDGE_PATH);
    return;
  }
  const jrAssignment = assignedCompetitions.find((competition) => competition.moduleId === 'jr-programmer');
  if (jrAssignment && assignedCompetitions.every((competition) => competition.moduleId === 'jr-programmer')) {
    setStatus('Opening Jr Programmer...', 'success');
    openApp('/gm-judge-practice/vendor/accepted/jr-programmer/judge/index.html?practice=1.0.2-international-judge-x2');
    return;
  }
  const r4mAdvancedAssignment = assignedCompetitions.find((competition) => competition.moduleId === 'r4m-advanced');
  if (r4mAdvancedAssignment && assignedCompetitions.every((competition) => competition.moduleId === 'r4m-advanced')) {
    setStatus('Opening R4M Advanced...', 'success');
    openApp('/gm-judge-practice/vendor/accepted/r4m-advanced/judge/index.html?practice=1.0.2-international-judge-x2');
    return;
  }
  const r4mBasicAssignment = assignedCompetitions.find((competition) => competition.moduleId === 'r4m-basic');
  if (r4mBasicAssignment && assignedCompetitions.every((competition) => competition.moduleId === 'r4m-basic')) {
    setStatus('Opening R4M Basic...', 'success');
    openApp('/gm-judge-practice/vendor/accepted/r4m-basic/judge/index.html?practice=1.0.2-international-judge-x2');
    return;
  }
  setStatus('Opening Judge page...', 'success');
  openApp('/gm-judge-practice/vendor/accepted/judge/index.html?practice=1.0.2-international-judge-x2');
}

async function login() {
  if (starting || loginBusy) return;
  loginBusy = true;
  $('login-error').textContent = '';
  setStatus(logoutPending ? 'Signing out...' : 'Signing in...', 'muted');
  $('login').disabled = true;
  try {
    if (logoutPending) {
      await finishLogout();
      setStatus('Ready to sign in', 'muted');
      return;
    }
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: { judgeId: $('login-id').value.trim(), pin: $('login-pin').value }
    });
    await routeLoggedInUser(data.user);
  } catch (error) {
    setStatus(logoutPending ? 'Logout not confirmed' : 'Login failed', 'error');
    $('login-error').textContent = error.message === 'JUDGE_SESSION_ALREADY_ACTIVE'
      ? 'This Judge is already signed in. Sign out on the existing device or ask Admin to recover the selected session. The first device remains signed in.'
      : error.message;
  } finally {
    loginBusy = false;
    $('login').disabled = false;
    $('login').textContent = logoutPending ? 'Retry Logout' : 'SIGN IN';
  }
}

$('login').onclick = login;
$('login-pin').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') login();
});
$('login-id').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('login-pin').focus();
});

async function restoreExistingSession() {
  if (FORCE_LOGOUT) {
    setStatus('Ready to sign in', 'muted');
    return;
  }
  setStatus('Checking session...', 'muted');
  try {
    const data = await api('/api/session/restore');
    await routeLoggedInUser(data.user);
  } catch (error) {
    setStatus('Ready to sign in', 'muted');
    if (error.message !== 'UNAUTHENTICATED') $('login-error').textContent = error.message;
  }
}

async function finishLogout() {
  await api('/api/auth/logout', { method: 'POST', timeoutMs: 4000 });
  logoutPending = false;
  try {
    localStorage.removeItem(R4M_LOGGED_OUT_KEY);
    localStorage.removeItem(R4M_BASIC_LOGGED_OUT_KEY);
  } catch {}
  history.replaceState(null, '', '/gm-judge-practice/vendor/accepted/index.html?practice=1.0.2');
}

async function startLoginPage() {
  $('login').disabled = true;
  try {
    if (FORCE_LOGOUT) {
      setStatus('Signing out...', 'muted');
      await finishLogout();
      setStatus('Ready to sign in', 'muted');
    } else if (REQUIRE_FRESH_AUTHORIZATION) {
      setStatus('Sign in again to authorize the reset competition. Existing sessions for other competitions are preserved.', 'muted');
    } else {
      await restoreExistingSession();
    }
  } catch (error) {
    setStatus('Logout not confirmed', 'error');
    $('login-error').textContent = error.message;
  } finally {
    starting = false;
    $('login').disabled = false;
    $('login').textContent = logoutPending ? 'Retry Logout' : 'SIGN IN';
  }
}

window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
startLoginPage();
