import {practiceStorage,practiceRequest} from '/gm-judge-practice/practice/bridge.js?practice=1.0.2';
const localStorage=practiceStorage,sessionStorage=practiceStorage;
import {activeMaximumScoreContext,resumedMaximumScoreContext,summaryMaximumScoreText} from '../../../../practice/maximum-score.js?practice=1.0.2';
import {presentRegistration,registrationRow,schoolName,registrationIdentity,presentRegistrationHeader} from '../registration.js?practice=1.0.2';
import { R4MResetClient } from '../reset-generation.js?practice=1.0.2';
const resetClient = new R4MResetClient();
import { readTeamRunLottery } from '../lottery-authority.js?practice=1.0.2';
import { CALCULATORS, MAX_TOTAL_SCORE, MISSION_MAX, MODULE_ID, RULE_VERSION, calculateScore, transitionM4VehicleCount, M4_SCORING_MODEL_REVISION, assertCurrentM4ScoringModel } from '../scoring.js?v=r4m-advanced-no-confirm-v2&practice=1.0.2';
import { R4MDraftLifecycle, r4mDraftContent } from './draft-lifecycle.js?practice=1.0.2';
import { pendingM2Reviews, m2ReviewNames } from './review-guidance.js?practice=1.0.2';
import { validateOfficialEditBaseline, inspectOfficialCorrectionDrafts, officialBaselineAssessment, officialCorrectionError, officialCorrectionReview, officialCorrectionChanged } from './official-edit.js?practice=1.0.2';
import { CarLotteryLocalDraft, carLotteryDraftIdentity, normalizeCarLotteryAssessment,
  initialCarLotteryAssessment, changeCarLotteryAssessment, colorPassLimit, confirmCarLotteryCount } from './car-lottery-draft.js?practice=1.0.2';
import { beginSubmissionEdit, prepareSubmission, confirmSubmission, retireRejectedSubmission } from '../../submission-retry.js?practice=1.0.2';
import { assertR4MSamePendingSubmission, beginR4MSubmissionRecovery, getR4MRecoveryOperation,
  recordR4MRecoveryOperation, getR4MRecoveryResponse, recordR4MRecoveryResponse,
  validateR4MCommitReadback, r4mSha256Hex, resolveRejectedR4MSubmission, pendingR4MSubmission, recoverPendingR4MSubmission, r4mRecoveryEqual,
  clearR4MSubmissionRecovery } from './submission-recovery.js?practice=1.0.2';
import { assignmentConfirmationKey, showJudgeAssignmentConfirmation } from '../../judge/assignment-confirmation.js?v=judge-assignment-v1&practice=1.0.2';

const $ = (id) => document.getElementById(id);
const dashboardSummaryView = $('dashboardSummaryView');
dashboardSummaryView.append($('summaryDrawer'));
$('summaryDrawer').classList.remove('score-overlay');
$('summaryDrawer').classList.add('dashboard-summary-drawer');
const LOGGED_OUT_KEY = 'r4mAdvancedLoggedOut';
const PAGE_PARAMS = new URLSearchParams(location.search);
const EMBEDDED_REVIEW = PAGE_PARAMS.get('embedded') === '1' && PAGE_PARAMS.get('review') === '1';
const NAV_DEBUG_ENABLED = PAGE_PARAMS.get('navdebug') === '1';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

const MISSIONS = [
  ['M1', 'Robot & Platform Bonus'],
  ['M2', 'AI Smart Parking'],
  ['M3', 'Ambulance / Patient'],
  ['M4', 'Electric Vehicles / Passengers'],
  ['M5', 'Waste Batteries'],
  ['M6', 'Beverage Cartons'],
  ['M7', 'Waste Tires'],
  ['M8', 'PET Bottles'],
  ['M9', 'Recyclable Paper'],
  ['M10', 'Malfunctioning Gigo Bikes'],
  ['M11', 'Functional Gigo Bikes']
];

const MISSION_IMAGES = {
  M2: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission2.png',
  M3: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission3.png',
  M4: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission4.png',
  M5: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission5.png',
  M6: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission6.png',
  M7: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission7.png',
  M8: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission8.png',
  M9: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission9.png',
  M10: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission10.png',
  M11: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission11.png'
};

const INFO_IMAGES = Object.fromEntries(
  Array.from({ length: 11 }, (_, index) => {
    const missionNumber = index + 1;
    return [`M${missionNumber}`, `/gm-judge-practice/vendor/accepted/r4m-advanced/assets/info/info-m${missionNumber}.png`];
  })
);
const RULE_INFO_PDF = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/info/r4m.pdf';
let ruleInfoRenderId = 0;
let ruleInfoLibraryPromise = null;
let ruleInfoLibraryAttempt = 0;
let ruleInfoDocumentPromise = null;
const INSPECTION_RESUME_KEY = 'r4mAdvancedInspectionResume';
const INSPECTION_LOCAL_PREFIX = 'r4mAdvancedInspectionPayload:';

const M2_CATEGORIES = [
  { key: 'dAreaCount', label: 'Automated Platform', itemLabel: 'Item 1-9', max: 9, itemStart: 1, choiceTone: 'yellow', areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-I1-9Area.png', carSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-3car.png', score: (count) => count * 30 },
  { key: 'parkNonCaCount', label: 'Non-matching Area', itemLabel: 'Item 10-18', max: 9, itemStart: 10, choiceTone: 'yellow', areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-I10-18Area.png', carSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-3car.png', score: (count) => count * 30 },
  { key: 'red2FCount', label: 'Red - 2F', itemLabel: 'Item 19-21', max: 3, itemStart: 19, tone: 'red', choiceTone: 'blue', areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-I19-21Area.png', carSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-redcar.png', score: (count) => count * 100 + (count === 3 ? 50 : 0) },
  { key: 'green3FCount', label: 'Green - 3F', itemLabel: 'Item 22-24', max: 3, itemStart: 22, tone: 'green', choiceTone: 'blue', areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-I22-24Area.png', carSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-greencar.png', score: (count) => count * 150 + (count === 3 ? 50 : 0) },
  { key: 'blue4FCount', label: 'Blue - 4F', itemLabel: 'Item 25-27', max: 3, itemStart: 25, tone: 'blue', choiceTone: 'blue', areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-I25-27Area.png', carSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-bluecar.png', score: (count) => count * 200 + (count === 3 ? 50 : 0) }
];

const INSPECTION_STATUS = {
  NOT_INSPECTED: 'NOT INSPECTED',
  IN_PROGRESS: 'INSPECTION IN PROGRESS',
  CORRECTION_REQUIRED: 'CORRECTION REQUIRED',
  PASSED: 'PASSED'
};

const TEAM_STATUS = {
  NOT_STARTED: 'NOT STARTED',
  IN_PROGRESS: 'IN PROGRESS',
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  INACTIVE: 'INACTIVE'
};

const INSPECTION_SECTIONS = [
  { key: 'robotA', title: 'Robot A', items: [
    ['maxDimensions', 'Robot Size'],
    ['motorCompliance', 'Motor count: maximum 6 motors'],
    ['materials', 'Construction/material compliance']
  ], weightKey: 'robotA' },
  { key: 'robotB', title: 'Robot B', items: [
    ['maxDimensions', 'Robot Size'],
    ['motorCompliance', 'Motor count: maximum 6 motors'],
    ['materials', 'Construction/material compliance']
  ], weightKey: 'robotB' },
  { key: 'robotC', title: 'Robot C', items: [
    ['maxDimensions', 'Robot Size'],
    ['motorCompliance', 'Motor count: maximum 5 motors'],
    ['controller', 'Control Box compliance'],
    ['materials', 'Construction/material compliance']
  ], weightKey: 'robotC' },
  { key: 'areaE', title: 'Image Recognition Area E', items: [
    ['size', 'Image Recognition Area E Size'],
    ['materials', 'Construction/material compliance']
  ] }
];

const PLATFORM_D_ITEMS = [
  ['maxDimensions', 'Max 3 Jumbo Base Grids (30 x 60 cm each)'],
  ['motorCompliance', 'Motor count: maximum 12 motors'],
  ['materials', 'Construction/material compliance']
];

const INSPECTION_TABLE_COLUMNS = [
  { key: 'robotA', label: 'A', title: 'Robot A' },
  { key: 'robotB', label: 'B', title: 'Robot B' },
  { key: 'robotC', label: 'C', title: 'Robot C' },
  { key: 'platformD', label: 'D', title: 'Automated Platform D' },
  { key: 'areaE', label: 'E', title: 'Image Recognition Area E' }
];

const INSPECTION_TABLE_ROWS = [
  {
    label: 'Weight',
    cells: {
      robotA: { type: 'weight', weightKey: 'robotA' },
      robotB: { type: 'weight', weightKey: 'robotB' },
      robotC: { type: 'weight', weightKey: 'robotC' },
      platformD: { type: 'weight', weightKey: 'platformD' }
    }
  },
  {
    label: 'Robot Size',
    cells: {
      robotA: { path: ['sections', 'robotA', 'maxDimensions'], detail: 'Max 30 x 30 cm' },
      robotB: { path: ['sections', 'robotB', 'maxDimensions'], detail: 'Max 30 x 30 cm' },
      robotC: { path: ['sections', 'robotC', 'maxDimensions'], detail: 'Max 26 x 36 cm' },
      platformD: { path: ['platformD', 'items', 'maxDimensions'], detail: 'Max 3 base grids (30 x 60 cm each)' },
      areaE: { path: ['sections', 'areaE', 'size'], detail: 'Max 30 x 20 cm' }
    }
  },
  {
    label: 'Motor Count',
    cells: {
      robotA: { path: ['sections', 'robotA', 'motorCompliance'], detail: 'Max 6 motors' },
      robotB: { path: ['sections', 'robotB', 'motorCompliance'], detail: 'Max 6 motors' },
      robotC: { path: ['sections', 'robotC', 'motorCompliance'], detail: 'Max 5 motors' },
      platformD: { path: ['platformD', 'items', 'motorCompliance'], detail: 'Max 12 motors' }
    }
  },
  {
    label: 'Materials',
    cells: {
      robotA: { path: ['sections', 'robotA', 'materials'] },
      robotB: { path: ['sections', 'robotB', 'materials'] },
      robotC: { path: ['sections', 'robotC', 'materials'] },
      platformD: { path: ['platformD', 'items', 'materials'] },
      areaE: { path: ['sections', 'areaE', 'materials'] }
    }
  },
  {
    label: 'Control Box',
    cells: {
      robotC: { path: ['sections', 'robotC', 'controller'] }
    }
  }
];

const state = {
  user: null,
  session: null,
  assignments: [],
  competitions: [],
  categories: [],
  teams: [],
  teamScores: {},
  teamSearch: '',
  inspectionLatest: {},
  assignment: null,
  assignmentActivationInFlight: null,
  teamOpenAttempt: 0,
  teamSelectionGeneration: 0,
  teamSelectionTargetId: null,
  competition: null,
  team: null,
  scoreViewOnly: false,
  officialView: null,
  isResubmission: false,
  correctionReason: '',
  correctionBaseSubmissionId: null,
  officialEditBaseline: null,
  officialScoreReference: null,
  summaryMaximumContext: null,
  correctionEdited: false,
  inspectionTeam: null,
  inspectionPayload: null,
  inspectionHistory: [],
  inspectionStatus: 'NOT_INSPECTED',
  inspectionConfirmed: false,
  inspectionMode: 'standalone',
  inspectionSaveGeneration: 0,
  inspectionSavingGeneration: 0,
  inspectionLastSyncedGeneration: 0,
  inspectionSaveInFlight: null,
  inspectionCancelSync: null,
  inspectionSaveQueued: false,
  inspectionConfirmInFlight: false,
  inspectionLoading: false,
  inspectionLoadGeneration: 0,
  inspectionLoadPromise: null,
  inspectionLoadTeamId: null,
  revision: 0,
  draftLifecycle: null,
  saveTimer: null,
  saveInFlight: null,
  saveInFlightScope: null,
  saveQueued: false,
  m1DraftDirty: false,
  m1DraftGeneration: 0,
  localDraftSaveStatus: 'none',
  localDraftError: '',
  localDraftVersion: 0,
  localDraftSavedAt: null,
  serverDraftSyncStatus: 'none',
  serverDraftSyncError: '',
  localDraftOfficialSubmission: null,
  inspectionSaveTimer: null,
  lockTimer: null,
  modalMission: null,
  modalInput: {},
  modalM4Touched: null,
  returnToSummaryAfterPenalty: false,
  returnDashboardView: 'main',
  dashboardView: 'main',
  lottery: null,
  lotteryContext: null,
  carLotteryChecks: Array(9).fill('UNASSESSED'),
  carLotteryDraft: null,
  carLotteryRecord: null,
  carLotteryLocalError: '',
  carLotteryEditGeneration: 0,
  rawInput: {
    missions: {},
    penalties: defaultPenalties(),
    completionTimeSeconds: 0,
    totalRobotWeight: 0
  }
};

const navigationDiagnostic = NAV_DEBUG_ENABLED ? createNavigationDiagnostic() : null;

function createNavigationDiagnostic() {
  const records = [];
  let attempt = null;
  let lastObservedEvent = null;
  let closedByOwner = false;
  const panel = document.createElement('aside');
  panel.id = 'r4mNavDiagnosticPanel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Navigation diagnostic');
  panel.innerHTML = `
    <header><strong>Navigation Diagnostic</strong><div class="r4m-nav-debug-actions">
      <button type="button" data-nav-debug-action="copy">Copy Log</button>
      <button type="button" data-nav-debug-action="clear">Clear Log</button>
      <button type="button" data-nav-debug-action="close" aria-label="Close diagnostic panel">Close</button>
    </div></header>
    <dl aria-live="polite">
      <dt>Last event type</dt><dd data-nav-debug-field="event">—</dd>
      <dt>Target button</dt><dd data-nav-debug-field="button">—</dd>
      <dt>Coordinates</dt><dd data-nav-debug-field="coordinates">—</dd>
      <dt>Click received</dt><dd data-nav-debug-field="click">NO</dd>
      <dt>Handler executed</dt><dd data-nav-debug-field="handler">NO</dd>
      <dt>Requested view</dt><dd data-nav-debug-field="requested">—</dd>
      <dt>Current active view</dt><dd data-nav-debug-field="current">—</dd>
      <dt>Navigation completed</dt><dd data-nav-debug-field="complete">NO</dd>
      <dt>Event timestamp</dt><dd data-nav-debug-field="timestamp">—</dd>
      <dt>Default prevented</dt><dd data-nav-debug-field="prevented">NO</dd>
      <dt>Sidebar scrollTop</dt><dd data-nav-debug-field="scroll">0</dd>
    </dl>
    <pre data-nav-debug-log aria-label="Latest diagnostic events"></pre>
    <output data-nav-debug-status aria-live="polite"></output>`;
  document.body.append(panel);

  const field = (name) => panel.querySelector(`[data-nav-debug-field="${name}"]`);
  const currentSidebarScroll = () => document.getElementById('dashboardNavigation')?.scrollTop ?? 0;
  const eventCoordinates = (event) => {
    const touch = event.changedTouches?.[0] || event.touches?.[0];
    const x = Number.isFinite(event.clientX) ? event.clientX : touch?.clientX;
    const y = Number.isFinite(event.clientY) ? event.clientY : touch?.clientY;
    return Number.isFinite(x) && Number.isFinite(y) ? { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) } : null;
  };
  const safeEventTarget = (event) => {
    const button = event.target instanceof Element
      ? event.target.closest('#dashboardNavigation .dashboard-tabs [data-dashboard-view]')
      : null;
    return {
      element: event.target instanceof Element ? event.target.localName : 'window',
      button: button?.dataset.dashboardView || 'none'
    };
  };
  const render = () => {
    const last = lastObservedEvent || records.at(-1);
    if (last) {
      field('event').textContent = last.type;
      field('button').textContent = last.target.button;
      field('coordinates').textContent = last.coordinates ? `${last.coordinates.x}, ${last.coordinates.y}` : '—';
      field('click').textContent = last.clickReceived ? 'YES' : 'NO';
      field('handler').textContent = last.handlerExecuted ? 'YES' : 'NO';
      field('requested').textContent = last.requestedView || '—';
      field('current').textContent = last.currentView || '—';
      field('complete').textContent = last.navigationCompleted ? 'YES' : 'NO';
      field('timestamp').textContent = `${last.time.toFixed(1)} ms`;
      field('prevented').textContent = last.defaultPrevented ? 'YES' : 'NO';
      field('scroll').textContent = String(last.sidebarScrollTop);
    } else {
      for (const name of ['event', 'button', 'coordinates', 'requested', 'current', 'timestamp']) field(name).textContent = '—';
      for (const name of ['click', 'handler', 'complete', 'prevented']) field(name).textContent = 'NO';
      field('scroll').textContent = '0';
    }
    panel.querySelector('[data-nav-debug-log]').textContent = records.map((entry) =>
      `${entry.time.toFixed(1)}ms ${entry.type} target=${entry.target.element} button=${entry.target.button} xy=${entry.coordinates ? `${entry.coordinates.x},${entry.coordinates.y}` : '—'} hit=${entry.hitTest || '—'} navRects=${entry.navigationRects ? JSON.stringify(entry.navigationRects) : '—'} vv=${entry.visualViewport ? `${entry.visualViewport.width}x${entry.visualViewport.height}@${entry.visualViewport.offsetLeft},${entry.visualViewport.offsetTop}` : '—'} resolved=${entry.resolvedView || '—'} actualClick=${entry.actualClickTarget || '—'} prevented=${entry.defaultPrevented ? 'YES' : 'NO'} scrollTop=${entry.sidebarScrollTop} click=${entry.clickReceived ? 'YES' : 'NO'} handler=${entry.handlerExecuted ? 'YES' : 'NO'} requested=${entry.requestedView || '—'} current=${entry.currentView || '—'} complete=${entry.navigationCompleted ? 'YES' : 'NO'}`
    ).join('\n');
  };
  const syncLastObservedNavigationStatus = () => {
    if (!lastObservedEvent) return;
    lastObservedEvent.clickReceived = Boolean(attempt?.clickReceived);
    lastObservedEvent.handlerExecuted = Boolean(attempt?.handlerExecuted);
    lastObservedEvent.requestedView = attempt?.requestedView || lastObservedEvent.requestedView;
    lastObservedEvent.currentView = state.dashboardView || lastObservedEvent.currentView;
    lastObservedEvent.navigationCompleted = Boolean(attempt?.navigationCompleted);
  };
  const record = (type, event = null, details = {}) => {
    const target = event ? safeEventTarget(event) : { element: 'diagnostic', button: attempt?.targetButton || 'none' };
    const coordinates = event ? eventCoordinates(event) : attempt?.coordinates || null;
    const viewButton = event?.target instanceof Element
      ? event.target.closest('#dashboardNavigation .dashboard-tabs [data-dashboard-view]')
      : null;
    const navigationRects = event && ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click'].includes(type)
      ? [...document.querySelectorAll('#dashboardNavigation .dashboard-tabs [data-dashboard-view]')].map((button) => {
        const rect = button.getBoundingClientRect();
        return { view: button.dataset.dashboardView, x: Number(rect.x.toFixed(2)), y: Number(rect.y.toFixed(2)), width: Number(rect.width.toFixed(2)), height: Number(rect.height.toFixed(2)) };
      })
      : null;
    const hitTest = event && coordinates && ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click'].includes(type)
      ? document.elementFromPoint(coordinates.x, coordinates.y)?.closest?.('#dashboardNavigation .dashboard-tabs [data-dashboard-view]')?.dataset.dashboardView || 'none'
      : null;
    if (['pointerdown', 'touchstart'].includes(type) && viewButton) {
      attempt = {
        targetButton: viewButton.dataset.dashboardView,
        coordinates,
        clickReceived: false,
        handlerExecuted: false,
        requestedView: null,
        navigationCompleted: false
      };
    }
    if (type === 'click' && viewButton) {
      if (attempt?.targetButton !== viewButton.dataset.dashboardView) {
        attempt = {
          targetButton: viewButton.dataset.dashboardView,
          coordinates,
          clickReceived: true,
          handlerExecuted: false,
          requestedView: null,
          navigationCompleted: false
        };
      } else {
        attempt.clickReceived = true;
        attempt.coordinates = coordinates || attempt.coordinates;
      }
    }
    const entry = {
      time: performance.now(),
      type,
      target,
      coordinates,
      hitTest,
      navigationRects,
      visualViewport: event && window.visualViewport ? { width: Number(window.visualViewport.width.toFixed(2)), height: Number(window.visualViewport.height.toFixed(2)), offsetLeft: Number(window.visualViewport.offsetLeft.toFixed(2)), offsetTop: Number(window.visualViewport.offsetTop.toFixed(2)) } : null,
      pointerType: event && 'pointerType' in event ? event.pointerType : null,
      actualClickTarget: details.actualClickTarget || null,
      resolvedView: details.resolvedView || null,
      defaultPrevented: Boolean(event?.defaultPrevented),
      sidebarScrollTop: currentSidebarScroll(),
      clickReceived: Boolean(attempt?.clickReceived),
      handlerExecuted: Boolean(attempt?.handlerExecuted),
      requestedView: details.requestedView || attempt?.requestedView || null,
      currentView: details.currentView || state.dashboardView || null,
      navigationCompleted: Boolean(details.navigationCompleted ?? attempt?.navigationCompleted)
    };
    records.push(entry);
    if (event || type === 'javascript-error' || type === 'unhandled-rejection') lastObservedEvent = entry;
    if (records.length > 30) records.splice(0, records.length - 30);
    render();
    return entry;
  };

  let movementLoggedForAttempt = false;
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click', 'focus', 'blur']) {
    document.addEventListener(type, (event) => {
      if (['pointerdown', 'touchstart'].includes(type)) movementLoggedForAttempt = false;
      const entry = record(type, event);
      queueMicrotask(() => {
        entry.defaultPrevented = event.defaultPrevented;
        syncLastObservedNavigationStatus();
        render();
      });
    }, { capture: true, passive: true });
  }
  for (const type of ['pointermove', 'touchmove']) {
    document.addEventListener(type, (event) => {
      if (movementLoggedForAttempt || !attempt?.targetButton) return;
      const coordinates = eventCoordinates(event);
      if (!coordinates || !attempt.coordinates) return;
      if (Math.hypot(coordinates.x - attempt.coordinates.x, coordinates.y - attempt.coordinates.y) < 8) return;
      movementLoggedForAttempt = true;
      record(type, event, { movedFrom: attempt.coordinates });
    }, { capture: true, passive: true });
  }
  window.addEventListener('error', () => record('javascript-error', null), { capture: true });
  window.addEventListener('unhandledrejection', () => record('unhandled-rejection', null), { capture: true });
  panel.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-nav-debug-action]')?.dataset.navDebugAction;
    if (action === 'close') {
      closedByOwner = true;
      panel.hidden = true;
      return;
    }
    if (action === 'clear') {
      records.length = 0;
      attempt = null;
      lastObservedEvent = null;
      panel.querySelector('[data-nav-debug-status]').textContent = 'Log cleared.';
      render();
      return;
    }
    if (action === 'copy') {
      const log = JSON.stringify(records, null, 2);
      try {
        await navigator.clipboard.writeText(log);
      } catch {
        const textarea = document.createElement('textarea');
        textarea.value = log;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.append(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      }
      panel.querySelector('[data-nav-debug-status]').textContent = 'Log copied to clipboard.';
    }
  });
  render();
  return {
    record,
    setDashboardVisible(visible) {
      panel.hidden = !visible || closedByOwner;
    },
    handlerEntry(view) {
      if (attempt) {
        attempt.handlerExecuted = true;
        attempt.requestedView = view;
      }
      record('handler-entry', null, { requestedView: view });
      syncLastObservedNavigationStatus();
      render();
    },
    viewUpdate(view) {
      if (attempt?.requestedView) attempt.navigationCompleted = attempt.requestedView === view;
      record('view-state-update', null, { requestedView: attempt?.requestedView, currentView: view });
      syncLastObservedNavigationStatus();
      render();
    },
    renderComplete(view) {
      if (attempt?.requestedView) attempt.navigationCompleted = attempt.requestedView === view;
      record('render-complete', null, { requestedView: attempt?.requestedView, currentView: view, navigationCompleted: attempt?.navigationCompleted });
      syncLastObservedNavigationStatus();
      render();
    },
    retargetedClick(actualView, resolvedView) {
      record('click-retarget-corrected', null, { requestedView: resolvedView, currentView: state.dashboardView, actualClickTarget: actualView, resolvedView });
      syncLastObservedNavigationStatus();
      render();
    },
    ignoredGestureClick(actualView, originView) {
      record('click-gesture-ignored', null, { actualClickTarget: actualView, resolvedView: originView, currentView: state.dashboardView });
      syncLastObservedNavigationStatus();
      render();
    }
  };
}

function defaultPenalties() {
  return {
    platformExtensionCount: 0,
    unauthorizedRobotHandlingViolations: 0,
    fieldDamageCount: 0,
    accessRestriction: false,
    interference: false,
    propertyViolation: false
  };
}

async function api(path, options = {}) {
  const revision = competitionSettings().inspectionRevision || 0;
  const headers = state.competition ? { 'x-r4m-competition-id': state.competition.id, 'x-r4m-inspection-revision': String(revision), 'x-r4m-judge-x-revision': String(competitionSettings().judgeXRevision || 0), ...(options.headers || {}) } : options.headers;
  return resetClient.request(path, { ...options, headers }, rawApi);
}

async function rawApi(path,options={}) { return practiceRequest(path,options); }

// Only bootstrap reads have a deadline. Scoring/submission transport is unchanged.
let initializationInFlight = null;
let loginInFlight = false;
async function initializationRequest(path, stage, options = {}, transport = api) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await transport(path, { ...options, signal: controller.signal });
  } catch (cause) {
    const error = controller.signal.aborted ? new Error('REQUEST_TIMEOUT') : cause;
    error.initializationStage = stage;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function showInitializationLoading(message = 'Loading judge assignment...') {
  show('initializing');
  $('initializationStatus').textContent = message;
  $('initializationError').hidden = true;
  $('initializationRetry').hidden = true;
  $('initializationRetry').disabled = true;
}

function showInitializationFailure(error) {
  show('initializing');
  $('initializationStatus').textContent = error.initializationStage === 'Sign-in confirmation'
    ? 'Sign-in could not be confirmed.' : 'Judge assignment is not ready.';
  const stage = error.initializationStage || 'Judge assignment';
  const detail = error.message === 'REQUEST_TIMEOUT' ? 'The request timed out.' : error.message;
  $('initializationError').textContent = `${stage} could not be loaded. ${detail || 'Check your connection and retry.'}`;
  $('initializationError').hidden = false;
  $('initializationRetry').hidden = false;
  $('initializationRetry').disabled = false;
}

function isMissingSession(error) {
  return error.status === 401 || error.message === 'UNAUTHENTICATED';
}

function submissionErrorMessage(error) {
  const messages = {
    INVALID_COMPLETION_TIME: 'Enter a valid completion time (MM:SS:HH), review the score and sign again.',
    INVALID_COMPETITION_TIME: 'Enter a valid completion time (MM:SS:HH), review the score and sign again.',
    R4M_PREPARE_ACTIVE: 'The previous attempt is still active. Keep this draft and ask Admin to verify it.',
    R4M_PREPARE_ALREADY_ACCEPTED: 'The server already accepted the previous attempt. Keep this draft and ask Admin to verify its result.',
    R4M_PREPARE_CANCEL_STALE: 'The team state changed. Keep this draft and reopen the team before recovery.',
    R4M_PREPARE_CANCEL_UNRESOLVED: 'Cancellation is not verified. Your draft is kept. Press Submit to verify the same attempt; no new score has been sent.',
    R4M_PREPARE_CANCELLED: 'The previous attempt was cancelled. Your draft is kept. Press Submit to start a new attempt.',
    LOCK_HELD: 'Another Judge session holds this team. Your draft and signature are kept. Reopen the team when it is available.',
    LOCK_NOT_OWNED: 'The scoring lock expired. Your draft and signature are kept. Reopen the team and retry recovery.',
    R4M_LOCK_NOT_OWNED: 'The scoring lock expired. Your draft and signature are kept. Reopen the team and retry recovery.',
    R4M_RECOVERY_SCOPE_CHANGED: 'The team or authorization changed. Your draft is kept. Reopen the team before recovery.',
    R4M_INSPECTION_CONFIGURATION_STALE: 'Inspection settings changed. Your draft is kept. Return Home and reopen the team.',
    R4M_INSPECTION_NOT_REQUIRED: 'Inspection is not required for this competition. Return Home and reopen the team.',
    R4M_MEASUREMENT_PROVENANCE_REQUIRED: 'The server must be restarted by its owner before measurement details can be omitted.',
    R4M_CAR_LOTTERY_OUTCOME_REQUIRED: 'Unselected Car Lottery cars count as Fail. Mark only passing cars and keep M2 within the number of passed cars.',
    R4M_CAR_LOTTERY_OUTCOME_EVIDENCE_REQUIRED: 'Car Lottery outcomes are unavailable. Unselected cars count as Fail; review the Pass selections and retry.',
    R4M_MISSION_EVIDENCE_INCOMPLETE: 'Mission score data is incomplete. Review the current mission values and try again.',
    R4M_M2_RANDOMIZATION_NOT_AUTHORITATIVE: 'Car Lottery is unavailable. Return to Team List and reopen, or ask Admin/Printer to check the draw.',
    R4M_M2_SELECTION_EXCEEDS_PASSED_CARS: 'M2 selects more cars than passed Car Lottery. Correct the selection and try again.',
    R4M_MEASUREMENT_DISPLAY_VALUE_MISMATCH: 'The measured timer value does not match the displayed completion time. Review both values before submitting.',
    R4M_ASSIGNED_JUDGE_COMPLETION_TIME_REQUIRED: 'Completion time evidence is missing or stale. Re-enter the actual time and timer details in Score Summary.',
    R4M_ASSIGNED_JUDGE_WEIGHT_REQUIRED: 'Total weight evidence is missing or stale. Re-enter the actual weight and scale details in Score Summary.',
    R4M_COMPLETION_TIME_EVIDENCE_STALE: 'The timer evidence changed after run confirmation. Review the displayed time and confirm the run again.',
    R4M_TOTAL_WEIGHT_EVIDENCE_STALE: 'The weight evidence changed after run confirmation. Review the displayed weight and confirm the run again.',
    R4M_COMPLETION_TIME_PROVENANCE_INVALID: 'The timer evidence source or resolution is invalid. Re-enter the actual timer details.',
    R4M_TOTAL_WEIGHT_PROVENANCE_INVALID: 'The scale evidence source or unit is invalid. Re-enter the actual scale details.',
    R4M_ADV_M3_AGGREGATE_INPUT_MISMATCH: 'M3 evidence differs from the displayed M3 inputs. Review M3 and reopen Score Summary.',
    R4M_ADV_RUN_CONFIRMATION_REQUIRED_FOR_M3: 'The current run evidence is not confirmed. Review the team evidence and retry.',
    R4M_AUTHORITATIVE_EVIDENCE_STALE: 'Authoritative evidence is stale. Review the listed evidence and retry; no score was submitted.'
  };
  if (error?.message === 'R4M_SUBMISSION_OUTCOME_UNRESOLVED') {
    return 'The previous submission outcome is unresolved. Keep this draft and ask Admin to check the result before submitting changes.';
  }
  return messages[error?.message] || error?.message || 'Submission failed. No score was submitted.';
}

function markLoggedOut() {
  try {
    localStorage.setItem(LOGGED_OUT_KEY, '1');
  } catch {}
}

function clearLoggedOut() {
  try {
    localStorage.removeItem(LOGGED_OUT_KEY);
  } catch {}
}

function isLoggedOut() {
  try {
    return localStorage.getItem(LOGGED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

function expireSessionCookie() {}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), ms))
  ]);
}

function inspectionLocalKey(teamId) {
  return `${INSPECTION_LOCAL_PREFIX}${resetClient.namespace()}:${teamId}`;
}

function rememberInspectionTeam(team) {
  if (!team) return;
  try {
    localStorage.setItem(`${INSPECTION_RESUME_KEY}:${resetClient.namespace()}`, JSON.stringify({
      competitionId: team.competitionId,
      teamId: team.id,
      savedAt: Date.now()
    }));
  } catch {}
}

function forgetInspectionTeam() {
  try {
    localStorage.removeItem(`${INSPECTION_RESUME_KEY}:${resetClient.namespace()}`);
  } catch {}
}

function readInspectionResume() {
  try {
    const data = JSON.parse(localStorage.getItem(`${INSPECTION_RESUME_KEY}:${resetClient.namespace()}`) || 'null');
    if (!data?.teamId || !data?.competitionId) return null;
    if (Date.now() - Number(data.savedAt || 0) > 12 * 60 * 60 * 1000) {
      forgetInspectionTeam();
      return null;
    }
    return data;
  } catch {
    forgetInspectionTeam();
    return null;
  }
}

function storeInspectionLocal({ serverSyncedAt = null } = {}) {
  if (!state.inspectionTeam || !state.inspectionPayload) return false;
  try {
    localStorage.setItem(inspectionLocalKey(state.inspectionTeam.id), JSON.stringify({
      payload: state.inspectionPayload,
      savedAt: Date.now(),
      serverSyncedAt
    }));
    if (state.inspectionMode === 'standalone') rememberInspectionTeam(state.inspectionTeam);
    return true;
  } catch {
    return false;
  }
}

function readInspectionLocal(teamId) {
  try {
    const data = JSON.parse(localStorage.getItem(inspectionLocalKey(teamId)) || 'null');
    return data?.payload ? data : null;
  } catch {
    removeInspectionLocal(teamId);
    return null;
  }
}

function removeInspectionLocal(teamId) {
  try {
    localStorage.removeItem(inspectionLocalKey(teamId));
  } catch {}
}

function show(page) {
  $('initializationPage').hidden = page !== 'initializing';
  $('loginPage').hidden = page !== 'login';
  $('teamPage').hidden = page !== 'teams';
  $('scoringPage').hidden = page !== 'score';
  $('officialResultPage').hidden = page !== 'official';
  navigationDiagnostic?.setDashboardVisible(page === 'score');
  $('inspectionPage').hidden = page !== 'inspection';
  document.documentElement.classList.toggle('score-scroll-lock', page === 'score');
  document.body.classList.toggle('score-scroll-lock', page === 'score');
  if (page !== 'score' && page !== 'inspection') applyTeamTone(null);
  if (page !== 'score') closeSideDrawers();
  if (page === 'score') {
    showDashboardView(state.dashboardView || 'main');
  }
}

function dashboardPopupBackgroundState(isOpen) {
  document.querySelectorAll('#scoringPage > .dashboard-header, #scoringPage > .score-header, #scoringPage > .score-toolbar, #dashboardNavigation')
    .forEach((element) => {
      element.inert = isOpen;
      if (isOpen) element.setAttribute('aria-hidden', 'true');
      else element.removeAttribute('aria-hidden');
    });
}

function showDashboardView(view) {
  const validViews = ['main', 'lottery', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'inspection', 'violation50', 'violation5', 'summary'];
  renderInspectionAvailability();
  renderJudgeXAvailability();
  const nextView = validViews.includes(view) && (view !== 'inspection' || inspectionEnabled()) ? view : 'main';
  if (state.dashboardView === 'violation5' && nextView !== 'violation5') {
    state.returnToSummaryAfterPenalty = false;
    state.returnDashboardView = 'main';
  }
  state.dashboardView = nextView;
  const missionView = /^m(?:[2-9]|10|11)$/.test(state.dashboardView);
  const popupFooter = $('dashboardMissionPopupFooter');
  const dashboardContent = $('dashboardContent');
  const scoringPage = $('scoringPage');
  popupFooter.hidden = !missionView;
  dashboardContent.classList.toggle('dashboard-mission-popup', missionView);
  if (missionView) {
    dashboardContent.setAttribute('role', 'dialog');
    dashboardContent.setAttribute('aria-modal', 'true');
    dashboardContent.setAttribute('aria-label', `Mission ${state.dashboardView.slice(1)} scoring`);
  } else {
    dashboardContent.removeAttribute('role');
    dashboardContent.removeAttribute('aria-modal');
    dashboardContent.removeAttribute('aria-label');
  }
  scoringPage.classList.toggle('dashboard-mission-popup-open', missionView);
  dashboardPopupBackgroundState(missionView);
  document.querySelectorAll('[data-dashboard-panel]').forEach((panel) => {
    const active = panel.dataset.dashboardPanel === state.dashboardView;
    panel.hidden = !active;
    panel.classList.toggle('active', active);
  });
  syncDashboardNavigationActiveState();
  navigationDiagnostic?.viewUpdate(state.dashboardView);
  if (state.dashboardView === 'lottery') renderCarLottery();
  if (state.dashboardView === 'm2') renderM2Dashboard();
  if (state.dashboardView === 'm3') renderM3Dashboard();
  if (state.dashboardView === 'm4') renderM4Dashboard();
  if (state.dashboardView === 'm5') renderM5Dashboard();
  if (state.dashboardView === 'm6') renderM6Dashboard();
  if (state.dashboardView === 'm7') renderM7Dashboard();
  if (state.dashboardView === 'm8') renderM8Dashboard();
  if (state.dashboardView === 'm9') renderM9Dashboard();
  if (state.dashboardView === 'm10') renderM10Dashboard();
  if (state.dashboardView === 'm11') renderM11Dashboard();
  if (state.dashboardView === 'inspection') renderDashboardInspection();
  if (state.dashboardView === 'violation50') renderViolation50View();
  if (state.dashboardView === 'summary') {
    renderDashboardSummaryView();
    renderSummary();
    setSummaryOpen(true);
  } else {
    setSummaryOpen(false);
  }
  renderReviewGuidance();
  navigationDiagnostic?.renderComplete(state.dashboardView);
}

function syncDashboardNavigationActiveState() {
  document.querySelectorAll('[data-dashboard-view]').forEach((button) => {
    const active = button.dataset.dashboardView === state.dashboardView
      && !(button.dataset.dashboardView === 'main' && state.modalMission !== null);
    button.classList.toggle('active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  const penaltiesShortcut = document.querySelector('#dashboardNavigation .dashboard-penalty-label');
  const penaltiesActive = state.dashboardView === 'violation5';
  penaltiesShortcut?.classList.toggle('active', penaltiesActive);
  penaltiesShortcut?.setAttribute('aria-current', penaltiesActive ? 'page' : 'false');
}

function renderCarLottery() {
  const view = $('dashboardLotteryView');
  if (!state.team) return;
  const order = m2RandomOrder(state.team);
  const drawId = carLotteryDrawId(state.team);
  if (state.lottery?.error || !drawId || order.length !== 9) {
    view.innerHTML = '<p class="missing-lottery" role="alert">Car Lottery is unavailable. Return to Team List and reopen. If it persists, ask Admin/Printer to check the draw.</p>';
    return;
  }
  const grid = document.createElement('div');
  grid.className = 'car-lottery-grid';
  grid.setAttribute('aria-label', 'Car Lottery — nine vehicle checks');
  const carImages = {
    red: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-redcar.png',
    green: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-greencar.png',
    blue: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M2-bluecar.png'
  };
  state.carLotteryChecks = normalizeCarLotteryAssessment(state.carLotteryChecks);
  state.carLotteryChecks.forEach((status, index) => {
    const card = document.createElement('section');
    card.className = 'lottery-car-card';
    card.dataset.carPosition = String(index + 1);
    card.dataset.carState = status ? status.toLowerCase() : 'unselected';

    const image = document.createElement('img');
    const color = order[index].toLowerCase();
    image.src = carImages[color];
    image.alt = `${color} car ${index + 1}`;
    card.setAttribute('aria-label', `Car ${index + 1}, ${color}${status ? `, ${status}` : ', not inspected'}`);

    const number = document.createElement('span');
    number.className = 'lottery-car-position';
    number.textContent = String(index + 1);

    const actions = document.createElement('div');
    actions.className = 'lottery-car-actions';
    for (const check of ['PASS', 'FAIL']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = check === 'PASS' ? 'lottery-pass-button' : 'lottery-fail-button';
      button.textContent = check === 'PASS' ? 'Pass' : 'Fail';
      button.dataset.carCheck = check;
      button.dataset.carIndex = String(index);
      const selected = status === check;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = state.scoreViewOnly || Boolean(state.lottery?.error) || Boolean(state.carLotteryLocalError);
      if (state.carLotteryLocalError) button.title = state.carLotteryLocalError;
      actions.append(button);
    }
    card.append(number, image, actions);
    grid.append(card);
  });
  view.replaceChildren(grid);
  const passed = countPassedCars();
  grid.setAttribute('aria-label', `Car Lottery — ${passed} of 9 cars passed`);
}

function normalizeCarLotteryChecks(value) {
  // Official evidence retains the existing binary contract: unassessed cars count as Fail.
  return Array.from({ length: 9 }, (_, index) => ['PASS', 'FAIL'].includes(value?.[index]) ? value[index] : 'FAIL');
}

function restoreCarLotteryLocalDraft(submission) {
  state.carLotteryDraft = null;
  state.carLotteryRecord = null;
  state.carLotteryLocalError = '';
  state.carLotteryChecks = Array(9).fill('UNASSESSED');
  try {
    const identity = carLotteryDraftIdentity({ competition: state.competition, team: state.team,
      judgeId: state.user.id, sessionId: state.session.id, resetIdentity: resetClient.identity,
      lottery: state.lottery, context: state.lotteryContext, teamResult: state.teamScores?.[state.team.id],
      submissionId: submission?.submissionId });
    const store = new CarLotteryLocalDraft(localStorage, identity);
    const saved = store.read();
    const official = state.officialEditBaseline;
    let record = official ? officialBaselineAssessment(saved, official.carLotteryChecks, m2Input(), state.resumedCarLotteryReview) : saved || initialCarLotteryAssessment(m2Input());
    if (!official && !saved && record.reviewKeys.length) record = store.write(record);
    state.carLotteryDraft = store;
    state.carLotteryRecord = record;
    state.carLotteryChecks = [...record.checks];
    // Pending color invalidations survive even if a delayed server draft is selected on re-entry.
    const input = m2Input();
    if (record.invalidatedKeys.some(key => input[key] > 0)) {
      for (const key of record.invalidatedKeys) input[key] = 0;
      state.rawInput.missions.M2 = { ...input, ...CALCULATORS.M2(input) };
      invalidateSignatureAcknowledgement();
      persistLocalScoringDraft();
    }
  } catch (error) {
    if (error.kind === 'correction') throw error;
    state.carLotteryLocalError = 'Car Lottery local save is unavailable. Keep this page open and reopen the team when storage and its Run are available.';
    state.localDraftError = error.message;
  }
}

function changeLocalCarLotteryAssessment(index, check) {
  if (!state.team || state.scoreViewOnly || state.carLotteryLocalError) return;
  try {
    if (!state.carLotteryDraft || !state.carLotteryRecord) throw new Error('CAR_LOTTERY_LOCAL_SCOPE_UNAVAILABLE');
    const changed = changeCarLotteryAssessment(state.carLotteryRecord, index, check, m2Input(), m2RandomOrder(state.team));
    if (!changed) return;
    state.correctionEdited = true;
    // Commit the local assessment before navigation or any asynchronous work can run.
    const record = state.carLotteryDraft.write(changed.record);
    state.carLotteryRecord = record;
    state.carLotteryChecks = [...record.checks];
    // Keep the last confirmed M2 values and score unchanged while review is pending.
    state.carLotteryEditGeneration = (state.carLotteryEditGeneration || 0) + 1;
    clearTimeout(state.saveTimer);
    state.saveQueued = false;
    invalidateSignatureAcknowledgement();
    // This is deliberately local-only. Main scoring still uses its existing server draft lifecycle.
    persistLocalScoringDraft();
    renderScoring();
  } catch (error) {
    state.carLotteryLocalError = 'Car Lottery could not be saved on this device. Reopen the team before continuing; previous saved selections are retained.';
    alert(state.carLotteryLocalError);
    renderScoring();
  }
}

function reassessLocalM2Count(key, value = m2Input()[key]) {
  if (!state.carLotteryRecord) return false;
  try {
    state.carLotteryRecord = state.carLotteryDraft.write(confirmCarLotteryCount(state.carLotteryRecord, key, value, m2Input(), m2RandomOrder(state.team)));
    return true;
  } catch (error) {
    state.carLotteryLocalError = 'The M2 recheck could not be saved locally. Reopen the team before continuing.';
    alert(state.carLotteryLocalError);
    updateDashboardSubmitState();
    return false;
  }
}

function m2RandomOrder(team) {
  const fixed = team?.id === state.team?.id && state.lottery?.mode === 'FIXED';
  const metadata = team?.metadata && typeof team.metadata === 'object' ? team.metadata : {};
  // A Fixed draw must never fall back to legacy per-team metadata.
  const source = fixed ? state.lottery.draw?.slotOrder : metadata.r4mMission2Order;
  const order = Array.isArray(source)
    ? source.map((item) => String(item || '').trim().toUpperCase())
    : [];
  const colors = ['RED', 'GREEN', 'BLUE'];
  const valid = order.length === 9
    && order.every((color) => colors.includes(color))
    && colors.every((color) => order.filter((item) => item === color).length === 3);
  return valid ? order : [];
}

function carLotteryDrawId(team = state.team) {
  if (state.lottery?.error && team?.id === state.team?.id) return null;
  if (team?.id === state.team?.id && state.lottery?.mode === 'FIXED') {
    const id = String(state.lottery.draw?.randomId || '').trim();
    return id && m2RandomOrder(team).length === 9 ? id : null;
  }
  const metadata = team?.metadata && typeof team.metadata === 'object' ? team.metadata : {};
  const id = String(metadata.r4mMission2RandomId || '').trim();
  return id && m2RandomOrder(team).length === 9 ? id : null;
}

function countPassedCars() {
  if (!carLotteryDrawId()) return 0;
  return normalizeCarLotteryChecks(state.carLotteryChecks).filter((status) => status === 'PASS').length;
}

function selectedM2Cars(input = m2Input()) {
  return Object.values(input).reduce((sum, value) => sum + value, 0);
}

function m2Input() {
  return Object.fromEntries(M2_CATEGORIES.map((category) => {
    const value = Number(state.rawInput.missions.M2?.[category.key] ?? 0);
    return [category.key, Number.isInteger(value) && value >= 0 && value <= category.max ? value : 0];
  }));
}

function renderReviewGuidance() {
  const guidance = $('m2ReviewGuidance');
  if (!guidance) return;
  const items = pendingM2Reviews(state.carLotteryRecord, m2Input(), m2RandomOrder(state.team));
  guidance.hidden = !state.team || state.scoreViewOnly || !items.length || !['main', 'lottery', 'summary'].includes(state.dashboardView);
  $('m2ReviewDetails').textContent = items.length
    ? `M2 · NEEDS_REVIEW — ${items.map(item => `${item.label}: previous ${item.previous} · eligible PASS ${item.eligible}`).join('; ')}` : '';
  $('reviewM2Button').disabled = Boolean(state.lottery?.error || state.carLotteryLocalError);
}

function openM2Review() {
  if (!state.team || state.scoreViewOnly || state.lottery?.error || state.carLotteryLocalError) return;
  const items = pendingM2Reviews(state.carLotteryRecord, m2Input(), m2RandomOrder(state.team));
  if (!items.length) return;
  closeModal();
  showDashboardView('m2');
  const group = $('dashboardM2View').querySelector(`[data-m2-group="${items[0].key}"]`);
  group?.focus({ preventScroll: true });
  group?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function renderM2Dashboard() {
  const view = $('dashboardM2View');
  if (!state.team) return;
  const input = m2Input();
  const availableCars = countPassedCars();
  let result;
  try {
    result = CALCULATORS.M2(input);
  } catch (error) {
    view.innerHTML = `<p class="missing-lottery" role="status">Mission 2 draft is invalid: ${escapeHtml(error.message)}</p>`;
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'm2-dashboard-grid';
  grid.setAttribute('aria-label', 'Mission 2 AI Smart Parking scoring groups');
  const heading = document.createElement('header');
  heading.className = 'm2-dashboard-heading';
  const total = Object.values(input).reduce((sum, value) => sum + value, 0);
  const overAvailable = total > availableCars;
  heading.innerHTML = `<strong>Mission 2: AI Smart Parking · Passed ${availableCars}/9</strong><strong>${result.finalScore}/${MISSION_MAX.M2} P</strong>`;
  const reviewKeys = state.carLotteryRecord?.reviewKeys || [];
  const reviews = pendingM2Reviews(state.carLotteryRecord, input, m2RandomOrder(state.team));
  if (total > availableCars || reviewKeys.length) {
    const warning = document.createElement('p');
    warning.className = 'm2-availability-conflict';
    warning.setAttribute('role', 'alert');
    warning.textContent = [
      total > availableCars ? `M2 has ${total} selected cars but only ${availableCars} Pass. Reduce the selection before submitting.` : '',
      reviewKeys.length ? `Car Lottery changed. Reassess ${M2_CATEGORIES.filter(item => reviewKeys.includes(item.key)).map(item => item.label).join(', ')}: choose these counts again before submitting.` : ''
    ].filter(Boolean).join(' ');
    if (reviewKeys.length) {
      const instruction = document.createElement('span');
      instruction.className = 'm2-review-instruction';
      instruction.textContent = 'Select a count to confirm again, or return to Car Lottery to correct PASS/FAIL.';
      warning.append(instruction);
    }
    heading.append(warning);
  }
  M2_CATEGORIES.forEach((category, index) => {
    const card = document.createElement('section');
    card.className = `m2-dashboard-group ${index < 2 ? 'm2-dashboard-group-large' : 'm2-dashboard-group-small'}`;
    card.dataset.m2Group = category.key;
    const review = reviews.find(item => item.key === category.key);
    card.classList.toggle('needs-review', Boolean(review));
    if (review) {
      card.tabIndex = -1;
      card.setAttribute('aria-label', `M2 ${review.label} NEEDS_REVIEW. Previously confirmed ${review.previous}; eligible PASS ${review.eligible}`);
    }
    const image = document.createElement('img');
    image.className = 'm2-dashboard-image';
    image.src = category.areaSrc;
    image.alt = `${category.label}, ${category.itemLabel}`;
    const groupHeading = document.createElement('div');
    groupHeading.className = 'm2-dashboard-group-heading';
    groupHeading.innerHTML = `<strong>${escapeHtml(category.label)}</strong><span>${escapeHtml(category.itemLabel)}</span>`;
    const choices = document.createElement('div');
    choices.className = `m2-dashboard-choices ${category.max === 9 ? 'm2-dashboard-choices-wide' : 'm2-dashboard-choices-compact'}`;
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', `${category.label} count`);
    const otherSelected = total - input[category.key];
    for (let value = 0; value <= category.max; value += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'm2-dashboard-choice';
      button.textContent = String(value);
      button.dataset.m2Choice = category.key;
      button.dataset.m2Value = String(value);
      const selected = value === input[category.key] && !reviewKeys.includes(category.key);
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      const colorLimit = colorPassLimit(category.key, m2RandomOrder(state.team), state.carLotteryChecks);
      button.disabled = state.scoreViewOnly || (value > colorLimit && value >= input[category.key]) || (overAvailable
        ? value > input[category.key]
        : !selected && otherSelected + value > availableCars);
      choices.append(button);
    }
    const score = document.createElement('div');
    score.className = 'm2-dashboard-group-score';
    score.dataset.m2GroupScore = category.key;
    score.textContent = reviewKeys.includes(category.key)
      ? `NEEDS_REVIEW · Previously confirmed: ${review?.previous ?? input[category.key]} · Eligible PASS: ${review?.eligible ?? availableCars} · Select a count to confirm`
      : `${input[category.key]} selected · ${result[category.key.replace(/Count$/, 'Score')]} P`;
    card.append(image, groupHeading, choices, score);
    grid.append(card);
  });
  view.replaceChildren(heading, grid);
}

function m3Input() {
  const saved = state.rawInput.missions.M3 || {};
  return Object.fromEntries(['ambulances', 'firstFloorPatients', 'secondFloorPatients'].map((key) => {
    return [key, Object.hasOwn(saved, key) ? saved[key] : 0];
  }));
}

function m3ChoiceDisabled(key, value, input = m3Input()) {
  if (state.scoreViewOnly) return true;
  if (key === 'ambulances') return false;
  const otherKey = key === 'firstFloorPatients' ? 'secondFloorPatients' : 'firstFloorPatients';
  const selected = Number(input[key]);
  const other = Number(input[otherKey]);
  if (![selected, other].every(number => Number.isInteger(number) && number >= 0 && number <= 4)) return false;
  if (selected + other > 4) return value > selected;
  return value > 4 - other;
}

function m3SelectedItemsText(result, emptyState = '—') {
  const selectedItems = Array.isArray(result?.selectedItems)
    ? result.selectedItems
    : result?.selectedItem ? [result.selectedItem] : [];
  if (selectedItems.length === 0) return emptyState;
  const itemNumbers = selectedItems.map(item => item.item);
  return `${itemNumbers.length === 1 ? 'Item' : 'Items'} ${itemNumbers.join(' + ')}`;
}

function renderM3Dashboard() {
  const view = $('dashboardM3View');
  if (!state.team) return;
  const input = m3Input();
  const validation = m3DraftValidation(input);
  const result = validation.result;
  const heading = document.createElement('header');
  heading.className = 'm3-dashboard-heading';
  const title = document.createElement('strong');
  title.textContent = 'Mission 3: Ambulances & Patients';
  const outcome = document.createElement('div');
  outcome.className = 'm3-dashboard-header-outcome';
  const itemLabel = document.createElement('span');
  itemLabel.className = 'm3-dashboard-header-item';
  const scoreLabel = document.createElement('strong');
  scoreLabel.className = 'm3-dashboard-header-score';
  if (result) {
    itemLabel.textContent = m3SelectedItemsText(result);
    scoreLabel.textContent = `${result.finalScore}/${MISSION_MAX.M3} P`;
  } else {
    scoreLabel.textContent = `Conflict /${MISSION_MAX.M3} P`;
  }
  outcome.append(itemLabel, scoreLabel);
  heading.append(title, outcome);
  if (!validation.valid) {
    const warning = document.createElement('p');
    warning.className = 'm3-patient-conflict';
    warning.id = 'm3PatientConflict';
    warning.setAttribute('role', 'alert');
    const first = Number(input.firstFloorPatients);
    const second = Number(input.secondFloorPatients);
    warning.textContent = Number.isInteger(first) && Number.isInteger(second) && first + second > 4
      ? `Patient count conflict: First Floor ${first} + Second Floor ${second} = ${first + second}; maximum is 4. Reduce a selected value. Existing draft values are preserved.`
      : `Mission 3 draft is invalid (${validation.error?.message || 'invalid input'}). Choose integer values from 0 to 4. Existing draft values are preserved.`;
    heading.append(warning);
  }

  const grid = document.createElement('div');
  grid.className = 'm3-dashboard-grid';
  grid.setAttribute('aria-label', 'Mission 3 scoring groups');
  const groups = [
    { key: 'ambulances', label: 'Ambulances', image: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-ambulances-First-floor.png', object: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-ambulances.png', alt: 'Ambulances' },
    { key: 'firstFloorPatients', label: 'Patients on First Floor', image: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient-First-floor.png', object: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient.png', alt: 'First floor patient area' },
    { key: 'secondFloorPatients', label: 'Patients on Second Floor', image: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient-Second-floor.png', object: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient.png', alt: 'Second floor patient area' }
  ];

  groups.forEach((group) => {
    const card = document.createElement('section');
    card.className = 'm3-dashboard-group';
    card.dataset.m3Group = group.key;
    const title = document.createElement('h3');
    title.textContent = group.label;
    const stage = document.createElement('div');
    stage.className = 'm3-dashboard-image-stage';
    const scene = document.createElement('img');
    scene.className = 'm3-dashboard-scene';
    scene.src = group.image;
    scene.alt = group.alt;
    const object = document.createElement('img');
    object.className = 'm3-dashboard-object';
    object.src = group.object;
    object.alt = group.key === 'ambulances' ? 'Ambulance model' : 'Patient model';
    stage.append(scene, object);

    const choices = document.createElement('div');
    choices.className = 'm3-dashboard-choices';
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', `${group.label} count`);
    choices.setAttribute('aria-invalid', String(!validation.valid));
    if (!validation.valid) choices.setAttribute('aria-describedby', 'm3PatientConflict');
    for (let value = 0; value <= 4; value += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'm3-dashboard-choice';
      button.textContent = String(value);
      button.dataset.m3Choice = group.key;
      button.dataset.m3Value = String(value);
      const selectedValue = Number(input[group.key]);
      const selected = input[group.key] != null && Number.isInteger(selectedValue) && value === selectedValue;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = m3ChoiceDisabled(group.key, value, input);
      choices.append(button);
    }

    const score = document.createElement('p');
    score.className = 'm3-dashboard-group-score';
    score.dataset.m3GroupScore = group.key;
    score.setAttribute('aria-hidden', 'true');
    card.append(title, stage, choices, score);
    grid.append(card);
  });
  view.replaceChildren(heading, grid);
}

const M4_PASSENGER_KEYS = [
  'vehicle1BlackPassengers', 'vehicle1WhitePassengers',
  'vehicle2BlackPassengers', 'vehicle2WhitePassengers'
];

function m4DraftValidation(input = state.rawInput.missions?.M4) {
  if (!input) {
    return {
      valid: true,
      result: CALCULATORS.M4({ vehicleCount: 0, vehicle1BlackPassengers: 0, vehicle1WhitePassengers: 0, vehicle2BlackPassengers: 0, vehicle2WhitePassengers: 0 }),
      error: null
    };
  }
  try {
    return { valid: true, result: CALCULATORS.M4(input), error: null };
  } catch (error) {
    return { valid: false, result: null, error };
  }
}

function m4DraftIsInvalid() {
  return Boolean(state.rawInput.missions?.M4) && !m4DraftValidation().valid;
}

function m4ChoiceDisabled(key, value, input = state.rawInput.missions?.M4 || {}) {
  if (state.scoreViewOnly) return true;
  if (key === 'vehicleCount') return false;
  const color = key.endsWith('BlackPassengers') ? 'BlackPassengers' : 'WhitePassengers';
  const pair = color === 'BlackPassengers'
    ? ['vehicle1BlackPassengers', 'vehicle2BlackPassengers']
    : ['vehicle1WhitePassengers', 'vehicle2WhitePassengers'];
  const count = (candidate) => {
    const number = Number(input[candidate]);
    return Number.isInteger(number) && number >= 0 && number <= 4 ? number : 0;
  };
  const selected = count(key);
  const otherTotal = pair.filter((candidate) => candidate !== key).reduce((sum, candidate) => sum + count(candidate), 0);
  const total = otherTotal + selected;
  if (total > 4) return value > selected;
  return otherTotal + value > 4;
}

function m4ChoiceButtons(key, maximum, input, label, describedBy = '') {
  const group = document.createElement('div');
  group.className = `m4-dashboard-choices ${key === 'vehicleCount' ? 'm4-vehicle-count-choices' : ''}`;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  if (describedBy) group.setAttribute('aria-describedby', describedBy);
  const rawValue = input[key];
  const hasExplicitValue = Object.hasOwn(input, key) && Number.isInteger(Number(rawValue));
  for (let value = 0; value <= maximum; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'm4-dashboard-choice';
    button.textContent = String(value);
    button.dataset.m4Choice = key;
    button.dataset.m4Value = String(value);
    const selected = hasExplicitValue && Number(rawValue) === value;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.disabled = m4ChoiceDisabled(key, value, input);
    group.append(button);
  }
  return group;
}

function m4PassengerRow(key, label, icon, input, warningId) {
  const row = document.createElement('div');
  row.className = `m4-passenger-row m4-passenger-${label.toLowerCase()}`;
  const iconImage = document.createElement('img');
  iconImage.className = 'm4-passenger-icon';
  iconImage.src = `/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/${icon}`;
  iconImage.alt = `${label} passengers`;
  iconImage.draggable = false;
  const caption = document.createElement('span');
  caption.className = 'm4-passenger-label';
  caption.textContent = label;
  row.append(iconImage, caption, m4ChoiceButtons(key, 4, input, `${label} passenger count`, warningId));
  return row;
}

function renderM4Dashboard() {
  const view = $('dashboardM4View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M4;
  const input = saved || {};
  const validation = m4DraftValidation(saved);
  const heading = document.createElement('header');
  heading.className = `m4-dashboard-heading${validation.valid ? '' : ' has-conflict'}`;
  const title = document.createElement('h2');
  title.textContent = 'Mission 4';
  const outcome = document.createElement('div');
  outcome.className = 'm4-dashboard-header-outcome';
  const item = document.createElement('span');
  item.className = 'm4-dashboard-header-item';
  const penalty = document.createElement('span');
  penalty.className = 'm4-dashboard-header-penalty';
  const score = document.createElement('strong');
  score.className = 'm4-dashboard-header-score';
  if (validation.valid) {
    item.textContent = validation.result.selectedItem ? `Item ${validation.result.selectedItem.item}` : 'Item —';
    score.textContent = `${validation.result.netScore}/${MISSION_MAX.M4} P`;
    if (validation.result.penalty > 0) penalty.textContent = `-${validation.result.penalty} P`;
  } else {
    item.textContent = 'Conflict';
    score.textContent = `Conflict/${MISSION_MAX.M4} P`;
  }
  outcome.append(item);
  if (penalty.textContent) outcome.append(penalty);
  outcome.append(score);
  heading.append(title, outcome);

  let warning = null;
  if (!validation.valid) {
    warning = document.createElement('p');
    warning.className = 'm4-draft-conflict';
    warning.id = 'm4DraftConflict';
    warning.setAttribute('role', 'alert');
    warning.textContent = validation.error?.message === 'INVALID_M4_COLOR_COUNTS_REQUIRED'
      ? 'Legacy M4 draft preserved. Explicitly choose 0–4 for Black and White in both vehicles; zero is a valid explicit choice.'
      : validation.error?.message === 'INVALID_M4_ONE_VEHICLE_PASSENGER_COUNT'
        ? 'M4 rule conflict: scoring is not defined for more than 4 passengers in one vehicle. Adjust the counts.'
        : validation.error?.message === 'INVALID_M4_PASSENGERS_WITHOUT_VEHICLE'
          ? 'M4 state conflict: passengers cannot be assigned to a vehicle that is not selected. Choose the vehicle count again or clear the unavailable vehicle.'
          : `M4 draft conflict: ${validation.error?.message || 'invalid input'}. Adjust the passenger selections. Existing draft values are preserved.`;
    heading.append(warning);
  }

  const grid = document.createElement('div');
  grid.className = 'm4-dashboard-grid';
  grid.setAttribute('aria-label', 'Mission 4 electric vehicle and passenger scoring');

  const electric = document.createElement('section');
  electric.className = 'm4-dashboard-card m4-electric-card';
  const electricTitle = document.createElement('h3');
  electricTitle.textContent = 'Electric Vehicles';
  const areaImage = document.createElement('img');
  areaImage.className = 'm4-area-image';
  areaImage.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-EV-Area.png';
  areaImage.alt = 'Electric Vehicles field illustration';
  const carImage = document.createElement('img');
  carImage.className = 'm4-electric-car-image';
  carImage.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-EVcar.png';
  carImage.alt = 'Electric vehicle';
  const vehicleChoices = m4ChoiceButtons('vehicleCount', 2, { vehicleCount: saved?.vehicleCount ?? 0 }, 'Number of electric vehicles', warning?.id || '');
  electric.append(electricTitle, areaImage, carImage, vehicleChoices);

  const vehiclePanels = [
    { number: 1, blackKey: 'vehicle1BlackPassengers', whiteKey: 'vehicle1WhitePassengers' },
    { number: 2, blackKey: 'vehicle2BlackPassengers', whiteKey: 'vehicle2WhitePassengers' }
  ].map(({ number, blackKey, whiteKey }) => {
    const card = document.createElement('section');
    card.className = `m4-dashboard-card m4-vehicle-card m4-vehicle-${number}`;
    card.setAttribute('aria-disabled', String(state.scoreViewOnly));
    const vehicleTitle = document.createElement('h3');
    vehicleTitle.textContent = `Vehicle ${number}`;
    const vehicleImage = document.createElement('img');
    vehicleImage.className = 'm4-vehicle-image';
    vehicleImage.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-EVcar.png';
    vehicleImage.alt = `Vehicle ${number}`;
    const passengerRows = document.createElement('div');
    passengerRows.className = 'm4-passenger-groups';
    passengerRows.append(
      m4PassengerRow(blackKey, 'Black', 'M4-P1.png', input, warning?.id || ''),
      m4PassengerRow(whiteKey, 'White', 'M4-P2.png', input, warning?.id || '')
    );
    card.append(vehicleTitle, vehicleImage, passengerRows);
    return card;
  });
  grid.append(electric, ...vehiclePanels);
  view.replaceChildren(heading, grid);
}

function renderM5Dashboard() {
  const view = $('dashboardM5View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M5 || {};
  const result = CALCULATORS.M5(saved);
  const heading = document.createElement('header');
  heading.className = 'm5-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 5';
  const outcome = document.createElement('div');
  outcome.className = 'm5-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm5-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm5-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M5} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm5-dashboard-content';
  content.setAttribute('aria-label', 'Waste battery recycling scoring');
  const area = document.createElement('img');
  area.className = 'm5-dashboard-area-image';
  area.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M5-Waste-Batteries-area.png';
  area.alt = 'Automated Recycling Center with Area label and placement arrow';
  area.draggable = false;
  const selector = document.createElement('section');
  selector.className = 'm5-dashboard-selector';
  selector.setAttribute('aria-label', 'Waste batteries successfully placed');
  const batteries = document.createElement('img');
  batteries.className = 'm5-dashboard-battery-image';
  batteries.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M5-Waste-Batteries.png';
  batteries.alt = 'Waste batteries';
  batteries.draggable = false;
  const choices = document.createElement('div');
  choices.className = 'm5-dashboard-choices';
  for (let value = 0; value <= 5; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'm5-dashboard-choice';
    button.dataset.m5BatteryCount = String(value);
    button.textContent = String(value);
    button.setAttribute('aria-label', `${value} successfully placed waste batteries`);
    button.setAttribute('aria-pressed', String(result.batteryCount === value));
    button.classList.toggle('selected', result.batteryCount === value);
    button.disabled = state.scoreViewOnly;
    choices.append(button);
  }
  selector.append(batteries, choices);
  content.append(area, selector);
  view.replaceChildren(heading, content);
}

function renderM6Dashboard() {
  const view = $('dashboardM6View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M6 || {};
  const result = CALCULATORS.M6(saved);
  const heading = document.createElement('header');
  heading.className = 'm6-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 6';
  const outcome = document.createElement('div');
  outcome.className = 'm6-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm6-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm6-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M6} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm6-dashboard-content';
  content.setAttribute('aria-label', 'Beverage carton recycling scoring');
  const area = document.createElement('img');
  area.className = 'm6-dashboard-area-image';
  area.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M6-Beverage-Cartons-area.png';
  area.alt = 'Automated Recycling Center with purple Area, label and red placement arrow';
  area.draggable = false;
  const selector = document.createElement('section');
  selector.className = 'm6-dashboard-selector';
  selector.setAttribute('aria-label', 'Beverage cartons placed within the Automated Recycling Center');
  const cartons = document.createElement('img');
  cartons.className = 'm6-dashboard-carton-image';
  cartons.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M6-Beverage-Cartons.png';
  cartons.alt = 'Orange beverage carton';
  cartons.draggable = false;
  const choices = document.createElement('div');
  choices.className = 'm6-dashboard-choices';
  for (let value = 0; value <= 5; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'm6-dashboard-choice';
    button.dataset.m6CartonCount = String(value);
    button.textContent = String(value);
    button.setAttribute('aria-label', `${value} beverage cartons successfully placed in the Area`);
    button.setAttribute('aria-pressed', String(result.cartonCount === value));
    button.classList.toggle('selected', result.cartonCount === value);
    button.disabled = state.scoreViewOnly;
    choices.append(button);
  }
  selector.append(cartons, choices);
  content.append(area, selector);
  view.replaceChildren(heading, content);
}

function renderM7Dashboard() {
  const view = $('dashboardM7View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M7 || {};
  const result = CALCULATORS.M7(saved);
  const heading = document.createElement('header');
  heading.className = 'm7-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 7';
  const outcome = document.createElement('div');
  outcome.className = 'm7-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm7-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm7-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M7} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm7-dashboard-content';
  content.setAttribute('aria-label', 'Waste tire placement scoring');
  const area = document.createElement('img');
  area.className = 'm7-dashboard-area-image';
  area.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M7-Waste-Tires-area.png';
  area.alt = 'Automated Recycling Center with purple target Area on upper platform, label and red arrow';
  area.draggable = false;
  const selector = document.createElement('section');
  selector.className = 'm7-dashboard-selector';
  selector.setAttribute('aria-label', 'Waste tires correctly placed within the Automated Recycling Center frame projection');
  const tire = document.createElement('img');
  tire.className = 'm7-dashboard-tire-image';
  tire.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M7-Waste-Tires.png';
  tire.alt = 'Waste tire with blue wheel center';
  tire.draggable = false;
  const choices = document.createElement('div');
  choices.className = 'm7-dashboard-choices';
  for (let value = 0; value <= 5; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'm7-dashboard-choice';
    button.dataset.m7TireCount = String(value);
    button.textContent = String(value);
    button.setAttribute('aria-label', `${value} waste tires successfully placed in the Area`);
    button.setAttribute('aria-pressed', String(result.tireCount === value));
    button.classList.toggle('selected', result.tireCount === value);
    button.disabled = state.scoreViewOnly;
    choices.append(button);
  }
  selector.append(tire, choices);
  content.append(area, selector);
  view.replaceChildren(heading, content);
}

function renderM8Dashboard() {
  const view = $('dashboardM8View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M8 || {};
  const result = CALCULATORS.M8(saved);
  const heading = document.createElement('header');
  heading.className = 'm8-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 8';
  const outcome = document.createElement('div');
  outcome.className = 'm8-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm8-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm8-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M8} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm8-dashboard-content';
  content.setAttribute('aria-label', 'PET bottle placement scoring');
  const area = document.createElement('img');
  area.className = 'm8-dashboard-area-image';
  area.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M8-PET-Bottles-area.png';
  area.alt = 'Automated Recycling Center with purple target Area on lower-left platform, label and red directional arrow';
  area.draggable = false;
  const selector = document.createElement('section');
  selector.className = 'm8-dashboard-selector';
  selector.setAttribute('aria-label', 'PET bottles successfully placed in the Area');
  const bottle = document.createElement('img');
  bottle.className = 'm8-dashboard-bottle-image';
  bottle.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M8-PET-Bottles.png';
  bottle.alt = 'Green cylindrical PET bottle';
  bottle.draggable = false;
  const choices = document.createElement('div');
  choices.className = 'm8-dashboard-choices';
  for (let value = 0; value <= 2; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'm8-dashboard-choice';
    button.dataset.m8BottleCount = String(value);
    button.textContent = String(value);
    button.setAttribute('aria-label', `${value} PET bottles successfully placed in the Area`);
    button.setAttribute('aria-pressed', String(result.bottleCount === value));
    button.classList.toggle('selected', result.bottleCount === value);
    button.disabled = state.scoreViewOnly;
    choices.append(button);
  }
  selector.append(bottle, choices);
  content.append(area, selector);
  view.replaceChildren(heading, content);
}

function renderM9Dashboard() {
  const view = $('dashboardM9View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M9 || {};
  const result = CALCULATORS.M9(saved);
  const heading = document.createElement('header');
  heading.className = 'm9-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 9';
  const outcome = document.createElement('div');
  outcome.className = 'm9-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm9-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm9-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M9} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm9-dashboard-content';
  content.setAttribute('aria-label', 'Recycled paper placement scoring');
  const area = document.createElement('img');
  area.className = 'm9-dashboard-area-image';
  area.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M9-Recyclable-Paper-area.png';
  area.alt = 'Automated Recycling Center with purple target Area on the ground-level base, label and red arrows';
  area.draggable = false;
  const selector = document.createElement('section');
  selector.className = 'm9-dashboard-selector';
  selector.setAttribute('aria-label', 'Recycled paper objects successfully placed in the Area');
  const paper = document.createElement('img');
  paper.className = 'm9-dashboard-paper-image';
  paper.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M9-Recyclable-Paper.png';
  paper.alt = 'Yellow recycled paper object with cylindrical ends and central opening';
  paper.draggable = false;
  const choices = document.createElement('div');
  choices.className = 'm9-dashboard-choices';
  for (let value = 0; value <= 5; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'm9-dashboard-choice';
    button.dataset.m9PaperCount = String(value);
    button.textContent = String(value);
    button.setAttribute('aria-label', `${value} recycled paper objects successfully placed in the Area`);
    button.setAttribute('aria-pressed', String(result.paperCount === value));
    button.classList.toggle('selected', result.paperCount === value);
    button.disabled = state.scoreViewOnly;
    choices.append(button);
  }
  selector.append(paper, choices);
  content.append(area, selector);
  view.replaceChildren(heading, content);
}

function renderM10Dashboard() {
  const view = $('dashboardM10View');
  if (!view || !state.team) return;
  const saved = state.rawInput.missions.M10 || {};
  const result = CALCULATORS.M10(saved);
  const heading = document.createElement('header');
  heading.className = 'm10-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 10';
  const outcome = document.createElement('div');
  outcome.className = 'm10-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm10-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm10-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M10} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm10-dashboard-content';
  content.setAttribute('aria-label', 'Faulty Gigo Bikes placement scoring');
  const floors = [
    {
      key: 'firstFloorBikes',
      label: 'Gigo Bikes on First Floor',
      quantity: result.firstFloorBikes,
      areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M10-Malfunctioning-Gigo-BikesFirst-FloorArea.png',
      areaAlt: 'First-floor repair station with the purple scoring Area on the lower level, label and red arrow'
    },
    {
      key: 'secondFloorBikes',
      label: 'Gigo Bikes on Second Floor',
      quantity: result.secondFloorBikes,
      areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M10-Malfunctioning-Gigo-BikesSecond-FloorArea.png',
      areaAlt: 'Second-floor repair station with the purple scoring Area on the upper platform, label and red arrow'
    }
  ];

  floors.forEach((floor, floorIndex) => {
    const section = document.createElement('section');
    section.className = `m10-dashboard-floor m10-dashboard-floor-${floorIndex + 1}`;
    section.setAttribute('aria-label', floor.label);
    const label = document.createElement('h3');
    label.textContent = floor.label;
    const body = document.createElement('div');
    body.className = 'm10-dashboard-floor-body';
    const area = document.createElement('img');
    area.className = 'm10-dashboard-area-image';
    area.src = floor.areaSrc;
    area.alt = floor.areaAlt;
    area.draggable = false;
    const bike = document.createElement('img');
    bike.className = 'm10-dashboard-bike-image';
    bike.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M10-Malfunctioning-Gigo-Bikes.png';
    bike.alt = 'Gigo bike object used for quantity reference';
    bike.draggable = false;
    const choices = document.createElement('div');
    choices.className = 'm10-dashboard-choices';
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', `${floor.label} quantity`);
    [[0, 1, 2, 3], [4, 5, 6]].forEach((rowValues) => {
      const row = document.createElement('div');
      row.className = 'm10-dashboard-choice-row';
      rowValues.forEach((value) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'm10-dashboard-choice';
        button.dataset.m10Floor = floor.key;
        button.dataset.m10Count = String(value);
        button.textContent = String(value);
        button.setAttribute('aria-label', `${value} Gigo Bikes on ${floorIndex === 0 ? 'First' : 'Second'} Floor`);
        button.setAttribute('aria-pressed', String(floor.quantity === value));
        button.classList.toggle('selected', floor.quantity === value);
        const otherCount = floorIndex === 0 ? result.secondFloorBikes : result.firstFloorBikes;
        button.disabled = state.scoreViewOnly || otherCount + value > 6;
        row.append(button);
      });
      choices.append(row);
    });
    body.append(area, bike, choices);
    section.append(label, body);
    content.append(section);
  });
  view.replaceChildren(heading, content);
}

function renderM11Dashboard() {
  const view = $('dashboardM11View');
  if (!view || !state.team) return;
  const result = CALCULATORS.M11(state.rawInput.missions.M11 || {});
  const heading = document.createElement('header');
  heading.className = 'm11-dashboard-heading';
  const title = document.createElement('h2');
  title.textContent = 'Mission 11';
  const outcome = document.createElement('div');
  outcome.className = 'm11-dashboard-header-outcome';
  if (result.selectedItem) {
    const item = document.createElement('span');
    item.className = 'm11-dashboard-header-item';
    item.textContent = `Item ${result.selectedItem.item}`;
    outcome.append(item);
  }
  const score = document.createElement('strong');
  score.className = 'm11-dashboard-header-score';
  score.textContent = `${result.finalScore}/${MISSION_MAX.M11} P`;
  outcome.append(score);
  heading.append(title, outcome);

  const content = document.createElement('div');
  content.className = 'm11-dashboard-content';
  content.setAttribute('aria-label', 'Functional Gigo Bikes placement scoring');
  const area = document.createElement('img');
  area.className = 'm11-dashboard-area-image';
  area.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M11-Functional-Gigo-Bikes-Area.png';
  area.alt = 'Functional Gigo Bike rental station scoring Area within the large base plate projection, with official Area labels and arrows';
  area.draggable = false;
  const selector = document.createElement('section');
  selector.className = 'm11-dashboard-selector';
  selector.setAttribute('aria-label', 'Functional Gigo Bikes placed in the scoring Area');
  const bike = document.createElement('img');
  bike.className = 'm11-dashboard-bike-image';
  bike.src = '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M11-Functional-Gigo-Bikes.png';
  bike.alt = 'Functional Gigo Bike';
  bike.draggable = false;
  const choices = document.createElement('div');
  choices.className = 'm11-dashboard-choices';
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', 'Number of functional Gigo Bikes placed in the Area');
  [[0, 1, 2, 3], [4, 5, 6]].forEach((values) => {
    const row = document.createElement('div');
    row.className = 'm11-dashboard-choice-row';
    values.forEach((value) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'm11-dashboard-choice';
      button.dataset.m11BikeCount = String(value);
      button.textContent = String(value);
      button.setAttribute('aria-label', `${value} functional Gigo Bikes placed in the Area`);
      button.setAttribute('aria-pressed', String(result.bikeCount === value));
      button.classList.toggle('selected', result.bikeCount === value);
      button.disabled = state.scoreViewOnly;
      row.append(button);
    });
    choices.append(row);
  });
  selector.append(bike, choices);
  content.append(area, selector);
  view.replaceChildren(heading, content);
}

function renderDashboardInspection() {
  const view = $('dashboardInspectionView');
  if (!state.team) return;
  state.inspectionMode = 'dashboard';
  view.setAttribute('aria-busy', String(!state.inspectionPayload || state.inspectionTeam?.id !== state.team.id));
  if (state.inspectionTeam?.id === state.team.id && state.inspectionPayload) {
    renderInspection();
    return;
  }
  if (!state.inspectionLoadPromise || state.inspectionLoadTeamId !== state.team.id) {
    const team = state.team;
    const promise = loadDashboardInspection(team);
    state.inspectionLoadPromise = promise;
    state.inspectionLoadTeamId = team.id;
    const clearPromise = () => {
      if (state.inspectionLoadPromise === promise) {
        state.inspectionLoadPromise = null;
        state.inspectionLoadTeamId = null;
      }
    };
    promise.then(clearPromise, clearPromise);
  }
}

async function loadDashboardInspection(team) {
  const generation = ++state.inspectionLoadGeneration;
  state.inspectionLoading = true;
  state.inspectionTeam = team;
  state.inspectionPayload = mergeInspectionPayload({});
  state.inspectionHistory = [];
  state.inspectionConfirmed = false;
  state.inspectionSaveGeneration = 0;
  state.inspectionSavingGeneration = 0;
  state.inspectionLastSyncedGeneration = 0;
  state.inspectionSaveQueued = false;
  renderInspection();
  let loadFailed = false;
  const data = await api(`/api/inspections?teamId=${encodeURIComponent(team.id)}`).catch(() => {
    loadFailed = true;
    return { latest: null, history: [] };
  });
  if (generation !== state.inspectionLoadGeneration || state.team?.id !== team.id || state.inspectionTeam?.id !== team.id) {
    if (generation === state.inspectionLoadGeneration) state.inspectionLoading = false;
    return;
  }
  const rosterRecord = state.inspectionLatest[team.id] || null;
  const latest = data.latest || rosterRecord;
  const local = readInspectionLocal(team.id);
  const serverTime = Date.parse(latest?.inspectedAt || '');
  const alreadySynced = Boolean(local?.serverSyncedAt && local.serverSyncedAt === latest?.inspectedAt);
  const useLocal = Boolean(local?.savedAt && !alreadySynced && (!Number.isFinite(serverTime) || local.savedAt > serverTime));
  state.inspectionPayload = mergeInspectionPayload(useLocal ? local.payload : latest?.payload || {});
  state.inspectionHistory = data.history || [];
  state.inspectionStatus = latest?.status || 'NOT_INSPECTED';
  state.inspectionLatest[team.id] = latest || rosterRecord || { teamId: team.id, status: 'NOT_INSPECTED', payload: state.inspectionPayload };
  if (loadFailed) {
    setInspectionSaveState(useLocal
      ? 'Server unavailable. Draft recovered on this device; practice sync is not confirmed.'
      : 'Cannot load saved inspection. Edits will remain on this device until practice sync succeeds.', 'error');
  } else if (useLocal) {
    state.inspectionSaveGeneration = 1;
    setInspectionSaveState('Recovered the newer inspection draft from this device. Sync pending.');
    state.inspectionSaveQueued = true;
    scheduleInspectionSave();
  } else {
    setInspectionSaveState('');
  }
  state.inspectionLoading = false;
  $('dashboardInspectionView').setAttribute('aria-busy', 'false');
  renderInspection();
}

function renderViolation50View() {
  const penalties = currentResult().calculated.penalties;
  const count = Number(state.rawInput.penalties.platformExtensionCount || 0);
  $('dashboardViolation50View').innerHTML = `<div class="dashboard-panel-heading"><h2>Violations 50P</h2><span class="provisional-tag">Provisional</span></div>
    <p class="provisional-notice">The existing draft field is shown as-is. The authoritative 50P rule basis is unresolved; no new rate or deduction rule is applied here.</p>
    <div class="penalty-control dashboard-provisional-control"><span>Existing platform extension count</span><button type="button" data-dashboard-penalty-counter="platformExtensionCount" data-delta="-1" aria-label="Decrease platform extension count" ${state.scoreViewOnly ? 'disabled' : ''}>−</button><strong>${count}</strong><button type="button" data-dashboard-penalty-counter="platformExtensionCount" data-delta="1" aria-label="Increase platform extension count" ${state.scoreViewOnly ? 'disabled' : ''}>+</button></div>
    <div class="dashboard-metric"><span>Current calculated deduction</span><strong>${escapeHtml(penaltyText(penalties.platformExtensionPenalty))}</strong></div>
    <small>Provisional draft control. It uses the existing field and current calculation only.</small>`;
}

function summaryScoreText(score) {
  return summaryMaximumScoreText(score,{competition:state.competition,teamId:state.team?.id,
    context:state.summaryMaximumContext,historical:state.scoreViewOnly||state.isResubmission});
}

function renderDashboardSummaryView() {
  $('summaryScoreTotal').textContent = summaryScoreText(currentResult().totalScore);
}

function setOverlayOpen(drawerId, tabId, bodyClass, open, label) {
  const drawer = $(drawerId);
  drawer.hidden = !open;
  drawer.classList.toggle('open', open);
  document.body.classList.toggle(bodyClass, open);
  $(tabId).setAttribute('aria-label', open ? `Close ${label}` : `Open ${label}`);
}

function setSummaryOpen(open) {
  if (open) setPenaltyOpen(false);
  setOverlayOpen('summaryDrawer', 'summaryDrawerTab', 'summary-open', open, 'Summary');
  if (open) setupSummarySignaturePad();
}

function setPenaltyOpen(open) {
  if (open) {
    if (state.dashboardView !== 'violation5') state.returnDashboardView = state.dashboardView;
    setSummaryOpen(false);
    showDashboardView('violation5');
    return;
  }
  if (state.dashboardView !== 'violation5') return;
  const returnView = state.returnToSummaryAfterPenalty ? 'summary' : state.returnDashboardView;
  state.returnToSummaryAfterPenalty = false;
  state.returnDashboardView = 'main';
  showDashboardView(returnView || 'main');
}

function closeSideDrawers() {
  setSummaryOpen(false);
  setPenaltyOpen(false);
}

function toggleSummary() {
  renderSummary();
  setSummaryOpen($('summaryDrawer').hidden);
}

function closeSummaryDrawer() {
  setSummaryOpen(false);
}

function openPenaltyFromSummary() {
  state.returnToSummaryAfterPenalty = true;
  setPenaltyOpen(true);
}

function summaryIsOpen() {
  return !$('summaryDrawer').hidden || state.dashboardView === 'violation5';
}

async function logoutWithConfirmation() {
  clearTimeout(state.saveTimer);
  clearTimeout(state.inspectionSaveTimer);
  markLoggedOut();
  expireSessionCookie();
  forgetInspectionTeam();
  stopHeartbeat();
  if (state.team) await withTimeout(api('/api/locks/release', { method: 'POST', body: { teamId: state.team.id } }), 2000).catch(() => {});
  await withTimeout(api('/api/auth/logout', { method: 'POST' }), 3000).catch(() => {});
  expireSessionCookie();
  state.user = null;
  state.session = null;
  state.team = null;
  window.location.replace('/gm-judge-practice/vendor/accepted/index.html?logout=1');
}

function loadRuleInfoDocument() {
  if (!ruleInfoDocumentPromise) {
    if (!ruleInfoLibraryPromise) {
      // A failed module fetch is cached by the browser's module map. Only an
      // explicit retry after failure uses a new URL; successful loads are shared.
      const retry = ruleInfoLibraryAttempt ? `?retry=${ruleInfoLibraryAttempt}` : '';
      ruleInfoLibraryPromise = import(`../vendor/pdfjs/pdf.mjs${retry}`).then((library) => {
        library.GlobalWorkerOptions.workerSrc = '/gm-judge-practice/vendor/accepted/r4m-advanced/vendor/pdfjs/pdf.worker.mjs';
        return library;
      }).catch((error) => {
        ruleInfoLibraryPromise = null;
        ruleInfoLibraryAttempt += 1;
        throw error;
      });
    }
    ruleInfoDocumentPromise = ruleInfoLibraryPromise
      .then((library) => library.getDocument({ url: RULE_INFO_PDF }).promise)
      .catch((error) => { ruleInfoDocumentPromise = null; throw error; });
  }
  return ruleInfoDocumentPromise;
}

async function openRuleInfo() {
  closeSideDrawers();
  const renderId = ruleInfoRenderId + 1;
  ruleInfoRenderId = renderId;
  const pages = $('ruleInfoPages');
  pages.replaceChildren(Object.assign(document.createElement('p'), { className: 'rule-info-loading', textContent: 'Loading R4M info...' }));
  $('ruleInfoBackdrop').hidden = false;
  try {
    const pdf = await loadRuleInfoDocument();
    if (ruleInfoRenderId !== renderId) return;
    pages.replaceChildren();
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      if (ruleInfoRenderId !== renderId) return;
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const width = Math.max(320, pages.clientWidth - 18);
      const scale = Math.min(width / baseViewport.width, 1.85);
      const viewport = page.getViewport({ scale });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = document.createElement('canvas');
      canvas.className = 'rule-info-page';
      canvas.width = Math.floor(viewport.width * pixelRatio);
      canvas.height = Math.floor(viewport.height * pixelRatio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      pages.append(canvas);
      await page.render({
        canvasContext: canvas.getContext('2d'),
        viewport,
        transform: pixelRatio !== 1 ? [pixelRatio, 0, 0, pixelRatio, 0, 0] : null
      }).promise;
    }
  } catch (error) {
    if (ruleInfoRenderId !== renderId) return;
    ruleInfoDocumentPromise = null;
    pages.replaceChildren(Object.assign(document.createElement('p'), { className: 'rule-info-loading error', textContent: `Info load failed: ${error.message}` }));
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.addEventListener('click', openRuleInfo);
    pages.append(retry);
  }
}

function closeRuleInfo() {
  ruleInfoRenderId += 1;
  if ($('ruleInfoBackdrop')) $('ruleInfoBackdrop').hidden = true;
  if ($('ruleInfoPages')) $('ruleInfoPages').replaceChildren();
}

function openMissionInfo() {
  const image = INFO_IMAGES[state.modalMission];
  if (!image) return;
  $('infoImage').src = image;
  $('infoImage').alt = `${MISSIONS.find(([id]) => id === state.modalMission)?.[1] || state.modalMission} information`;
  $('infoBackdrop').hidden = false;
}

function closeMissionInfo() {
  $('infoBackdrop').hidden = true;
  $('infoImage').removeAttribute('src');
}

function teamMeta(team) {
  return team?.metadata && typeof team.metadata === 'object' ? team.metadata : {};
}

function inspectionStatusLabel(status) {
  if (!inspectionEnabled()) return 'Not Required';
  return INSPECTION_STATUS[status] || INSPECTION_STATUS.NOT_INSPECTED;
}

function inspectionStatusClass(status) {
  return `inspection-status-${String(status || 'NOT_INSPECTED').toLowerCase().replace(/_/g, '-')}`;
}

function teamStatusLabel(status) {
  return TEAM_STATUS[status] || TEAM_STATUS.NOT_STARTED;
}

function teamStatusClass(status) {
  return `team-status-${String(status || 'NOT_STARTED').toLowerCase().replace(/_/g, '-')}`;
}

function blankInspectionItems(items, value = null) {
  return Object.fromEntries(items.map(([key]) => [key, value]));
}

function defaultInspectionPayload() {
  return {
    sections: Object.fromEntries(INSPECTION_SECTIONS.map((section) => [section.key, blankInspectionItems(section.items)])),
    platformD: {
      used: 'used',
      items: blankInspectionItems(PLATFORM_D_ITEMS)
    },
    weights: { robotA: null, robotB: null, robotC: null, platformD: null }
  };
}

function mergeInspectionPayload(payload = {}) {
  const base = defaultInspectionPayload();
  const next = structuredClone(base);
  for (const section of INSPECTION_SECTIONS) {
    const sectionItems = payload.sections?.[section.key] || {};
    next.sections[section.key] = Object.fromEntries(section.items.map(([key]) => [key, sectionItems[key] ?? next.sections[section.key][key]]));
  }
  const platformItems = payload.platformD?.items || {};
  next.platformD = {
    used: 'used',
    items: Object.fromEntries(PLATFORM_D_ITEMS.map(([key]) => [key, platformItems[key] ?? next.platformD.items[key]]))
  };
  next.weights = { ...next.weights, ...(payload.weights || {}) };
  return next;
}

function itemStatusClass(value) {
  if (value === 'pass' || value === 'used' || value === 'not_used') return 'pass';
  if (value === 'fail') return 'fail';
  return 'incomplete';
}

function valuesStatus(values) {
  const entries = Object.values(values || {});
  if (!entries.length) return 'incomplete';
  if (entries.some((value) => value === 'fail')) return 'fail';
  if (entries.some((value) => !value)) return 'incomplete';
  return 'pass';
}

function inspectionWeightTotal(payload = state.inspectionPayload) {
  const keys = ['robotA', 'robotB', 'robotC', 'platformD'];
  const measured = keys.map((key) => payload?.weights?.[key]);
  if (measured.some((weight) => weight === null || weight === undefined || weight === '')) return null;
  if (measured.some((weight) => !Number.isFinite(Number(weight)) || Number(weight) < 0)) return null;
  return measured.reduce((sum, weight) => sum + Number(weight), 0);
}

function inspectionSectionStatus(key) {
  if (!state.inspectionPayload) return 'incomplete';
  if (key === 'platformD') {
    return valuesStatus(state.inspectionPayload.platformD.items);
  }
  const section = INSPECTION_SECTIONS.find((item) => item.key === key);
  if (section) return valuesStatus(state.inspectionPayload.sections[key]);
  return valuesStatus(state.inspectionPayload[key]);
}

function teamToneClass(team) {
  const meta = teamMeta(team);
  const tableNumber = String(meta.tableNumber || meta.seatNumber || '').trim().toUpperCase();
  if (/^R[AB]1/.test(tableNumber)) return 'team-tone-ra1';
  if (/^R[AB]2/.test(tableNumber)) return 'team-tone-ra2';
  if (/^R[AB]3/.test(tableNumber)) return 'team-tone-ra3';
  return '';
}

function applyTeamTone(team) {
  document.body.classList.remove('team-tone-ra1', 'team-tone-ra2', 'team-tone-ra3');
  const tone = teamToneClass(team);
  if (tone) document.body.classList.add(tone);
}

function teamSort(left, right) {
  const leftMeta = teamMeta(left);
  const rightMeta = teamMeta(right);
  return String(leftMeta.tableNumber || leftMeta.seatNumber || '').localeCompare(String(rightMeta.tableNumber || rightMeta.seatNumber || ''), undefined, { numeric: true })
    || String(leftMeta.competitionField || '').localeCompare(String(rightMeta.competitionField || ''), undefined, { numeric: true })
    || String(left.teamNumber || '').localeCompare(String(right.teamNumber || ''), undefined, { numeric: true })
    || String(left.category || '').localeCompare(String(right.category || ''), undefined, { numeric: true });
}

function teamArea(team) {
  const meta = teamMeta(team);
  return [meta.competitionField, meta.field].find((value) => typeof value === 'string' && value.trim())?.trim() || '';
}

function assignmentAreaLabel(teams) {
  const areas = [...new Set(teams.map(teamArea).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  return areas.length === 1 ? `Assigned Area: ${areas[0]}` : `Assigned Areas: ${areas.join(', ') || 'Not specified'}`;
}

function teamMatchesSearch(team, query) {
  if (!query) return true;
  const meta = teamMeta(team);
  return [meta.tableNumber || meta.seatNumber, team.teamNumber, team.name, schoolName(team)]
    .some((value) => String(value || '').toLocaleLowerCase().includes(query));
}

function renderTeamList() {
  const query = state.teamSearch.trim().toLocaleLowerCase();
  const visibleTeams = state.teams.map((team, index) => ({ team, index }))
    .filter(({ team }) => teamMatchesSearch(team, query))
    .sort((left, right) => Number(left.team.status === 'SUBMITTED') - Number(right.team.status === 'SUBMITTED') || left.index - right.index)
    .map(({ team }) => team);
  const submittedCount = state.teams.filter((team) => team.status === 'SUBMITTED').length;
  $('teamCounts').textContent = `Assigned ${state.teams.length} · Submitted ${submittedCount} / ${state.teams.length}`;

  const table = document.createElement('table');
  table.className = 'r4m-advanced-team-table';
  table.innerHTML = `
    <colgroup>
      <col class="col-order"><col class="col-table-number"><col class="col-team-name"><col class="col-team-number">
      <col class="col-inspection"><col class="col-category"><col class="col-score"><col class="col-status">
    </colgroup>
    <thead><tr><th>Order</th><th>Table Number</th><th>Team Name</th><th>Team Number</th><th>Inspection</th><th>Category</th><th>Score</th><th>Status</th></tr></thead>
    <tbody></tbody>`;
  const tbody = table.querySelector('tbody');
  visibleTeams.forEach((team) => {
    const meta = teamMeta(team);
    const inspectionStatus = state.inspectionLatest[team.id]?.status || 'NOT_INSPECTED';
    const scoreRow = state.teamScores[team.id];
    const zeroScore = scoreRow?.operationType === 'ZERO_SCORE';
    const submitted = team.status === 'SUBMITTED';
    const row = document.createElement('tr');
    row.className = teamToneClass(team);
    registrationRow(row,team);
    const cells = [
      ['Order', String(state.teams.indexOf(team) + 1), 'team-order'],
      ['Table Number', meta.tableNumber || meta.seatNumber || '-', 'judge-team-table-number'],
      ['Team Name', team.name || '-', 'judge-team-name'],
      ['Team Number', team.teamNumber || '-', 'judge-team-number'],
      ['Inspection', '', 'judge-team-inspection'],
      ['Category', team.category || '-', 'judge-team-category'],
      ['Score', scoreRow?.score === null || scoreRow?.score === undefined ? '—' : `${scoreRow.score} pts`, `judge-team-score${zeroScore ? ' zero-score-value' : ''}`],
      ['Status', '', 'judge-team-status']
    ];
    row.innerHTML = cells.map(([label, value, className]) => `<td class="${className}" data-label="${label}">${value ? escapeHtml(value) : ''}</td>`).join('');

    const inspectionCell = row.querySelector('.judge-team-inspection');
    const inspectionStatusText = document.createElement('span');
    inspectionStatusText.className = `team-list-state ${inspectionStatusClass(inspectionEnabled() ? inspectionStatus : 'NOT_REQUIRED')}`;
    inspectionStatusText.textContent = inspectionStatusLabel(inspectionStatus);
    const inspectionButton = document.createElement('button');
    inspectionButton.type = 'button';
    inspectionButton.className = `inspection-action ${inspectionStatus === 'PASSED' ? 'inspection-action-passed' : ''}`.trim();
    inspectionButton.textContent = inspectionStatus === 'PASSED' ? 'Passed' : 'Inspection';
    inspectionButton.addEventListener('click', () => openInspection(team));
    inspectionCell.append(inspectionStatusText);
    if (inspectionEnabled()) inspectionCell.append(inspectionButton);

    const statusCell = row.querySelector('.judge-team-status');
    const statusText = document.createElement('span');
    statusText.className = `team-list-state ${zeroScore ? 'zero-score-state' : teamStatusClass(team.status)}`;
    statusText.textContent = zeroScore ? 'ZERO SCORE · X' : teamStatusLabel(team.status);
    const actions = document.createElement('div');
    actions.className = `judge-team-actions ${submitted ? '' : 'single'}`.trim();
    if (submitted) {
      const viewButton = document.createElement('button');
      viewButton.type = 'button';
      viewButton.className = 'secondary';
      viewButton.textContent = 'View';
      viewButton.addEventListener('click', () => viewTeamScore(team));
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'secondary edit-action';
      editButton.textContent = 'Edit';
      editButton.addEventListener('click', () => editTeamScore(team));
      actions.append(viewButton, editButton);
    } else {
      const scoreButton = document.createElement('button');
      scoreButton.type = 'button';
      scoreButton.className = 'scoring-action';
      scoreButton.textContent = 'Score';
      scoreButton.addEventListener('click', () => openTeam(team));
      actions.append(scoreButton);
    }
    statusCell.append(statusText, actions);
    tbody.append(row);
  });
  if (visibleTeams.length) $('teamList').replaceChildren(table);
  else $('teamList').replaceChildren(Object.assign(document.createElement('p'), {
    className: 'team-list-empty',
    textContent: query ? 'No teams match your search.' : 'No assigned teams are available.'
  }));
  presentRegistration($('teamList'),state.competition,state.teams);
}

function formatTime(seconds) {
  if (seconds === null || seconds === undefined || seconds === '') return '';
  const value = Number(seconds);
  if (!Number.isFinite(value)) return '';
  const parts = timePartsFromSeconds(value);
  return `${String(parts.minutes).padStart(2, '0')}:${String(parts.seconds).padStart(2, '0')}:${String(parts.hundredths).padStart(2, '0')}`;
}

function timePartsFromSeconds(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0) return { minutes: 0, seconds: 0, hundredths: 0 };
  const totalHundredths = Math.round(value * 100);
  return {
    minutes: Math.floor(totalHundredths / 6000),
    seconds: Math.floor((totalHundredths % 6000) / 100),
    hundredths: totalHundredths % 100
  };
}

function normalizeTwoDigitInput(input, max = 99, { allowBlank = false } = {}) {
  const digits = String(input?.value || '').replace(/\D/g, '').slice(0, 2);
  if (allowBlank && digits === '') {
    if (input) input.value = '';
    return 0;
  }
  const value = digits === '' ? 0 : Number(digits);
  const normalized = Math.min(max, value);
  if (input) input.value = String(normalized);
  return normalized;
}

function readCompletionTime(prefix) {
  const minutes = normalizeTwoDigitInput($(`${prefix}TimeMinutes`), 99);
  const seconds = normalizeTwoDigitInput($(`${prefix}TimeSeconds`), 59);
  const hundredths = normalizeTwoDigitInput($(`${prefix}TimeMillis`), 99);
  return minutes * 60 + seconds + hundredths / 100;
}

function isCompletionTimeInput(input) {
  return input?.id === 'summaryTimeMinutes'
    || input?.id === 'summaryTimeSeconds'
    || input?.id === 'summaryTimeMillis'
    || input?.id === 'scoreTimeMinutes'
    || input?.id === 'scoreTimeSeconds'
    || input?.id === 'scoreTimeMillis';
}

function setupCompletionTimeInputShortcuts() {
  document.addEventListener('input', (event) => {
    const input = event.target;
    if (!isCompletionTimeInput(input)) return;
    const max = input.id.endsWith('TimeSeconds') ? 59 : 99;
    normalizeTwoDigitInput(input, max, { allowBlank: true });
  });
  document.addEventListener('focusin', (event) => {
    const input = event.target;
    if (!isCompletionTimeInput(input)) return;
    if (input.value === '0') {
      input.value = '';
      return;
    }
    requestAnimationFrame(() => input.select?.());
  });
  document.addEventListener('focusout', (event) => {
    const input = event.target;
    if (!isCompletionTimeInput(input) || String(input.value).trim() !== '') return;
    input.value = '0';
  });
}

function completionTimeInputs(prefix, seconds) {
  const parts = timePartsFromSeconds(seconds);
  return `
    <div class="completion-time-fields" aria-label="Completion Time MM:SS:HH">
      <small class="completion-time-format">Format: <strong>00:00:00</strong> (MM:SS:HH; HH = hundredths)</small>
      <label>MM<input id="${prefix}TimeMinutes" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${parts.minutes}" /></label>
      <span>:</span>
      <label>SS<input id="${prefix}TimeSeconds" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${parts.seconds}" /></label>
      <span>:</span>
      <label>HH<input id="${prefix}TimeMillis" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${parts.hundredths}" /></label>
    </div>
  `;
}

function competitionSettings() {
  return state.competition?.settings && typeof state.competition.settings === 'object'
    ? state.competition.settings
    : {};
}

function inspectionEnabled() { return competitionSettings().inspectionEnabled !== false; }

function judgeXEnabled() { return competitionSettings().judgeXEnabled !== false; }

function renderJudgeXAvailability() {
  const button = $('backBtn'), header = button.closest('.score-header');
  const enabled = judgeXEnabled();
  button.hidden = !enabled;
  if (enabled) {
    header.style.removeProperty('--judge-header-columns');
    header.style.removeProperty('--judge-header-row-minimum');
  } else {
    header.style.setProperty('--judge-header-columns', 'minmax(0, 1fr)');
    // Keep the accepted header height after removing the 44px action, so mission cards do not move.
    header.style.setProperty('--judge-header-row-minimum', '44px');
  }
  requestAnimationFrame(fitTeamNameHeader);
}

function renderInspectionAvailability() {
  const enabled = inspectionEnabled();
  document.querySelectorAll('[data-dashboard-view="inspection"]').forEach(button => { button.hidden = !enabled; });
  const tabs = document.querySelector('#dashboardNavigation .dashboard-tabs');
  if (tabs) {
    if (enabled) tabs.style.removeProperty('--r4m-dashboard-tabs');
    else tabs.style.setProperty('--r4m-dashboard-tabs', '2');
  }
}

function enabledMissionIds() {
  const configured = Array.isArray(competitionSettings().enabledMissions)
    ? competitionSettings().enabledMissions
    : [];
  const valid = configured.filter((mission) => MISSIONS.some(([id]) => id === mission));
  return valid.length ? valid : MISSIONS.map(([id]) => id);
}

function enabledMissions() {
  const enabled = new Set(enabledMissionIds());
  return MISSIONS.filter(([mission]) => enabled.has(mission));
}

function m3DraftValidation(input = state.rawInput.missions?.M3) {
  if (!input) return { valid: true, result: null, error: null };
  try {
    return { valid: true, result: CALCULATORS.M3(input), error: null };
  } catch (error) {
    return { valid: false, result: null, error };
  }
}

function m3DraftIsInvalid() {
  return Boolean(state.rawInput.missions?.M3) && !m3DraftValidation().valid;
}

function cleanRawInput() {
  const enabled = new Set(enabledMissionIds());
  const missions = Object.fromEntries(
    Object.entries(state.rawInput.missions || {}).filter(([mission]) => enabled.has(mission))
  );
  // Keep an invalid legacy/local M3 draft intact in state, but exclude it from
  // calculated totals until the judge repairs its values.
  if (missions.M3 && !m3DraftValidation(missions.M3).valid) delete missions.M3;
  // Keep unresolved M4 values intact locally, but exclude them from totals
  // until all four color counts are explicit and valid.
  if (missions.M4 && !m4DraftValidation(missions.M4).valid) delete missions.M4;
  return {
    ...state.rawInput,
    missions
  };
}

function currentResult() {
  return calculateScore(cleanRawInput());
}

function normalizePenalties(penalties = {}) {
  state.rawInput.penalties = {
    ...defaultPenalties(),
    ...penalties,
    platformExtensionCount: Math.max(0, Number(penalties.platformExtensionCount || 0)),
    unauthorizedRobotHandlingViolations: Math.max(0, Number(penalties.unauthorizedRobotHandlingViolations || 0)),
    fieldDamageCount: Math.max(0, Number(penalties.fieldDamageCount || 0)),
    accessRestriction: penalties.accessRestriction === true,
    interference: penalties.interference === true,
    propertyViolation: penalties.propertyViolation === true
  };
}

function setWorkflow(text, kind = 'workflow-status') {
  const element = $('saveState');
  if (!element) return;
  element.className = kind;
  element.textContent = kind === 'error' ? text : '';
}

function missionStatus(mission, score) {
  if (mission === 'M3' && m3DraftIsInvalid()) return ['Conflict', 'conflict'];
  if (mission === 'M4' && m4DraftIsInvalid()) return ['Conflict', 'conflict'];
  if (score === MISSION_MAX[mission]) return ['Full Score', 'full'];
  return ['Scored', 'scored'];
}

function missionHeading(mission, name) {
  if (mission === 'M1' || mission === 'M2') return `${mission} — ${name}`;
  return `Mission ${mission.slice(1)}`;
}

function renderMissionCards() {
  const result = currentResult();
  $('missionGrid').replaceChildren(...enabledMissions().map(([mission, name]) => {
    const score = result.calculated.missionScores[mission] || 0;
    const [status, statusClass] = missionStatus(mission, score);
    const invalidM3 = mission === 'M3' && m3DraftIsInvalid();
    const invalidM4 = mission === 'M4' && m4DraftIsInvalid();
    const confirmed = !invalidM3 && !invalidM4;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `mission-card mission-${mission.toLowerCase()} ${statusClass}`;
    const image = MISSION_IMAGES[mission]
      ? `<img class="mission-image" src="${MISSION_IMAGES[mission]}" alt="${name}" />`
      : `<span class="mission-placeholder" aria-label="No mission image available">${mission}</span>`;
    card.setAttribute('aria-label', invalidM3
      ? `${mission}: ${name}, invalid draft; resolve the patient-count conflict`
      : invalidM4
        ? `${mission}: ${name}, unresolved passenger color conflict`
        : `${mission}: ${name}${confirmed ? `, ${status}` : ', not scored'}`);
    card.dataset.confirmed = String(confirmed);
    card.dataset.score = String(score);
    card.dataset.maximum = String(MISSION_MAX[mission]);
    card.innerHTML = `
      <span class="mission-id" ${mission === 'M1' ? 'aria-hidden="true"' : ''}>${mission === 'M1' ? '' : mission}</span>
      <div class="mission-figure">${image}</div>
    `;
    if (!state.scoreViewOnly) card.addEventListener('click', () => openMission(mission));
    return card;
  }));
}

function penaltyText(value) {
  return value > 0 ? `-${value} pts` : '0 pts';
}

function signatureTitle() {
  const teamNumber = registrationIdentity(state.team) || '-';
  const teamName = state.team?.name || '-';
  return `${teamNumber} · ${teamName} · acknowledgement signature`;
}

function updateSignatureTitles() {
  const title = signatureTitle();
  if ($('summarySignaturePreviewTitle')) $('summarySignaturePreviewTitle').textContent = title;
}

function updateSignaturePrompt() {
  const prompt = $('summarySignaturePrompt');
  if (prompt) prompt.hidden = Boolean(state.rawInput.studentSignature);
}

function renderSummary() {
  const result = currentResult();
  const penalties = result.calculated.penalties;
  const signature = state.rawInput.studentSignature;
  $('summaryDrawer').classList.toggle('view-mode', state.scoreViewOnly);
  updateSignatureTitles();
  $('summaryScoreTotal').textContent = summaryScoreText(result.totalScore);
  updateSignaturePrompt();
  $('summaryScoreBody').innerHTML = scoreConfirmRows(result, { includeTime: state.scoreViewOnly });
  $('summarySubmitPanel').hidden = state.scoreViewOnly || !state.team || $('scoringPage').hidden;
  updateDashboardSubmitState();
  $('summaryViewActions').hidden = !state.scoreViewOnly;
  $('summarySignaturePreview').hidden = !state.scoreViewOnly || !signature;
  $('summarySignaturePreviewImage').src = signature || '';
  if (!$('summarySubmitPanel').hidden) {
    setSummaryTimeInputs(result.calculated.completionTimeSeconds);
  }
  $('penaltySummaryTotal').textContent = penaltyText(penalties.totalGeneralPenalty);
  $('penaltySummaryTotal').classList.toggle('active', penalties.totalGeneralPenalty > 0);
  $('platformExtensionCount').textContent = String(penalties.platformExtensionCount);
  $('platformExtensionPenalty').textContent = penaltyText(penalties.platformExtensionPenalty);
  $('unauthorizedRobotHandlingViolations').textContent = String(penalties.unauthorizedRobotHandlingViolations);
  $('unauthorizedRobotHandlingPenalty').textContent = penalties.unauthorizedRobotHandlingViolations === 1 ? 'Warning / 0 pts' : penaltyText(penalties.unauthorizedRobotHandlingPenalty);
  $('fieldDamageCount').textContent = String(penalties.fieldDamageCount);
  $('fieldDamagePenalty').textContent = penaltyText(penalties.fieldDamagePenalty);
  $('accessRestrictionPenalty').textContent = penaltyText(penalties.accessRestrictionPenalty);
  $('interferencePenalty').textContent = penaltyText(penalties.interferencePenalty);
  $('propertyViolationPenalty').textContent = penaltyText(penalties.propertyViolationPenalty);
  document.querySelectorAll('[data-penalty-toggle]').forEach((button) => {
    const selected = state.rawInput.penalties[button.dataset.penaltyToggle] === (button.dataset.value === 'true');
    button.classList.toggle('selected', selected);
    button.disabled = state.scoreViewOnly;
  });
  document.querySelectorAll('[data-penalty-counter]').forEach((button) => {
    button.disabled = state.scoreViewOnly;
  });
}

function renderScoring() {
  renderMissionCards();
  renderSummary();
  const result = currentResult();
  const penalties = result.calculated.penalties;
  $('dashboard50Count').textContent = String(Number(state.rawInput.penalties.platformExtensionCount || 0));
  const dashboard5Count = $('dashboard5Count');
  if (dashboard5Count) dashboard5Count.textContent = String(Math.round((penalties.totalGeneralPenalty - penalties.platformExtensionPenalty) / 5));
  $('dashboardTotalScore').textContent = `${result.totalScore} P`;
  const officialReference = $('officialScoreReference');
  const correctionLabel = $('correctionDraftLabel');
  if (officialReference && correctionLabel) {
    const official = state.officialScoreReference;
    officialReference.hidden = correctionLabel.hidden = !state.isResubmission || !official;
    officialReference.textContent = official ? `Previous Practice Score: ${official.totalScore} pts · Revision ${official.scoreRevision}` : '';
  }
  renderReviewGuidance();
  document.querySelectorAll('#dashboardNavigation [data-dashboard-penalty-counter]').forEach((button) => {
    button.disabled = state.scoreViewOnly;
  });
  if (state.dashboardView && state.dashboardView !== 'main' && state.dashboardView !== 'summary') showDashboardView(state.dashboardView);
}

const LOCAL_SCORING_DRAFT_SCHEMA_VERSION = 1;
const LOCAL_SCORING_DRAFT_KEY = 'r4m-advanced:scoring-draft:v1';

function localScoringDraftKey(team = state.team, competitionId = state.competition?.id) {
  if (!team || !competitionId || !state.user?.id) return null;
  return `${LOCAL_SCORING_DRAFT_KEY}:${resetClient.namespace()}:${encodeURIComponent(competitionId)}:${encodeURIComponent(team.id)}:${encodeURIComponent(state.user.id)}`;
}

function readLocalScoringDraft(team = state.team) {
  const key = localScoringDraftKey(team);
  if (!key) return { record: null, error: null };
  try {
    const value = localStorage.getItem(key);
    if (!value) return { record: null, error: null };
    const record = JSON.parse(value);
    if (record?.schemaVersion !== LOCAL_SCORING_DRAFT_SCHEMA_VERSION
      || record.moduleId !== MODULE_ID
      || record.competitionId !== state.competition.id
      || record.teamId !== team.id
      || record.judgeUserId !== state.user.id
      || !record.payload?.rawInput || typeof record.payload.rawInput !== 'object') {
      return { record: null, error: null };
    }
    return { record, error: null };
  } catch (error) {
    return { record: null, error };
  }
}

function renderDraftStatus() {
  const status = $('draftSyncState');
  const submitStatus = $('submitState');
  if (!status || !submitStatus || state.submitting) return;
  if (state.localDraftOfficialSubmission) {
    if (status.textContent) status.textContent = '';
    status.title = '';
    submitStatus.className = 'workflow-status';
    submitStatus.textContent = 'Officially submitted';
    submitStatus.title = `Confirmed submission ${state.localDraftOfficialSubmission}`;
    return;
  }
  submitStatus.textContent = '';
  submitStatus.title = '';
  const localSaved = state.localDraftSaveStatus === 'saved';
  const serverSynced = state.serverDraftSyncStatus === 'synced';
  const serverFailed = state.serverDraftSyncStatus === 'failed';
  const parts = [];
  if (localSaved) parts.push('Saved in this practice tab');
  else if (state.localDraftSaveStatus === 'failed') parts.push('Local save failed');
  if (serverSynced) parts.push('server draft synchronized');
  else if (serverFailed) parts.push(`practice sync failed: ${state.serverDraftSyncError || 'unknown error'}`);
  else if (state.serverDraftSyncStatus === 'pending') parts.push('practice sync pending');
  status.className = state.localDraftSaveStatus === 'failed' || serverFailed ? 'workflow-status error' : 'workflow-status';
  const message = parts.join(' · ');
  if (status.textContent !== message) status.textContent = message;
  status.title = [state.localDraftError, state.serverDraftSyncError].filter(Boolean).join(' | ');
}

function persistLocalScoringDraft({ serverSyncStatus = 'pending', serverRevision = state.revision, serverSyncedAt = null } = {}) {
  if (!state.team || state.scoreViewOnly) return { ok: false, error: new Error('No editable team is selected') };
  if (state.officialEditBaseline && !state.correctionEdited) return { ok: true, untouched: true };
  const key = localScoringDraftKey();
  if (!key) return { ok: false, error: new Error('Draft identity scope is unavailable') };
  const modifiedAt = new Date().toISOString();
  const version = state.localDraftVersion + 1;
  const record = {
    schemaVersion: LOCAL_SCORING_DRAFT_SCHEMA_VERSION,
    moduleId: MODULE_ID,
    competitionId: state.competition.id,
    teamId: state.team.id,
    judgeUserId: state.user.id,
    judgeId: state.user.judgeId || null,
    summaryMaximumContext: state.summaryMaximumContext ? structuredClone(state.summaryMaximumContext) : null,
    payload: { rawInput: structuredClone(state.rawInput), ...(state.officialEditBaseline && state.carLotteryRecord?.selectiveReview
      ? { correctionReview: officialCorrectionReview(state.officialEditRaw, state.carLotteryDraft.identity, state.carLotteryRecord) } : {}) },
    correctionReason: state.correctionReason.trim(),
    correctionBaseSubmissionId: state.correctionBaseSubmissionId,
    carLotteryChecks: normalizeCarLotteryAssessment(state.carLotteryChecks),
    carLotteryDrawId: carLotteryDrawId(),
    lastLocalModifiedAt: modifiedAt,
    localSaveStatus: 'saved',
    localVersion: version,
    serverSyncStatus,
    serverRevision: Number.isInteger(serverRevision) ? serverRevision : 0,
    serverBaseContent: state.draftLifecycle?.serverContent,
    verifiedServerRevision: state.draftLifecycle?.verified ? state.draftLifecycle.revision : undefined,
    serverConflict: state.draftLifecycle?.conflict === true,
    ...(state.draftLifecycle?.retainedLocal ? { unreconciledDraft: state.draftLifecycle.retainedLocal } : {}),
    serverSyncedAt,
    officialSubmissionStatus: 'not-submitted',
    officialSubmissionId: null
  };
  try {
    localStorage.setItem(key, JSON.stringify(record));
    state.localDraftVersion = version;
    state.localDraftSavedAt = modifiedAt;
    state.localDraftSaveStatus = 'saved';
    state.localDraftError = '';
    state.serverDraftSyncStatus = serverSyncStatus;
    state.serverDraftSyncError = '';
    state.localDraftOfficialSubmission = null;
    renderDraftStatus();
    return { ok: true, key, version, record };
  } catch (error) {
    state.localDraftSaveStatus = 'failed';
    state.localDraftError = error instanceof Error ? error.message : String(error);
    if (serverSyncStatus === 'pending') state.serverDraftSyncStatus = 'pending';
    renderDraftStatus();
    return { ok: false, error };
  }
}

function updateLocalDraftSync(version, status, {
  serverRevision = state.revision, serverSyncedAt = null, error = '', team = state.team,
  competitionId = state.competition?.id, generation = state.teamSelectionGeneration, expectedContent = null
} = {}) {
  if (!team || !competitionId || !state.user?.id) return false;
  const key = localScoringDraftKey(team, competitionId);
  const isCurrentSelection = state.team?.id === team.id && state.competition?.id === competitionId
    && state.teamSelectionGeneration === generation;
  try {
    const record = JSON.parse(localStorage.getItem(key) || 'null');
    if (!record || record.localVersion !== version || record.teamId !== team.id
      || record.competitionId !== competitionId || record.judgeUserId !== state.user.id) return false;
    if (expectedContent !== null && r4mDraftContent({ ...record.payload, correctionReason: record.correctionReason,
      correctionBaseSubmissionId: record.correctionBaseSubmissionId }) !== expectedContent) return false;
    record.serverSyncStatus = status;
    record.serverRevision = Number.isInteger(serverRevision) ? serverRevision : record.serverRevision;
    record.serverSyncedAt = serverSyncedAt;
    record.serverSyncError = error;
    if (isCurrentSelection) record.serverConflict = state.draftLifecycle?.conflict === true;
    if (isCurrentSelection && state.draftLifecycle?.verified) record.verifiedServerRevision = state.draftLifecycle.revision;
    if (isCurrentSelection && status === 'synced') record.serverBaseContent = state.draftLifecycle?.serverContent;
    localStorage.setItem(key, JSON.stringify(record));
    if (isCurrentSelection) {
      state.serverDraftSyncStatus = status;
      state.serverDraftSyncError = error;
      renderDraftStatus();
    }
    return true;
  } catch (storageError) {
    state.localDraftSaveStatus = 'failed';
    state.localDraftError = storageError instanceof Error ? storageError.message : String(storageError);
    renderDraftStatus();
    return false;
  }
}

function markLocalDraftOfficiallySubmitted(submissionId) {
  const key = localScoringDraftKey();
  if (!key) return false;
  try {
    const record = JSON.parse(localStorage.getItem(key) || 'null');
    if (!record || record.teamId !== state.team?.id || record.competitionId !== state.competition?.id
      || record.judgeUserId !== state.user?.id) return false;
    record.officialSubmissionStatus = 'submitted';
    record.officialSubmissionId = submissionId;
    record.officiallySubmittedAt = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(record));
    state.localDraftOfficialSubmission = submissionId;
    renderDraftStatus();
    return true;
  } catch (error) {
    state.localDraftSaveStatus = 'failed';
    state.localDraftError = error instanceof Error ? error.message : String(error);
    renderDraftStatus();
    return false;
  }
}

function invalidateSignatureAcknowledgement() {
  if (!state.rawInput.studentSignature) return;
  state.rawInput.studentSignature = null;
  const canvas = $('summarySignatureCanvas');
  if (canvas) {
    canvas.dataset.signed = '';
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }
  const preview = $('summarySignaturePreviewImage');
  if (preview) preview.removeAttribute('src');
  updateSignaturePrompt();
  updateDashboardSubmitState();
}

function correctionSubmissionBlocker() {
  const baseline = state.officialEditBaseline;
  if (!state.isResubmission || !baseline) return null;
  // Keep the existing journal recovery path available; these guards apply to a new correction.
  try { if (pendingR4MSubmission(submissionScope())) return null; }
  catch { return 'Previous submission recovery cannot be read. Reload without clearing device data.'; }
  try {
    if (baseline.operationType === 'NORMAL' && !officialCorrectionChanged(state.officialEditRaw,
      state.rawInput, baseline.carLotteryChecks, state.carLotteryChecks)) return 'No scoring or competition data changed. No new Official revision will be created.';
  } catch { return 'Complete valid scoring inputs before submitting. Your draft is preserved.'; }
  if (state.officialEditRaw?.studentSignature && state.rawInput.studentSignature === state.officialEditRaw.studentSignature)
    return 'A new student signature is required. Sign the corrected score in Summary.';
  return null;
}

function zeroScoreCorrectionInput() {
  const missions = calculateScore({ missions: { M4: { m4ScoringModelRevision: M4_SCORING_MODEL_REVISION,
    vehicleCount: 0, vehicle1BlackPassengers: 0, vehicle1WhitePassengers: 0,
    vehicle2BlackPassengers: 0, vehicle2WhitePassengers: 0 } } }).calculated.missions;
  return { missions, penalties: defaultPenalties(), completionTimeSeconds: 0, totalRobotWeight: 0, studentSignature: null };
}

function m4ScoringReviewBlocker() {
  try { if (state.team && pendingR4MSubmission(submissionScope())) return null; }
  catch { return 'Previous submission recovery cannot be read. Reload without clearing device data.'; }
  try { assertCurrentM4ScoringModel(state.rawInput); return null; }
  catch { return 'Review Mission 4 using its existing vehicle/passenger controls before submitting. Saved values are preserved.'; }
}

function updateDashboardSubmitState() {
  const button = $('dashboardSubmitButton');
  const restriction = $('dashboardSubmitRestriction');
  if (!button || !restriction) return;
  const approved = state.competition?.moduleId === MODULE_ID && state.competition?.ruleVersion === RULE_VERSION;
  const signaturePresent = typeof state.rawInput.studentSignature === 'string'
    && state.rawInput.studentSignature.startsWith('data:image/png;base64,');
  const acknowledged = signaturePresent;
  const correctionBlocker = m4ScoringReviewBlocker() || correctionSubmissionBlocker();
  const available = Boolean(state.team && !state.scoreViewOnly);
  button.hidden = !available;
  const lotteryAvailable = !state.lottery?.error && Boolean(carLotteryDrawId());
  const assessmentReview = Boolean(state.carLotteryRecord?.reviewKeys?.length);
  const submissionBlocked = !approved || !lotteryAvailable || Boolean(state.carLotteryLocalError) || assessmentReview || !acknowledged || Boolean(correctionBlocker);
  button.disabled = submissionBlocked;
  button.setAttribute('aria-disabled', String(submissionBlocked));
  restriction.hidden = !available || !submissionBlocked;
  restriction.textContent = !approved
    ? 'Official submission is unavailable for this rule version.'
    : !lotteryAvailable
      ? 'Car Lottery is unavailable. Return to Team List and reopen, or ask Admin/Printer to check the draw.'
    : state.carLotteryLocalError
      ? state.carLotteryLocalError
    : assessmentReview
      ? `M2 — ${m2ReviewNames(state.carLotteryRecord)} needs review. Select Review M2 to confirm counts.`
    : correctionBlocker
      ? correctionBlocker
      : 'A fresh signature acknowledging the displayed score is required in Summary before submission.';
}

function scheduleSave({ preserveSignatureAcknowledgement = false } = {}) {
  if (!state.team || state.scoreViewOnly) return;
  state.correctionEdited = true;
  if (!preserveSignatureAcknowledgement) invalidateSignatureAcknowledgement();
  persistLocalScoringDraft();
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveDraft, 180);
}

async function saveDraft() {
  if (!state.team || state.scoreViewOnly) return;
  if (state.officialEditBaseline && !state.correctionEdited) return { ok: true, untouched: true };
  if (state.saveInFlight) {
    const lifecycle = state.draftLifecycle;
    if (state.saveInFlightScope !== lifecycle) {
      await state.saveInFlight;
      if (state.draftLifecycle === lifecycle && !state.scoreViewOnly) return saveDraft();
      return;
    }
    state.saveQueued = true;
    return state.saveInFlight;
  }
  if (m3DraftIsInvalid()) {
    const localDraft = persistLocalScoringDraft({ serverSyncStatus: 'failed' });
    if (localDraft.ok) updateLocalDraftSync(localDraft.version, 'failed', { error: 'Mission 3 input conflict; preserved locally and not sent to the server.' });
    return { ok: false, error: new Error('Mission 3 input conflict; draft preserved locally.') };
  }
  if (m4DraftIsInvalid()) {
    const localDraft = persistLocalScoringDraft({ serverSyncStatus: 'failed' });
    if (localDraft.ok) updateLocalDraftSync(localDraft.version, 'failed', { error: 'Mission 4 color-count conflict; preserved locally and not sent to the server.' });
    return { ok: false, error: new Error('Mission 4 input conflict; draft preserved locally.') };
  }
  state.saveInFlightScope = state.draftLifecycle;
  const pending = (async () => {
    const lifecycle = state.draftLifecycle;
    const generation = state.teamSelectionGeneration;
    const currentSelection = () => lifecycle && state.draftLifecycle === lifecycle
      && state.teamSelectionGeneration === generation && state.team?.id === lifecycle.scope.teamId
      && !resetClient.blocked && state.session?.id === lifecycle.resetIdentity?.sessionId
      && resetClient.identity?.generation === lifecycle.resetIdentity?.generation
      && state.user?.id === lifecycle.scope.userId && state.competition?.id === lifecycle.scope.competitionId
      && (state.competition.ruleVersion || RULE_VERSION) === lifecycle.scope.ruleVersion && !state.scoreViewOnly;
    do {
      state.saveQueued = false;
      const team = state.team;
      const competition = state.competition;
      if (!team || !competition || !currentSelection()) return;
      if (m3DraftIsInvalid() || m4DraftIsInvalid()) {
        const saved = persistLocalScoringDraft({ serverSyncStatus: 'failed' });
        if (saved.ok) updateLocalDraftSync(saved.version, 'failed', { error: 'Invalid mission input; draft preserved locally and not sent to the server.' });
        return;
      }
      const assessmentGeneration = state.carLotteryEditGeneration;
      const assessmentCurrent = () => assessmentGeneration === state.carLotteryEditGeneration;
      const m1Generation = state.m1DraftGeneration;
      const m1WasDirty = state.m1DraftDirty;
      const rawInput = structuredClone(state.rawInput);
      const localDraft = persistLocalScoringDraft();
      const scoreResult = currentResult();
      const payload = { rawInput, calculated: scoreResult.calculated, totalScore: scoreResult.totalScore,
        ...(state.officialEditBaseline && state.carLotteryRecord?.selectiveReview
          ? { correctionReview: officialCorrectionReview(state.officialEditRaw, state.carLotteryDraft.identity, state.carLotteryRecord) } : {}),
        ...(state.isResubmission ? { correctionReason: state.correctionReason.trim(),
          correctionBaseSubmissionId: state.correctionBaseSubmissionId } : {}) };
      const content = r4mDraftContent(payload);
      let attemptedPost = false;
      let postBaseContent = lifecycle.serverContent;
      const accept = draft => {
        lifecycle.observe(draft);
        if (lifecycle.serverContent !== content) {
          lifecycle.conflict = true;
          throw new Error('DRAFT_CONTENT_CONFLICT: local and server drafts differ; both preserved');
        }
        lifecycle.conflict = false;
        if (currentSelection()) state.revision = lifecycle.revision;
        if (currentSelection() && !assessmentCurrent()) {
          // A previously sent write can advance the verified baseline, never the newer local inputs.
          persistLocalScoringDraft({ serverSyncStatus: 'pending', serverRevision: lifecycle.revision });
          return;
        }
        if (localDraft.ok && currentSelection()) updateLocalDraftSync(localDraft.version, 'synced', {
          serverRevision: lifecycle.revision, serverSyncedAt: draft.updatedAt || new Date().toISOString(),
          team, competitionId: competition.id, generation, expectedContent: content
        });
      };
      try {
        if (!lifecycle.verified) throw new Error('DRAFT_BASELINE_UNVERIFIED');
        const previousContent = lifecycle.serverContent;
        const latest = await api(`/api/drafts/latest?teamId=${encodeURIComponent(team.id)}&moduleId=${MODULE_ID}&ruleVersion=${encodeURIComponent(competition.ruleVersion || RULE_VERSION)}`, { cache: 'no-store' });
        if (!currentSelection()) return;
        lifecycle.observe(latest);
        state.revision = lifecycle.revision;
        if (!assessmentCurrent()) return;
        if (!latest && content === lifecycle.emptyContent) {
          updateLocalDraftSync(localDraft.version, 'synced', { serverRevision: 0, team, competitionId: competition.id, generation, expectedContent: content });
        } else if (!lifecycle.canWrite(previousContent, content)) {
          accept(latest);
        } else {
          // The wire revision is the verified base + 1. Never advance the base
          // optimistically, or retry divergent content after a 409.
          attemptedPost = true;
          postBaseContent = lifecycle.serverContent;
          const draft = await api('/api/drafts', {
            method: 'POST',
            body: {
              eventId: team.eventId,
              competitionId: team.competitionId,
              categoryId: team.categoryId,
              teamId: team.id,
              moduleId: MODULE_ID,
              ruleVersion: competition.ruleVersion || RULE_VERSION,
              payload,
              revision: lifecycle.revision + 1
            }
          });
          accept(draft);
        }
        if (!currentSelection() || !assessmentCurrent()) return;
        if (m1WasDirty && m1Generation === state.m1DraftGeneration) {
          state.m1DraftDirty = false;
        }
        setWorkflow();
      } catch (error) {
        if (!currentSelection()) return;
        // Also resolve a lost response against the exact sent snapshot before
        // allowing queued edits to use its new revision.
        if (attemptedPost && (error.message === 'DRAFT_REVISION_CONFLICT' || !error.status || error.status >= 500)) {
          try {
            const latest = await api(`/api/drafts/latest?teamId=${encodeURIComponent(team.id)}&moduleId=${MODULE_ID}&ruleVersion=${encodeURIComponent(competition.ruleVersion || RULE_VERSION)}`, { cache: 'no-store' });
            if (!currentSelection()) return;
            lifecycle.observe(latest);
            state.revision = lifecycle.revision;
            if (lifecycle.serverContent === content) {
              accept(latest);
              if (state.saveQueued) continue;
              setWorkflow();
              return;
            }
            if (error.message === 'DRAFT_REVISION_CONFLICT' || lifecycle.serverContent !== postBaseContent) {
              lifecycle.conflict = true;
              error = new Error('DRAFT_CONTENT_CONFLICT: local and server drafts differ; both preserved');
            }
          } catch (readError) {
            error = readError;
          }
        }
        state.saveQueued = false;
        const detail = error.message || 'Unknown server error';
        if (localDraft.ok) {
          updateLocalDraftSync(state.localDraftVersion, 'failed', { error: detail, team, competitionId: competition.id, generation });
        } else if (currentSelection()) {
          state.serverDraftSyncStatus = 'failed';
          state.serverDraftSyncError = detail;
          renderDraftStatus();
        }
        if (!currentSelection()) return;
        if (!m1WasDirty && !state.m1DraftDirty) setWorkflow(`Auto save failed: ${detail}`, 'error');
        return;
      }
    } while (state.saveQueued);
  })();
  state.saveInFlight = pending;
  try {
    await pending;
  } finally {
    if (state.saveInFlight === pending) {
      state.saveInFlight = null;
      // Assessment-only changes cancel their queue. A later Main Scoring edit
      // may still have queued a legitimate save while the old read was pending.
      if (state.saveQueued && state.draftLifecycle === state.saveInFlightScope
        && state.team?.id === state.draftLifecycle?.scope.teamId && !state.scoreViewOnly) {
        state.saveQueued = false;
        await saveDraft();
      }
    }
  }
}

function stopHeartbeat() {
  clearInterval(state.lockTimer);
  state.lockTimer = null;
}

function startHeartbeat() {
  stopHeartbeat();
  state.lockTimer = setInterval(() => {
    if (!state.team) return stopHeartbeat();
    api('/api/locks/heartbeat', { method: 'POST', body: { teamId: state.team.id } }).catch(() => {});
  }, 10000);
}

async function ensureLock(teamId = state.team.id, isCurrent = () => true) {
  const check = () => {
    if (!isCurrent()) throw new Error('R4M_RECOVERY_SCOPE_CHANGED');
  };
  check();
  await api('/api/locks/heartbeat', { method: 'POST', body: { teamId } }).catch(async () => {
    check();
    await api('/api/locks/acquire', { method: 'POST', body: { teamId } });
  });
  check();
}

async function loadTeams(initializing = false) {
  let teams;
  let inspections;
  let scoreRows;
  if (state.user?.role === 'JUDGE') {
    const path = `/api/judge/roster?assignmentId=${encodeURIComponent(state.assignment.id)}`;
    const roster = await (initializing ? initializationRequest(path, 'Assigned teams') : api(path));
    teams = roster.teams;
    if(roster.competition){state.competition={...state.competition,...roster.competition};const current=state.competitions.find(c=>c.id===roster.competition.id);if(current)Object.assign(current,roster.competition);}
    inspections = roster.inspections;
    scoreRows = roster.rows;
  } else {
    const [teamList, inspectionList, results] = await Promise.all([
      api(`/api/teams?competitionId=${state.competition.id}`),
      api(`/api/inspections?competitionId=${state.competition.id}`).catch(() => []),
      api(`/api/modules/${MODULE_ID}/results?competitionId=${encodeURIComponent(state.competition.id)}`)
    ]);
    teams = teamList;
    inspections = inspectionList;
    scoreRows = results.rows;
  }
  state.teams = teams.filter((team) => team.active).sort(teamSort);
  state.teamScores = Object.fromEntries((scoreRows || []).map((row) => [row.teamId, row]));
  state.inspectionLatest = Object.fromEntries(inspections.map((record) => [record.teamId, record]));
  $('competitionArea').textContent = assignmentAreaLabel(state.teams);
  renderTeamList();
}

async function activateSelectedAssignment() {
  const selected = state.assignment;
  if (state.user?.role !== 'JUDGE' || !selected) return selected;
  if (selected.userId !== state.user.id || !selected.active) {
    throw new Error('ASSIGNMENT_NOT_AUTHORIZED');
  }
  if (state.session?.activeAssignmentId === selected.id) return selected;

  const confirmed = await api('/api/session/assignment', {
    method: 'POST',
    body: { assignmentId: selected.id }
  });
  if (!confirmed || confirmed.id !== selected.id || confirmed.userId !== state.user.id || !confirmed.active) {
    throw new Error('ASSIGNMENT_ACTIVATION_MISMATCH');
  }
  state.assignment = confirmed;
  state.session = {
    ...state.session,
    activeAssignmentId: confirmed.id,
    eventId: confirmed.eventId,
    activeTeamId: null,
    activeDraftId: null
  };
  return confirmed;
}

function assignmentForTeam(team) {
  if (state.user?.role !== 'JUDGE') return state.assignment;
  const candidates = state.assignments.filter((assignment) => assignment.active && assignment.userId === state.user.id
    && assignment.eventId === team.eventId && assignment.competitionId === team.competitionId
    && (!assignment.categoryId || assignment.categoryId === team.categoryId)
    && (assignment.teamIds == null || (Array.isArray(assignment.teamIds) && assignment.teamIds.includes(team.id))));
  return candidates.find((assignment) => assignment.id === state.session?.activeAssignmentId)
    || candidates.find((assignment) => assignment.categoryId === team.categoryId && assignment.teamIds?.includes(team.id))
    || candidates.find((assignment) => assignment.categoryId === team.categoryId)
    || candidates.find((assignment) => assignment.teamIds?.includes(team.id))
    || candidates[0]
    || null;
}

async function activateAssignmentForTeam(team, attempt) {
  if (state.user?.role !== 'JUDGE') return true;
  while (state.assignmentActivationInFlight) {
    const pending = state.assignmentActivationInFlight;
    await pending.catch(() => {});
    if (state.teamOpenAttempt !== attempt) return false;
  }
  if (state.teamOpenAttempt !== attempt) return false;
  const selected = assignmentForTeam(team);
  if (!selected) throw new Error('TEAM_ASSIGNMENT_NOT_AUTHORIZED');
  state.assignment = selected;
  const competition = state.competitions.find((item) => item.id === selected.competitionId);
  if (!competition || competition.moduleId !== MODULE_ID || competition.id !== team.competitionId
    || selected.eventId !== team.eventId) throw new Error('TEAM_ASSIGNMENT_SCOPE_MISMATCH');
  state.competition = competition;
  if (resetClient.identity?.competitionId !== competition.id) await resetClient.authorize(competition.id, state.session.id, rawApi);
  if (state.session?.activeAssignmentId === selected.id) return true;
  const pending = activateSelectedAssignment();
  state.assignmentActivationInFlight = pending;
  try {
    await pending;
  } finally {
    if (state.assignmentActivationInFlight === pending) state.assignmentActivationInFlight = null;
  }
  return state.teamOpenAttempt === attempt && state.session?.activeAssignmentId === selected.id;
}

async function refreshCompetitionForTeam(team, attempt) {
  const competitions = await api('/api/competitions');
  if (!isCurrentTeamOpen(attempt, team.id)) return false;
  const competition = competitions.find((item) => item.id === team.competitionId);
  if (!competition || competition.moduleId !== MODULE_ID) throw new Error('R4M_ADVANCED_COMPETITION_NOT_AVAILABLE');
  state.competitions = competitions;
  state.competition = competition;
  return true;
}

function isCurrentTeamOpen(attempt, teamId) {
  return state.teamOpenAttempt === attempt && state.teamSelectionTargetId === teamId;
}

function waitForAssignmentActivationRetry(initialError) {
  if (!document.getElementById('r4m-assignment-activation-style')) {
    const style = document.createElement('style');
    style.id = 'r4m-assignment-activation-style';
    style.textContent = `
      .r4m-assignment-activation-screen{position:fixed;inset:0;z-index:1001;display:grid;place-items:center;padding:24px;background:var(--page-bg,#f5f7fb);overflow:auto}
      .r4m-assignment-activation-panel{width:min(680px,100%);background:#fff;border:1px solid #d9e1ea;border-radius:18px;box-shadow:0 12px 40px #172b4d1c;padding:28px}
      .r4m-assignment-activation-panel h1{margin:0 0 18px;font-size:clamp(1.7rem,4vw,2.35rem)}
      .r4m-assignment-activation-panel .error{margin:0 0 24px}
      .r4m-assignment-activation-actions{display:flex;justify-content:space-between;gap:12px}
      .r4m-assignment-activation-actions button{min-height:44px;padding:0 20px;border-radius:10px;font:inherit;font-weight:800;cursor:pointer}
      .r4m-assignment-activation-retry{background:#1677df;border:1px solid #1677df;color:#fff}
      .r4m-assignment-activation-logout{background:#fff;border:1px solid #cbd5e1;color:#334155}
      @media(max-width:520px){.r4m-assignment-activation-screen{padding:14px}.r4m-assignment-activation-panel{padding:22px 18px;border-radius:14px}.r4m-assignment-activation-actions button{flex:1;padding:0 12px}}
    `;
    document.head.append(style);
  }
  const screen = document.createElement('section');
  screen.className = 'r4m-assignment-activation-screen';
  screen.setAttribute('role', 'alertdialog');
  screen.setAttribute('aria-modal', 'true');
  screen.setAttribute('aria-labelledby', 'r4m-assignment-activation-title');
  const panel = document.createElement('div');
  panel.className = 'r4m-assignment-activation-panel';
  const title = document.createElement('h1');
  title.id = 'r4m-assignment-activation-title';
  title.textContent = 'Assignment not activated';
  const message = document.createElement('p');
  message.className = 'error';
  const retry = document.createElement('button');
  retry.className = 'r4m-assignment-activation-retry';
  retry.type = 'button';
  retry.textContent = 'Retry';
  const logout = document.createElement('button');
  logout.className = 'r4m-assignment-activation-logout';
  logout.type = 'button';
  logout.textContent = 'Logout';
  const actions = document.createElement('div');
  actions.className = 'r4m-assignment-activation-actions';
  actions.append(logout, retry);
  panel.append(title, message, actions);
  screen.append(panel);
  document.body.append(screen);

  const describeError = error => {
    const detail = error?.message || 'UNKNOWN_ERROR';
    message.textContent = `The server could not confirm this Judge assignment (${detail}). Scoring is locked and local Draft data is preserved. Retry after the assignment issue is resolved.`;
  };
  describeError(initialError);

  return new Promise(resolve => {
    retry.addEventListener('click', async () => {
      retry.disabled = true;
      try {
        await activateSelectedAssignment();
        screen.remove();
        resolve(true);
      } catch (error) {
        describeError(error);
        retry.disabled = false;
      }
    });
    logout.addEventListener('click', async () => {
      logout.disabled = true;
      screen.remove();
      await logoutWithConfirmation();
      resolve(false);
    });
  });
}

async function boot() {
  const params = new URLSearchParams(location.search);
  const reviewMode = params.get('review') === '1';
  const reads = await Promise.allSettled([
    initializationRequest('/api/assignments', 'Judge assignments'),
    initializationRequest('/api/competitions', 'Competition configuration'),
    initializationRequest('/api/categories', 'Competition categories')
  ]);
  const failed = reads.find((read) => read.status === 'rejected');
  if (failed) throw failed.reason;
  [state.assignments, state.competitions, state.categories] = reads.map((read) => read.value);
  const r4mAssignments = state.assignments.filter((assignment) => {
    const competition = state.competitions.find((item) => item.id === assignment.competitionId);
    return assignment.active && competition?.moduleId === MODULE_ID;
  });
  const canReviewWithoutAssignment = reviewMode && ['ADMIN', 'HEAD_JUDGE'].includes(state.user?.role);
  if (!r4mAssignments.length && !canReviewWithoutAssignment) throw new Error('This ID has no R4M Advanced assignment');
  state.assignment = r4mAssignments.find((item) => item.id === state.session?.activeAssignmentId) || r4mAssignments[0] || null;
  state.competition = state.assignment
    ? state.competitions.find((item) => item.id === state.assignment.competitionId)
    : state.competitions.find((item) => item.moduleId === MODULE_ID);
  if (!state.competition) throw new Error('R4M Advanced competition not found');
  await resetClient.authorize(state.competition.id, state.session.id,
    (path, options) => initializationRequest(path, 'Competition reset authorization', options, rawApi));
  $('competitionTitle').textContent = 'R4M Advanced';
  $('judgeName').textContent = `${state.user.displayName} (${state.user.judgeId})`;
  await loadTeams(true);
  if (!EMBEDDED_REVIEW && state.user?.role === 'JUDGE') {
    if (state.session?.activeAssignmentId !== state.assignment.id) {
      sessionStorage.removeItem(assignmentConfirmationKey(MODULE_ID, state.user.id, state.session?.id));
    }
    const accepted = await showJudgeAssignmentConfirmation({
      moduleId: MODULE_ID, user: state.user, assignment: state.assignment, competition: state.competition,
      sessionId: state.session?.id, extraFields: [
        { label: 'Competition Area', value: [...new Set(state.teams.map((team) => team.metadata?.competitionField || team.metadata?.field).filter(Boolean))].join(', ') || '-' },
        { label: 'Assigned Teams', value: `${state.teams.length} Teams` }
      ],
      onLogout: logoutWithConfirmation
    });
    if (!accepted) return;
    try {
      await activateSelectedAssignment();
    } catch (error) {
      const activated = await waitForAssignmentActivationRetry(error);
      if (!activated) return;
    }
  }
  const directTeamId = params.get('teamId');
  if (directTeamId) {
    const team = state.teams.find((item) => item.id === directTeamId);
    if (team) {
      if (params.get('review') === '1') await viewTeamScore(team);
      else await openTeam(team);
      return;
    }
  }
  const resume = inspectionEnabled() ? readInspectionResume() : null;
  if (resume?.competitionId === state.competition?.id) {
    const team = state.teams.find((item) => item.id === resume.teamId);
    if (team) {
      await openInspection(team);
      return;
    }
    forgetInspectionTeam();
  }
  show('teams');
}

async function login(event) {
  event.preventDefault();
  if (initializationInFlight || loginInFlight) return;
  loginInFlight = true;
  const submit = $('loginForm').querySelector('button[type="submit"]');
  submit.disabled = true;
  $('loginError').textContent = '';
  showInitializationLoading('Signing in...');
  let authenticated = false;
  try {
    const data = await api('/api/auth/login', { method: 'POST', body: { judgeId: $('loginId').value.trim(), pin: $('loginPin').value } });
    clearLoggedOut();
    state.user = data.user;
    state.session = data.session;
    authenticated = true;
    showInitializationLoading();
    await boot();
  } catch (error) {
    if (isMissingSession(error) || error.message === 'JUDGE_SESSION_ALREADY_ACTIVE') {
      show('login');
      $('loginError').textContent = error.message;
    } else {
      if (!authenticated) error.initializationStage = 'Sign-in confirmation';
      showInitializationFailure(error);
    }
  } finally {
    loginInFlight = false;
    submit.disabled = false;
  }
}

function restore() {
  if (initializationInFlight) return initializationInFlight;
  if (loginInFlight) return;
  initializationInFlight = (async () => {
    showInitializationLoading();
    if (isLoggedOut() && !EMBEDDED_REVIEW) {
      expireSessionCookie();
      show('login');
      return;
    }
    try {
      const data = await initializationRequest('/api/session/restore', 'Session validation');
      if (EMBEDDED_REVIEW) clearLoggedOut();
      state.user = data.user;
      state.session = data.session;
      await boot();
    } catch (error) {
      if (EMBEDDED_REVIEW) {
        document.body.classList.add('score-view-only');
        document.body.innerHTML = `<main class="r4m-embedded-error"><h1>Score review unavailable</h1><p>${escapeHtml(error.message || 'Session expired')}</p></main>`;
      } else if (isMissingSession(error)) {
        state.user = null;
        state.session = null;
        show('login');
      } else {
        showInitializationFailure(error);
      }
    }
  })().finally(() => { initializationInFlight = null; });
  return initializationInFlight;
}

function teamSequenceNumber(team) {
  return Math.max(1, state.teams.findIndex((item) => item.id === team.id) + 1);
}

function populateScoreTeamHeader(team) {
  applyTeamTone(team);
  const meta = teamMeta(team);
  const teamName = team.name || '-';
  $('dashboardOrder').textContent = String(teamSequenceNumber(team));
  $('competitionField').textContent = meta.competitionField || '-';
  $('seatNumber').textContent = meta.tableNumber || '-';
  $('teamNumber').textContent = team.teamNumber || '-';
  presentRegistrationHeader($('teamNumber'),team,state.competition,state.teams);
  $('teamName').textContent = teamName;
  $('scoreCompetitionArea').textContent = `Competition Area: ${teamArea(team) || 'Not specified'}`;
  $('dashboardJudgeName').textContent = state.user?.displayName || state.user?.judgeId || '-';
  requestAnimationFrame(fitTeamNameHeader);
}

// Presentation only: measure the current type, then share the existing name tracks.
// Keep Order, Table Number and the red X tracks unchanged.
function fitTeamNameHeader() {
  for (const grid of document.querySelectorAll('.score-header .team-grid')) {
    if (!grid.getBoundingClientRect().width) continue;
    grid.classList.remove('team-name-medium', 'team-name-long');
    const header = grid.closest('.score-header');
    if (header.style.getPropertyValue('--judge-header-columns')) {
      const style = getComputedStyle(header);
      const width = header.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      // The existing X track is 6% with a 44px minimum. Reclaim it for names,
      // keeping Order and Table exactly the same width as their X-ON tracks.
      const existingGridWidth = width - Math.max(44, width * .06);
      grid.style.setProperty('--order-track', `${existingGridWidth * .0638}px`);
      grid.style.setProperty('--table-track', `${existingGridWidth * .1596}px`);
    } else {
      grid.style.removeProperty('--order-track'); grid.style.removeProperty('--table-track');
    }
    const cells = [grid.querySelector('.dashboard-team-number-cell'), grid.querySelector('.team-name-cell')];
    const canvas = fitTeamNameHeader.canvas ||= document.createElement('canvas');
    const context = canvas.getContext('2d');
    const demand = cells.map(cell => {
      if (cell.hidden) return 0;
      const cellStyle = getComputedStyle(cell);
      return Math.max(...[...cell.children].map(node => {
        const style = getComputedStyle(node);
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return context.measureText(node.textContent || '').width;
      })) + parseFloat(cellStyle.paddingLeft) + parseFloat(cellStyle.paddingRight) + 2;
    });
    const available = grid.clientWidth - grid.querySelector('.dashboard-order-cell').getBoundingClientRect().width
      - grid.querySelector('.dashboard-table-cell').getBoundingClientRect().width;
    // Preserve the accepted single-line allocation whenever both names already fit.
    const fitsOriginal = demand[0] <= grid.clientWidth * .234 && demand[1] <= grid.clientWidth * .5426;
    let weights = fitsOriginal ? [23.4, 54.26] : demand.map(value => Math.min(value, available));
    if (!fitsOriginal) {
      // A short field keeps the width it actually needs; its neighbour uses the rest.
      if (demand[0] <= available / 2) weights = [demand[0], available - demand[0]];
      else if (demand[1] <= available / 2) weights = [available - demand[1], demand[1]];
    }
    grid.style.setProperty('--identity-share', `${weights[0]}fr`);
    grid.style.setProperty('--team-share', `${weights[1]}fr`);
    for (const cell of cells) {
      const value = cell.querySelector('.info-value');
      const clipped = !cell.hidden && value.scrollHeight > value.clientHeight + 1;
      if (clipped) {
        cell.setAttribute('role', 'button');
        cell.tabIndex = 0;
        cell.setAttribute('aria-haspopup', 'dialog');
        cell.setAttribute('aria-label', `${cell.querySelector('.info-label').textContent}: ${value.textContent}. Read full name`);
      } else {
        for (const attr of ['role', 'tabindex', 'aria-haspopup', 'aria-label']) cell.removeAttribute(attr);
      }
      if (!cell.dataset.fullNameBound) {
        cell.dataset.fullNameBound = 'true';
        const open = () => { if (cell.getAttribute('role') === 'button') showHeaderName(value); };
        cell.addEventListener('click', open);
        cell.addEventListener('keydown', event => {
          if (['Enter', ' '].includes(event.key) && cell.getAttribute('role') === 'button') { event.preventDefault(); open(); }
        });
      }
    }
  }
}

function showHeaderName(value) {
  let dialog = document.querySelector('.team-name-disclosure');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'team-name-disclosure';
    dialog.setAttribute('aria-labelledby', 'fullTeamNameTitle');
    const title = document.createElement('h2'); title.id = 'fullTeamNameTitle';
    const text = document.createElement('p');
    const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close';
    close.addEventListener('click', () => dialog.close());
    dialog.append(title, text, close); document.body.append(dialog);
  }
  dialog.querySelector('h2').textContent = value.closest('.info-cell').querySelector('.info-label').textContent;
  dialog.querySelector('p').textContent = value.textContent;
  dialog.showModal();
}


async function loadScorePayload(team, { includeDraft = true, selectionGeneration = state.teamSelectionGeneration } = {}) {
  const inspectionRequest = api(`/api/inspections?teamId=${team.id}`).catch(() => null);
  let submittedScore;
  try {
    submittedScore = await api(`/api/submissions?teamId=${team.id}&moduleId=${MODULE_ID}${state.isResubmission ? '&official=1&editBaseline=1' : ''}`);
    if (submittedScore && !submittedScore.editBaseline) {
      submittedScore = await api(`/api/submissions?teamId=${encodeURIComponent(team.id)}&moduleId=${MODULE_ID}&official=1&editBaseline=1`, { cache: 'no-store' });
    }
  } catch (cause) {
    if (state.team?.id !== team.id || state.teamSelectionGeneration !== selectionGeneration) return null;
    const error = new Error('SCORE_LOAD_FAILED');
    error.cause = cause;
    error.status = cause?.status;
    error.kind = cause?.status ? 'http' : 'network';
    throw error;
  }
  const inspection = await inspectionRequest;
  if (state.team?.id !== team.id || state.teamSelectionGeneration !== selectionGeneration) return null;
  if ((state.isResubmission && !submittedScore) || (submittedScore && !submittedScore.submissionId)) {
    throw Object.assign(new Error('SCORE_LOAD_FAILED'), { kind: 'invalid-response' });
  }
  const zeroScore = submittedScore?.payload?.operationType === 'ZERO_SCORE';
  if (zeroScore && (submittedScore.teamId !== team.id || submittedScore.competitionId !== team.competitionId
    || submittedScore.moduleId !== MODULE_ID || !submittedScore.submissionId
    || submittedScore.payload.totalScore !== 0 || !submittedScore.payload.runId || !submittedScore.payload.resultId
    || !Number.isSafeInteger(submittedScore.payload.runRevision) || submittedScore.payload.runRevision < 1
    || !Number.isSafeInteger(submittedScore.payload.scoreRevision) || submittedScore.payload.scoreRevision < 1)) {
    const error = new Error('SCORE_LOAD_FAILED');
    error.details = 'ZERO_SCORE response did not contain a matching authoritative result';
    error.kind = 'invalid-response';
    throw error;
  }
  if (submittedScore && !zeroScore && !submittedScore.payload?.rawInput) {
    const error = new Error('SCORE_LOAD_FAILED');
    error.details = 'Submitted score response did not contain rawInput';
    error.kind = 'invalid-response';
    throw error;
  }
  const inspectionWeight = inspection?.latest?.payload ? inspectionWeightTotal(inspection.latest.payload) : null;
  const lifecycle = new R4MDraftLifecycle({ teamId: team.id, competitionId: state.competition.id,
    categoryId: team.categoryId, userId: state.user.id, moduleId: MODULE_ID,
    ruleVersion: state.competition.ruleVersion || RULE_VERSION });
  lifecycle.resetIdentity = resetClient.identity;
  let serverDraft = null;
  if (includeDraft) {
    try {
      serverDraft = await api(`/api/drafts/latest?teamId=${encodeURIComponent(team.id)}&moduleId=${MODULE_ID}&ruleVersion=${encodeURIComponent(lifecycle.scope.ruleVersion)}`, { cache: 'no-store' });
      if (state.team?.id !== team.id || state.teamSelectionGeneration !== selectionGeneration) return null;
      lifecycle.observe(serverDraft);
    } catch (cause) {
      const error = new Error('SCORE_LOAD_FAILED');
      error.cause = cause;
      error.kind = cause?.status ? 'http' : 'network';
      throw error;
    }
  } else lifecycle.observe(null);
  const local = readLocalScoringDraft(team);
  if (submittedScore?.submissionId) {
    const identity = carLotteryDraftIdentity({ competition: state.competition, team, judgeId: state.user.id,
      sessionId: state.session.id, resetIdentity: resetClient.identity, lottery: state.lottery,
      context: state.lotteryContext, teamResult: state.teamScores?.[team.id], submissionId: submittedScore.submissionId });
    const baseline = validateOfficialEditBaseline(submittedScore, identity, resetClient.identity);
    const raw = zeroScore ? { missions: calculateScore().calculated.missions, penalties: defaultPenalties(), completionTimeSeconds: 0, totalRobotWeight: 0, studentSignature: null }
      : structuredClone(submittedScore.payload.rawInput);
    if (local.error) throw officialCorrectionError('unreadable local draft');
    const correction = inspectOfficialCorrectionDrafts(submittedScore.submissionId, raw, local.record, serverDraft, baseline.operationType, { identity, checks: baseline.carLotteryChecks, lifecycle });
    state.officialEditRaw = structuredClone(raw);
    state.resumedCarLotteryReview = correction.assessment || null;
    // Retain the stable empty Official baseline and any existing correction proof.
    // Only a newly opened ZERO_SCORE correction has no historical M4 input to review.
    state.rawInput = correction.rawInput || (zeroScore && correction.status === 'NEW' ? zeroScoreCorrectionInput() : raw);
    state.localDraftVersion = local.record?.localVersion || 0;
    state.draftLifecycle = lifecycle;
    state.revision = lifecycle.revision;
    state.correctionReason = correction.reason;
    state.correctionBaseSubmissionId = submittedScore.submissionId;
    state.officialEditBaseline = baseline;
    state.officialScoreReference = Object.freeze({ totalScore: submittedScore.payload.totalScore,
      scoreRevision: baseline.scoreRevision, operationType: baseline.operationType });
    state.correctionEdited = correction.status === 'RESUME';
    return submittedScore;
  }
  const correctionMatches = record => Boolean(submittedScore?.submissionId && record?.correctionBaseSubmissionId === submittedScore.submissionId);
  const mayRestore = !submittedScore?.payload || correctionMatches(local.record);
  const selection = mayRestore ? lifecycle.restore(local.record) : 'server';
  const maximumActorScope = { userId: state.user.id, sessionId: state.session.id,
    resetGeneration: resetClient.identity?.generation };
  state.summaryMaximumContext = local.error || lifecycle.conflict ? null
    : !serverDraft && !local.record ? activeMaximumScoreContext(state.competition, team.id, maximumActorScope)
    : resumedMaximumScoreContext(state.competition, team.id, local.record, selection, maximumActorScope);
  // ZERO_SCORE has no scored-input/evidence snapshot. Build only an in-memory
  // editing baseline from the existing model; keep the server receipt intact.
  state.rawInput = zeroScore
    ? zeroScoreCorrectionInput()
    : structuredClone(submittedScore?.payload?.rawInput || { missions: {}, penalties: defaultPenalties(), completionTimeSeconds: 0, totalRobotWeight: 0 });
  if (zeroScore) state.carLotteryChecks = Array(9).fill('UNASSESSED');
  state.draftLifecycle = lifecycle;
  state.revision = lifecycle.revision;
  if (local.record?.unreconciledDraft) lifecycle.retainedLocal = local.record.unreconciledDraft;
  if (submittedScore?.payload && local.record && !mayRestore && local.record.serverSyncStatus !== 'synced'
    && local.record.officialSubmissionStatus !== 'submitted') lifecycle.retainedLocal = local.record;
  if (mayRestore && local.error) {
    state.localDraftSaveStatus = 'failed';
    state.localDraftError = local.error instanceof Error ? local.error.message : String(local.error);
  }
  if (['local', 'synced', 'conflict'].includes(selection)) {
    state.rawInput = structuredClone(local.record.payload.rawInput);
    state.localDraftVersion = Number.isInteger(local.record.localVersion) ? local.record.localVersion : 0;
    state.localDraftSaveStatus = 'saved';
    state.localDraftError = '';
    state.localDraftSavedAt = local.record.lastLocalModifiedAt || null;
    state.serverDraftSyncStatus = selection === 'synced' ? 'synced' : selection === 'conflict' ? 'failed' : 'pending';
    state.serverDraftSyncError = selection === 'conflict'
      ? 'DRAFT_CONTENT_CONFLICT: local and server drafts differ; both preserved' : '';
    if (correctionMatches(local.record)) state.correctionReason = local.record.correctionReason || '';
    // Car assessment is restored separately using its authorized Run/draw identity.
    if (selection === 'synced') updateLocalDraftSync(state.localDraftVersion, 'synced', {
      serverRevision: lifecycle.revision, serverSyncedAt: serverDraft.updatedAt, generation: selectionGeneration
    });
  } else if (serverDraft && (!submittedScore?.payload || correctionMatches(serverDraft.payload))) {
    state.rawInput = structuredClone(serverDraft.payload.rawInput);
    state.correctionReason = serverDraft.payload.correctionReason || '';
    persistLocalScoringDraft({ serverSyncStatus: 'synced', serverRevision: lifecycle.revision,
      serverSyncedAt: serverDraft.updatedAt });
  }
  // An untouched timer means the approved baseline value: 00:00:00.
  // Older local/server drafts may still contain null from before this default.
  if (state.rawInput.completionTimeSeconds == null) state.rawInput.completionTimeSeconds = 0;
  if (state.rawInput.totalRobotWeight == null) state.rawInput.totalRobotWeight = inspectionEnabled() ? 0 : null;
  normalizePenalties(state.rawInput.penalties);
  if (!zeroScore) {
    state.rawInput.totalRobotWeight = inspectionWeight ?? state.rawInput.totalRobotWeight;
    if (!inspectionEnabled() && inspectionWeight == null && !state.rawInput.totalRobotWeight) state.rawInput.totalRobotWeight = null;
  }
  lifecycle.emptyContent = !serverDraft && (!local.record
    || (local.record.serverSyncStatus === 'synced' && local.record.serverRevision === 0))
    ? r4mDraftContent({ rawInput: state.rawInput }) : null;
  // Unbound legacy/server-only drafts remain unknown; newly created local drafts
  // retain their verified display provenance across Home/re-entry/reload.
  return submittedScore;
}

function officialResultViewModel(team, score) {
  const official = score?.officialResult;
  const payload = score?.payload;
  if (score?.teamId !== team.id || score.competitionId !== team.competitionId || score.moduleId !== MODULE_ID
    || !score.submissionId || score.status !== 'ACCEPTED' || !official?.resultId || !official.runId
    || !Number.isSafeInteger(official.scoreRevision) || official.scoreRevision < 1
    || !Number.isSafeInteger(official.runRevision) || official.runRevision < 1
    || !['NORMAL', 'ZERO_SCORE'].includes(official.operationType)
    || !Number.isFinite(payload?.totalScore) || payload.totalScore < 0) throw new Error('Invalid official score receipt');
  const zero = official.operationType === 'ZERO_SCORE';
  if (zero && (payload.operationType !== 'ZERO_SCORE' || payload.totalScore !== 0)) throw new Error('Invalid official ZERO_SCORE receipt');
  const calculated = payload.calculated;
  if (!zero && (payload.operationType === 'ZERO_SCORE' || !calculated?.missionScores
    || !calculated.penalties || calculated.totalScore !== payload.totalScore
    || MISSIONS.some(([id]) => !Number.isFinite(calculated.missionScores[id])))) throw new Error('Incomplete official NORMAL result');
  const signature = !zero && typeof payload.rawInput?.studentSignature === 'string'
    && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(payload.rawInput.studentSignature)
    ? payload.rawInput.studentSignature : null;
  return structuredClone({ team, submissionId: score.submissionId, operationType: official.operationType,
    scoreRevision: official.scoreRevision, totalScore: payload.totalScore,
    missionScores: zero ? null : calculated.missionScores, penalties: zero ? null : calculated.penalties,
    completionTimeSeconds: zero ? null : calculated.completionTimeSeconds,
    totalRobotWeight: zero ? null : calculated.totalRobotWeight, signature });
}

function renderOfficialPenalties(penalties) {
  if (!penalties) return '<p>Not recorded</p>';
  // Pair stored counts with stored deductions. Never recalculate a historical
  // result using current rates (including the legacy handling warning rule).
  const groups = [
    ['50P', [
      ['Platform Extension', 'platformExtensionCount', 'platformExtensionPenalty']
    ]],
    ['5P', [
      ['Unauthorized Robot Handling', 'unauthorizedRobotHandlingViolations', 'unauthorizedRobotHandlingPenalty'],
      ['Field Damage', 'fieldDamageCount', 'fieldDamagePenalty'],
      ['Access Restriction', 'accessRestriction', 'accessRestrictionPenalty'],
      ['Interference', 'interference', 'interferencePenalty'],
      ['Property Violation', 'propertyViolation', 'propertyViolationPenalty']
    ]]
  ];
  const isAmount = value => Number.isFinite(value) && value >= 0;
  const deductionText = value => isAmount(value) ? `${value === 0 ? '' : '-'}${escapeHtml(value)} P` : 'Not recorded';
  const tables = groups.map(([label, fields]) => {
    const rows = fields.map(([name, countKey, deductionKey]) => {
      const value = penalties[countKey];
      const count = typeof value === 'boolean' ? Number(value) : value;
      return `<tr><th scope="row">${name}</th><td>${isAmount(count) ? escapeHtml(count) : 'Not recorded'}</td><td>${deductionText(penalties[deductionKey])}</td></tr>`;
    }).join('');
    const subtotal = fields.every(([, , key]) => isAmount(penalties[key]))
      ? fields.reduce((sum, [, , key]) => sum + penalties[key], 0) : null;
    return `<table class="official-result-penalties"><caption>${label}</caption>
      <thead><tr><th scope="col">Violation</th><th scope="col">Count</th><th scope="col">Deduction</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><th scope="row" colspan="2">${label} subtotal</th><td>${deductionText(subtotal)}</td></tr></tfoot></table>`;
  }).join('');
  return `${tables}<dl class="official-result-details"><div><dt>Total Penalties</dt><dd>${deductionText(penalties.totalGeneralPenalty)}</dd></div></dl>
    <p>Deductions are shown as stored in the official result.</p>`;
}

function renderOfficialResult(model) {
  const zero = model.operationType === 'ZERO_SCORE';
  $('officialResultIdentity').textContent = `${registrationIdentity(model.team)} · ${model.team.name || ''}`;
  const type = $('officialResultType');
  type.textContent = zero ? 'ZERO SCORE · X' : 'NORMAL';
  type.className = zero ? 'official-result-zero' : '';
  const total = $('officialResultTotal');
  total.textContent = `${model.totalScore} pts`;
  total.className = zero ? 'official-result-zero' : '';
  const missionRows = model.missionScores
    ? MISSIONS.map(([id, name]) => `<tr><th scope="row">${id} · ${escapeHtml(name)}</th><td>${escapeHtml(model.missionScores[id])} pts</td></tr>`).join('') : '';
  $('officialResultContent').innerHTML = `
    <p>Official revision ${model.scoreRevision}</p>
    ${zero ? '<p>No mission breakdown, measurements, penalties or signature were recorded for this ZERO_SCORE action.</p>'
      : `<table class="official-result-missions"><thead><tr><th>Mission</th><th>Official score</th></tr></thead><tbody>${missionRows}</tbody></table>`}
    <dl class="official-result-details">
      <div><dt>Completion time</dt><dd>${model.completionTimeSeconds == null ? 'Not recorded' : escapeHtml(formatTime(model.completionTimeSeconds))}</dd></div>
      <div><dt>Total weight</dt><dd>${model.totalRobotWeight == null ? 'Not recorded' : `${escapeHtml(model.totalRobotWeight)} g`}</dd></div>
    </dl>
    <h2>Official penalties</h2>
    ${renderOfficialPenalties(model.penalties)}
    <h2>Stored signature</h2>
    ${model.signature ? `<img class="official-result-signature" src="${model.signature}" alt="Stored official acknowledgement signature">` : '<p>No stored signature</p>'}`;
}

async function viewTeamScore(team) {
  const attempt = ++state.teamOpenAttempt;
  state.teamSelectionTargetId = team.id;
  const selectionGeneration = ++state.teamSelectionGeneration;
  state.scoreViewOnly = true;
  state.officialView = null;
  clearTimeout(state.saveTimer);
  stopHeartbeat();
  $('officialResultIdentity').textContent = `${registrationIdentity(team)} · ${team.name || ''}`;
  $('officialResultType').textContent = '';
  $('officialResultTotal').textContent = '';
  $('officialResultContent').innerHTML = '<p role="status">Loading official result…</p>';
  show('official');
  try {
    const score = await api(`/api/submissions?teamId=${encodeURIComponent(team.id)}&moduleId=${MODULE_ID}&official=1`);
    if (!isCurrentTeamOpen(attempt, team.id) || state.teamSelectionGeneration !== selectionGeneration) return;
    const model = officialResultViewModel(team, score);
    state.officialView = model;
    renderOfficialResult(model);
  } catch {
    if (!isCurrentTeamOpen(attempt, team.id) || state.teamSelectionGeneration !== selectionGeneration) return;
    $('officialResultContent').innerHTML = '<p role="alert">A verified official result could not be loaded. Drafts are preserved. Close and retry.</p>';
  }
}

function requestZeroScoreEditConfirmation() {
  const backdrop = $('zeroScoreEditBackdrop');
  if (!backdrop.hidden) return Promise.resolve(false);
  const form = $('zeroScoreEditForm'), cancel = $('zeroScoreEditCancel'), proceed = $('zeroScoreEditContinue');
  const previousFocus = document.activeElement;
  backdrop.hidden = false;
  proceed.focus();
  return new Promise(resolve => {
    const finish = confirmed => {
      backdrop.hidden = true;
      form.removeEventListener('submit', submit);
      cancel.removeEventListener('click', onCancel);
      backdrop.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
      resolve(confirmed);
    };
    const onCancel = () => finish(false);
    const submit = event => { event.preventDefault(); finish(true); };
    const onKeyDown = event => {
      if (event.key === 'Escape') { event.preventDefault(); finish(false); }
      if (event.key === 'Tab') {
        if (event.shiftKey && document.activeElement === cancel) { event.preventDefault(); proceed.focus(); }
        else if (!event.shiftKey && document.activeElement === proceed) { event.preventDefault(); cancel.focus(); }
      }
    };
    form.addEventListener('submit', submit);
    cancel.addEventListener('click', onCancel);
    backdrop.addEventListener('keydown', onKeyDown);
  });
}

async function editTeamScore(team) {
  // Read the official receipt before activating an assignment, taking a lock,
  // or initializing drafts. Cancel leaves the existing Team List state intact.
  const generation = state.teamSelectionGeneration;
  const attempt = state.teamOpenAttempt;
  const actorId = state.user?.id;
  let submittedScore;
  try {
    submittedScore = await api(`/api/submissions?teamId=${encodeURIComponent(team.id)}&moduleId=${MODULE_ID}&official=1`, { cache: 'no-store' });
  } catch {
    alert('The official result could not be verified. No edit was opened. Reconnect and retry.');
    return;
  }
  if (state.teamSelectionGeneration !== generation || state.teamOpenAttempt !== attempt || state.user?.id !== actorId) return;
  if (submittedScore?.payload?.operationType === 'ZERO_SCORE') {
    if (submittedScore.teamId !== team.id || submittedScore.competitionId !== team.competitionId
      || submittedScore.moduleId !== MODULE_ID || !submittedScore.submissionId || submittedScore.payload.totalScore !== 0) {
      alert('The server returned an invalid ZERO_SCORE receipt. No edit was opened.');
      return;
    }
    const confirmed = await requestZeroScoreEditConfirmation();
    if (!confirmed || state.teamSelectionGeneration !== generation || state.teamOpenAttempt !== attempt || state.user?.id !== actorId) return;
    return openTeam(team, { correctionBaseSubmissionId: submittedScore.submissionId });
  }
  return openTeam(team);
}

async function refreshSelectedTeamLottery(team, context, generation) {
  const readGeneration = (state.lotteryReadGeneration || 0) + 1;
  state.lotteryReadGeneration = readGeneration;
  const current = () => state.team?.id === team.id && state.teamSelectionGeneration === generation && state.lotteryReadGeneration === readGeneration;
  let resolved;
  try { resolved = await readTeamRunLottery(api,{ competitionId: team.competitionId || state.competition.id, categoryId: team.categoryId || context?.categoryId, teamId: team.id },context); }
  catch (error) { if (!current()) return false; throw error; }
  if (!current()) return false;
  state.lottery = resolved;
  return true;
}

async function openTeam(team, correction = {}) {
  const attempt = ++state.teamOpenAttempt;
  state.teamSelectionTargetId = team.id;
  try {
    const activated = await activateAssignmentForTeam(team, attempt);
    if (!activated || !isCurrentTeamOpen(attempt, team.id)) return;
    if (!await refreshCompetitionForTeam(team, attempt)) return;
  } catch (error) {
    if (!isCurrentTeamOpen(attempt, team.id)) return;
    if (error.message === 'TEAM_ASSIGNMENT_NOT_AUTHORIZED' || error.message === 'TEAM_ASSIGNMENT_SCOPE_MISMATCH') {
      alert('This team is not covered by an active R4M Advanced Judge assignment. Local Draft data has been preserved.');
      return;
    }
    const activated = await waitForAssignmentActivationRetry(error);
    if (!activated || !isCurrentTeamOpen(attempt, team.id)) return;
  }
  let lotteryContext = null;
  try {
    const lock = await api('/api/locks/acquire', { method: 'POST', body: { teamId: team.id } });
    lotteryContext = lock?.r4mLotteryContext || null;
  } catch (error) {
    if (!isCurrentTeamOpen(attempt, team.id)) return;
    alert(error.message === 'LOCK_HELD' ? 'Team is currently locked by another judge' : error.message);
    return;
  }
  if (!isCurrentTeamOpen(attempt, team.id)) {
    if (state.teamSelectionTargetId !== team.id) await api('/api/locks/release', { method: 'POST', body: { teamId: team.id } }).catch(() => {});
    return;
  }
  const selectionGeneration = ++state.teamSelectionGeneration;
  state.team = team;
  state.lottery = null;
  state.carLotteryDraft = null;
  state.carLotteryRecord = null;
  state.carLotteryLocalError = '';
  state.lotteryContext = lotteryContext;
  state.dashboardView = 'main';
  state.scoreViewOnly = false;
  state.m1DraftDirty = false;
  state.saveQueued = false;
  state.localDraftSaveStatus = 'none';
  state.localDraftError = '';
  state.localDraftVersion = 0;
  state.localDraftSavedAt = null;
  state.serverDraftSyncStatus = 'none';
  state.serverDraftSyncError = '';
  state.localDraftOfficialSubmission = null;
  state.isResubmission = team.status === 'SUBMITTED';
  state.correctionReason = '';
  state.correctionBaseSubmissionId = null;
  state.officialEditBaseline = null;
  state.officialScoreReference = null;
  state.summaryMaximumContext = null;
  state.officialEditRaw = null;
  state.resumedCarLotteryReview = null;
  state.correctionEdited = false;
  state.carLotteryChecks = Array(9).fill('UNASSESSED');
  document.body.classList.remove('score-view-only');
  populateScoreTeamHeader(team);
  let loadedSubmission;
  try {
    let resolved;
    try { resolved = await refreshSelectedTeamLottery(team,lotteryContext,selectionGeneration); }
    catch (cause) { throw Object.assign(new Error(cause.message || 'R4M_LOTTERY_UNAVAILABLE'),{kind:'lottery'}); }
    if (!resolved) {
      if (state.teamSelectionTargetId !== team.id) await api('/api/locks/release', { method:'POST', body:{teamId:team.id} }).catch(() => {});
      return;
    }
    loadedSubmission = await loadScorePayload(team, { selectionGeneration });
    if (state.team?.id === team.id && state.teamSelectionGeneration === selectionGeneration) restoreCarLotteryLocalDraft(loadedSubmission);
  } catch (error) {
    if (!isCurrentTeamOpen(attempt, team.id) || state.teamSelectionGeneration !== selectionGeneration) return;
    await api('/api/locks/release', { method: 'POST', body: { teamId: team.id } }).catch(() => {});
    state.team = null;
    state.scoreViewOnly = false;
    const message = error.kind === 'correction' ? error.message : error.message === 'R4M_ADVANCED_STALE_RESET_REAUTHORIZE'
      ? 'Competition was reset. Sign in again and reload. Your previous draft is preserved.'
      : error?.kind === 'lottery'
      ? 'Car Lottery is unavailable. Reopen this team. If it persists, ask Admin/Printer to check the draw. Your draft is preserved.'
      : error?.kind === 'http'
      ? 'The submitted score could not be loaded from the server. No score data was changed. Retry after the server access issue is resolved.'
      : error?.kind === 'invalid-response'
        ? 'The server returned an incomplete submitted score. No score data was changed. Ask an administrator to check the stored result.'
        : 'The submitted score could not be loaded because the network is unavailable. No score data was changed. Reconnect and retry.';
    alert(message);
    return;
  }
  if (!isCurrentTeamOpen(attempt, team.id) || state.teamSelectionGeneration !== selectionGeneration) {
    if (state.teamSelectionTargetId !== team.id) await api('/api/locks/release', { method: 'POST', body: { teamId: team.id } }).catch(() => {});
    return;
  }
  state.isResubmission = Boolean(state.isResubmission || (loadedSubmission?.submissionId
    && loadedSubmission?.moduleId === MODULE_ID
    && (loadedSubmission?.payload?.rawInput || loadedSubmission?.payload?.operationType === 'ZERO_SCORE')));
  if (state.isResubmission) {
    // A signature acknowledges one displayed score revision; never carry it into a correction.
    state.rawInput.studentSignature = null;
    state.correctionBaseSubmissionId = loadedSubmission?.submissionId || null;
    const local = readLocalScoringDraft(team).record;
    state.correctionReason = !state.resumedCarLotteryReview && state.correctionBaseSubmissionId && local?.correctionBaseSubmissionId === state.correctionBaseSubmissionId
      && typeof local.correctionReason === 'string' ? local.correctionReason : state.correctionReason;
    if (correction.correctionBaseSubmissionId === state.correctionBaseSubmissionId && typeof correction.correctionReason === 'string') state.correctionReason = correction.correctionReason;
    if (correction.correctionBaseSubmissionId && correction.correctionBaseSubmissionId !== state.correctionBaseSubmissionId) {
      await api('/api/locks/release', { method: 'POST', body: { teamId: team.id } }).catch(() => {});
      state.team = null;
      alert('The official result changed while Edit was opening. Return to Team List and select Edit again.');
      return;
    }
  }
  beginSubmissionEdit(submissionScope());
  startHeartbeat();
  renderScoring();
  setWorkflow();
  show('score');
  renderDraftStatus();
}

async function backToTeams() {
  state.teamOpenAttempt += 1;
  state.teamSelectionTargetId = null;
  clearTimeout(state.saveTimer);
  closeSideDrawers();
  const untouchedCorrection = state.officialEditBaseline && !state.correctionEdited;
  if (!state.scoreViewOnly && !untouchedCorrection) await saveDraft();
  if (!state.scoreViewOnly && !untouchedCorrection && state.localDraftSaveStatus !== 'saved') return;
  if (state.inspectionTeam?.id === state.team?.id && (state.inspectionSaveTimer || state.inspectionSaveInFlight)) {
    await saveInspection(false, { silent: true });
  }
  if (state.team && !state.scoreViewOnly) await api('/api/locks/release', { method: 'POST', body: { teamId: state.team.id } }).catch(() => {});
  stopHeartbeat();
  state.teamSelectionGeneration += 1;
  state.team = null;
  state.scoreViewOnly = false;
  document.body.classList.remove('score-view-only');
  await loadTeams();
  show('teams');
}

let zeroScoreOperationSequence = 0;

function createZeroScoreOperationKey() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function') {
    try { return cryptoApi.randomUUID(); } catch { /* try the HTTP-compatible source */ }
  }
  if (typeof cryptoApi?.getRandomValues === 'function') {
    try {
      const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
      return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
    } catch { /* retain collision resistance if the browser RNG is unavailable */ }
  }
  // An idempotency key, not a credential. Time + page sequence + 128 random
  // bits avoid reusing a key for separate actions even without Web Crypto.
  zeroScoreOperationSequence += 1;
  const random = Array.from({ length: 4 }, () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0')).join('');
  return `zero-${Date.now().toString(36)}-${zeroScoreOperationSequence.toString(36)}-${random}`;
}


async function zeroScoreSubmissionId(actorId, operationKey) {
  return `r4m-adv-zero-${await r4mSha256Hex(`R4M_ADVANCED_ZERO_SCORE\0${actorId}\0${operationKey}`)}`;
}

async function handleBackButton() {
  if (state.submitting) return;
  if (!state.team || state.scoreViewOnly) {
    void backToTeams();
    return;
  }
  if (!judgeXEnabled()) return;
  if (!window.confirm('Submit ZERO SCORE for this team?')) return;
  if (!judgeXEnabled()) return;

  const team = state.team;
  const actorId = state.user.id;
  const generation = state.teamSelectionGeneration;
  const storageKey = `r4m-advanced:zero-score:v1:${resetClient.namespace()}:${encodeURIComponent(actorId)}:${encodeURIComponent(team.competitionId)}:${encodeURIComponent(team.id)}`;
  const enabledControls = [...document.querySelectorAll('button, input, select, textarea')].filter(control => !control.disabled);
  const hadSaveTimer = Boolean(state.saveTimer);
  let accepted = false;
  state.submitting = true;
  enabledControls.forEach(control => { control.disabled = true; });
  clearTimeout(state.saveTimer);
  try {
    // Finish an existing draft write before superseding its local copy. Cancel
    // returns above without touching inputs, timers, storage, session or lock.
    if (state.saveInFlight) await state.saveInFlight;
    const saved = localStorage.getItem(storageKey);
    let request = saved ? JSON.parse(saved) : null;
    if (!request) {
      const roster = await api(`/api/judge/roster?assignmentId=${encodeURIComponent(state.assignment.id)}`);
      const authoritativeTeam = roster.teams?.find(item => item.id === team.id);
      const context = roster.rows?.find(row => row.teamId === team.id)?.zeroScoreContext;
      if (!authoritativeTeam || authoritativeTeam.competitionId !== team.competitionId
        || authoritativeTeam.categoryId !== team.categoryId || !context?.runId
        || !Number.isSafeInteger(context.runRevision) || context.runRevision < 1
        || !Number.isSafeInteger(context.expectedScoreRevision) || context.expectedScoreRevision < 0
        || (context.expectedScoreRevision === 0 ? context.expectedSubmissionId !== null : !context.expectedSubmissionId)) {
        throw new Error('Authoritative ZERO_SCORE context is unavailable. No operation was sent.');
      }
      request = {
        scope: { competitionId: authoritativeTeam.competitionId, categoryId: authoritativeTeam.categoryId, teamId: authoritativeTeam.id },
        runId: context.runId, runRevision: context.runRevision,
        expectedScoreRevision: context.expectedScoreRevision, expectedSubmissionId: context.expectedSubmissionId,
        operationKey: createZeroScoreOperationKey(),
        ...(context.expectedScoreRevision > 0 ? {
          correctionReason: state.correctionReason.trim() || 'Judge confirmed ZERO_SCORE using the scoring-page X button.'
        } : {})
      };
      // Persist the exact request before sending. Reloads and uncertain replies
      // must replay this key and baseline, even if the server has since advanced.
      localStorage.setItem(storageKey, JSON.stringify(request));
    }
    if (request.scope?.teamId !== team.id || request.scope?.competitionId !== team.competitionId
      || request.scope?.categoryId !== team.categoryId || !/^[A-Za-z0-9._~-]{16,128}$/.test(request.operationKey)) {
      throw new Error('Saved ZERO_SCORE operation does not match this team.');
    }
    // The endpoint derives submission identity from actor/key. Verify that
    // identity as well as Team/Run/revision before treating a reply as success.
    const submissionId = await zeroScoreSubmissionId(actorId, request.operationKey);
    if (state.team?.id !== team.id || state.teamSelectionGeneration !== generation || state.user?.id !== actorId) {
      throw new Error('Team selection changed. Retry the saved operation on its original team.');
    }
    const result = await api('/api/r4m-advanced/zero-score', { method: 'POST', body: request });
    const revision = result?.revision;
    const score = result?.score;
    const payload = score?.payload;
    if (result?.operationType !== 'ZERO_SCORE' || !/^r4m-advanced:ZERO_SCORE:.+/.test(result?.operationId || '')
      || result.teamId !== team.id || result.runId !== request.runId || !result.resultId
      || result.scoreRevision !== request.expectedScoreRevision + 1
      || revision?.operationType !== 'ZERO_SCORE' || revision.evidenceRevision !== null
      || revision.teamId !== team.id || revision.competitionId !== request.scope.competitionId
      || revision.categoryId !== request.scope.categoryId || revision.actorId !== actorId
      || revision.runId !== request.runId || revision.runRevision !== request.runRevision
      || revision.resultId !== result.resultId || revision.scoreRevision !== result.scoreRevision
      || revision.previousSubmissionId !== request.expectedSubmissionId || revision.submissionId !== submissionId
      || score?.submissionId !== submissionId || score.teamId !== team.id || score.userId !== actorId
      || score.competitionId !== request.scope.competitionId || score.moduleId !== MODULE_ID || score.ruleVersion !== RULE_VERSION
      || payload?.operationType !== 'ZERO_SCORE' || payload.totalScore !== 0 || payload.runId !== request.runId
      || payload.runRevision !== request.runRevision || payload.resultId !== result.resultId || payload.scoreRevision !== result.scoreRevision) {
      throw new Error('No matching authoritative ZERO_SCORE receipt returned. Retry the saved operation.');
    }
    accepted = true;
    clearTimeout(state.saveTimer);
    // Do not save the abandoned inputs again on the way to Team List.
    localStorage.removeItem(localScoringDraftKey(team));
    state.localDraftOfficialSubmission = submissionId;
    await loadTeams();
    if (state.team?.id !== team.id || state.teamSelectionGeneration !== generation) {
      throw new Error('Team selection changed after ZERO_SCORE acceptance.');
    }
    await api('/api/locks/release', { method: 'POST', body: { teamId: team.id } }).catch(() => {});
    stopHeartbeat();
    closeSideDrawers();
    state.teamOpenAttempt += 1;
    state.teamSelectionTargetId = null;
    state.teamSelectionGeneration += 1;
    state.team = null;
    show('teams');
    localStorage.removeItem(storageKey);
  } catch (error) {
    $('submitState').className = 'error';
    $('submitState').textContent = accepted
      ? `ZERO_SCORE was accepted, but Team List refresh did not complete. Retry X with the saved operation. ${error.message}`
      : `ZERO_SCORE is not confirmed. Inputs are preserved. Retry X with the saved operation. ${error.message}`;
  } finally {
    state.submitting = false;
    enabledControls.forEach(control => { control.disabled = false; });
    if (!accepted && hadSaveTimer && state.team?.id === team.id && state.teamSelectionGeneration === generation) {
      state.saveTimer = setTimeout(saveDraft, 180);
    }
  }
}

async function closeScoreViewToTeams() {
  state.teamOpenAttempt += 1;
  state.teamSelectionTargetId = null;
  clearTimeout(state.saveTimer);
  setSummaryOpen(false);
  setPenaltyOpen(false);
  stopHeartbeat();
  state.teamSelectionGeneration += 1;
  state.team = null;
  state.scoreViewOnly = false;
  state.officialView = null;
  document.body.classList.remove('score-view-only');
  show('teams');
  await loadTeams();
}

function renderInspectionChoice(path, current, values = ['pass', 'fail']) {
  const group = document.createElement('div');
  group.className = 'inspection-segments';
  values.forEach((value) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = value === 'not_used' ? 'NOT USED' : value.toUpperCase();
    button.className = current === value ? `selected ${itemStatusClass(value)}` : itemStatusClass(value);
    button.disabled = !inspectionCanEdit();
    button.addEventListener('click', () => {
      if (!inspectionCanEdit()) return;
      setInspectionValue(path, value);
      renderInspection();
    });
    group.append(button);
  });
  return group;
}

function getInspectionValue(path) {
  return path.reduce((value, key) => value?.[key], state.inspectionPayload);
}

function setInspectionValue(path, value) {
  if (!state.inspectionPayload || !state.inspectionTeam || !inspectionCanEdit()) return;
  let target = state.inspectionPayload;
  path.slice(0, -1).forEach((key) => {
    target[key] ??= {};
    target = target[key];
  });
  target[path[path.length - 1]] = value;
  state.inspectionSaveGeneration += 1;
  const localSaved = storeInspectionLocal();
  updateInspectionStatusDisplay();
  scheduleInspectionSave(localSaved);
}

function inspectionCanEdit() {
  return Boolean(state.inspectionTeam && state.inspectionPayload && !state.inspectionLoading && !state.scoreViewOnly && !state.inspectionConfirmed);
}

function renderInspectionTableChoice(config) {
  const { path, values, detail } = config;
  const cell = document.createElement('div');
  cell.className = `inspection-table-cell ${itemStatusClass(getInspectionValue(path))}`;
  if (detail) cell.append(Object.assign(document.createElement('span'), { className: 'inspection-table-detail', textContent: detail }));
  cell.append(renderInspectionChoice(path, getInspectionValue(path), values));
  return cell;
}

function renderInspectionTableWeight(weightKey) {
  const cell = document.createElement('div');
  cell.className = 'inspection-table-cell inspection-table-weight';
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = 'any';
  input.inputMode = 'decimal';
  input.disabled = !inspectionCanEdit();
  const savedWeight = state.inspectionPayload.weights[weightKey];
  input.value = savedWeight == null ? '' : String(savedWeight);
  input.addEventListener('input', () => {
    if (input.value === '') state.inspectionPayload.weights[weightKey] = null;
    else if (input.validity.valid && Number.isFinite(input.valueAsNumber) && input.valueAsNumber >= 0) state.inspectionPayload.weights[weightKey] = input.valueAsNumber;
    state.inspectionSaveGeneration += 1;
    const localSaved = storeInspectionLocal();
    renderInspectionSummary();
    updateInspectionStatusDisplay();
    scheduleInspectionSave(localSaved);
  });
  cell.append(input, Object.assign(document.createElement('small'), { textContent: 'g' }));
  return cell;
}

function renderInspectionTableEmpty() {
  const cell = document.createElement('div');
  cell.className = 'inspection-table-cell inspection-table-empty';
  return cell;
}

function renderInspectionTableCell(config) {
  if (!config) return renderInspectionTableEmpty();
  if (config.type === 'weight') return renderInspectionTableWeight(config.weightKey);
  return renderInspectionTableChoice(config);
}

function renderInspectionTable() {
  const table = document.createElement('section');
  table.className = 'inspection-table';
  table.append(Object.assign(document.createElement('div'), { className: 'inspection-table-corner', textContent: 'Check Item' }));
  INSPECTION_TABLE_COLUMNS.forEach((column) => {
    const status = inspectionSectionStatus(column.key);
    const header = document.createElement('div');
    header.className = `inspection-table-header ${status}`;
    header.innerHTML = `<strong>${column.label}</strong><span>${column.title}</span><b>${status.toUpperCase()}</b>`;
    table.append(header);
  });
  INSPECTION_TABLE_ROWS.forEach((row) => {
    table.append(Object.assign(document.createElement('div'), { className: 'inspection-table-row-label', textContent: row.label }));
    INSPECTION_TABLE_COLUMNS.forEach((column) => table.append(renderInspectionTableCell(row.cells[column.key])));
  });
  return table;
}

function renderInspectionSummary() {
  const total = inspectionWeightTotal();
  const weights = state.inspectionPayload?.weights || {};
  const measuredCount = ['robotA', 'robotB', 'robotC', 'platformD'].filter((key) => weights[key] !== null && weights[key] !== undefined && weights[key] !== '').length;
  const text = total === null
    ? (measuredCount === 0 ? 'Not measured' : `Incomplete measurements (${measuredCount}/4)`)
    : `${total} g`;
  const target = $(state.inspectionMode === 'dashboard' ? 'dashboardInspectionTotalWeight' : 'inspectionTotalWeight');
  if (target) target.textContent = text;
}

function renderInspection() {
  const target = $(state.inspectionMode === 'dashboard' ? 'dashboardInspectionGroups' : 'inspectionGroups');
  if (!target || !state.inspectionPayload) return;
  target.replaceChildren(renderInspectionTable());
  renderInspectionSummary();
  updateInspectionStatusDisplay();
}

function setInspectionSaveState(text = '', kind = 'workflow-status') {
  const target = $(state.inspectionMode === 'dashboard' ? 'dashboardInspectionSaveState' : 'inspectionSaveState');
  if (!target) return;
  target.className = kind;
  target.textContent = text;
}

function inspectionCompletionState() {
  if (!state.inspectionPayload) return 'INCOMPLETE';
  const keys = [...INSPECTION_SECTIONS.map((section) => section.key), 'platformD'];
  return keys.every((key) => inspectionSectionStatus(key) !== 'incomplete') ? 'COMPLETE' : 'INCOMPLETE';
}

function updateInspectionStatusDisplay() {
  if (state.inspectionMode !== 'dashboard') return;
  const status = $('dashboardInspectionStatus');
  if (!status) return;
  const value = inspectionCompletionState();
  status.textContent = value;
  status.dataset.status = value.toLowerCase();
}

function inspectionSaveErrorText(error) {
  const code = String(error?.message || '');
  if (code === 'UNAUTHENTICATED') return 'Session expired. Please log in again.';
  if (code === 'FORBIDDEN') return 'Cannot save this inspection. Please go Home and select the team again.';
  if (code === 'TEAM_NOT_FOUND') return 'Cannot find this team. Please go Home and select the team again.';
  if (code === 'NOT_FOUND') return 'Inspection service is not ready. Please restart the server and try again.';
  if (code === 'BAD_JSON') return 'Server response error. Please try again.';
  if (/fetch|network|load/i.test(code)) return 'Connection lost. Please reconnect and try again.';
  return 'Cannot save inspection. Please try again.';
}

function sameInspectionTeam(left, right) {
  const leftMeta = teamMeta(left);
  const rightMeta = teamMeta(right);
  return String(left?.competitionId || '') === String(right?.competitionId || '')
    && String(left?.teamNumber || '') === String(right?.teamNumber || '')
    && String(leftMeta.tableNumber || leftMeta.seatNumber || '') === String(rightMeta.tableNumber || rightMeta.seatNumber || '')
    && String(leftMeta.competitionField || '') === String(rightMeta.competitionField || '');
}

async function relinkInspectionTeam() {
  if (!state.inspectionTeam) return false;
  const previous = state.inspectionTeam;
  const teams = state.user?.role === 'JUDGE'
    ? (await api(`/api/judge/roster?assignmentId=${encodeURIComponent(state.assignment.id)}`)).teams
    : await api(`/api/teams?competitionId=${state.competition.id}`);
  state.teams = teams.filter((team) => team.active).sort(teamSort);
  const replacement = state.teams.find((team) => team.id === previous.id) || state.teams.find((team) => sameInspectionTeam(previous, team));
  if (!replacement) return false;
  state.inspectionTeam = replacement;
  rememberInspectionTeam(replacement);
  return true;
}

function scheduleInspectionSave(localSaved = true) {
  if (!state.inspectionTeam || !state.inspectionPayload || state.inspectionConfirmed) return;
  if (state.inspectionSaveInFlight && state.inspectionSaveGeneration > state.inspectionSavingGeneration) state.inspectionSaveQueued = true;
  setInspectionSaveState(localSaved ? 'Saved in this practice tab · syncing with server…' : 'Device backup failed · attempting practice sync…', localSaved ? 'workflow-status' : 'workflow-status error');
  clearTimeout(state.inspectionSaveTimer);
  state.inspectionSaveTimer = setTimeout(() => { saveInspection(false, { silent: true }); }, 350);
}

async function openInspection(team) {
  if (!inspectionEnabled()) return;
  if (state.inspectionTeam && (state.inspectionSaveTimer || state.inspectionSaveInFlight)) await saveInspection(false, { silent: true });
  clearTimeout(state.inspectionSaveTimer);
  state.inspectionMode = 'standalone';
  state.inspectionLoading = true;
  state.inspectionTeam = team;
  state.team = null;
  state.inspectionConfirmed = false;
  state.inspectionSaveGeneration = 0;
  state.inspectionLastSyncedGeneration = 0;
  state.inspectionSaveQueued = false;
  rememberInspectionTeam(team);
  applyTeamTone(team);
  const meta = teamMeta(team);
  $('inspectionField').textContent = meta.competitionField || '-';
  $('inspectionSeatNumber').textContent = meta.tableNumber || '-';
  $('inspectionOrder').textContent = String(teamSequenceNumber(team));
  $('inspectionTeamNumber').textContent = team.teamNumber || '-';
  presentRegistrationHeader($('inspectionTeamNumber'),team,state.competition,state.teams);
  $('inspectionTeamName').textContent = team.name || '-';
  requestAnimationFrame(fitTeamNameHeader);
  let loadFailed = false;
  const data = await api(`/api/inspections?teamId=${team.id}`).catch(() => {
    loadFailed = true;
    return { latest: null, history: [] };
  });
  const local = readInspectionLocal(team.id);
  const alreadySynced = Boolean(local?.serverSyncedAt && local.serverSyncedAt === data.latest?.inspectedAt);
  const useLocal = Boolean(local?.savedAt && !alreadySynced && (!data.latest?.inspectedAt || local.savedAt > Date.parse(data.latest.inspectedAt)));
  const latestPayload = useLocal ? local.payload : data.latest?.payload;
  state.inspectionPayload = mergeInspectionPayload(latestPayload || {});
  state.inspectionHistory = data.history || [];
  state.inspectionStatus = data.latest?.status || 'NOT_INSPECTED';
  state.inspectionLoading = false;
  if (loadFailed) {
    setInspectionSaveState(useLocal
      ? 'Server unavailable. Inspection draft recovered from this device; server status could not be checked.'
      : 'Cannot load inspection from the server. No inspection draft is saved on this device.', 'error');
  } else {
    setInspectionSaveState(useLocal ? 'Inspection draft recovered from this device. Sync pending.' : '');
  }
  renderInspection();
  show('inspection');
}

async function saveInspection(confirm = false, options = {}) {
  if (state.inspectionCancelSync) await state.inspectionCancelSync;
  if (!state.inspectionTeam) return;
  clearTimeout(state.inspectionSaveTimer);
  state.inspectionSaveTimer = null;
  if (confirm) {
    if (state.inspectionConfirmInFlight || state.inspectionConfirmed) return;
    state.inspectionConfirmInFlight = true;
    if (state.inspectionSaveTimer || state.inspectionSaveInFlight || state.inspectionSaveQueued
      || state.inspectionSaveGeneration > state.inspectionLastSyncedGeneration) {
      await saveInspection(false, { silent: true });
    }
    const team = state.inspectionTeam;
    if (!team || !state.inspectionPayload) { state.inspectionConfirmInFlight = false; return; }
    const payload = structuredClone(state.inspectionPayload);
    setInspectionSaveState('Confirming inspection…');
    try {
      const data = await postInspectionSnapshot(team, payload, true);
      if (state.inspectionTeam?.id !== team.id) return;
      state.inspectionConfirmed = true;
      state.inspectionStatus = data.latest.status;
      state.inspectionLatest[team.id] = data.latest;
      state.inspectionHistory = data.history || [];
      removeInspectionLocal(team.id);
      setInspectionSaveState(`Inspection saved: ${inspectionStatusLabel(data.latest.status)}`);
      await closeInspectionToTeams({ saveDraft: false });
    } catch (error) {
      const keptOnDevice = storeInspectionLocal();
      setInspectionSaveState(`${inspectionSaveErrorText(error)} ${keptOnDevice
        ? 'Draft kept on this device. Server confirmation is not confirmed.'
        : 'Device backup could not be saved. Keep this page open and retry.'}`, 'error');
    } finally {
      state.inspectionConfirmInFlight = false;
    }
    return;
  }
  if (!state.inspectionPayload || state.inspectionConfirmed) return;
  if (!state.inspectionSaveTimer && !state.inspectionSaveQueued
    && state.inspectionSaveGeneration <= state.inspectionLastSyncedGeneration) return true;
  if (state.inspectionSaveInFlight) {
    if (state.inspectionSaveGeneration > state.inspectionSavingGeneration) state.inspectionSaveQueued = true;
    return state.inspectionSaveInFlight;
  }
  const worker = (async () => {
    let succeeded = true;
    do {
      const team = state.inspectionTeam;
      if (!team || !state.inspectionPayload || state.inspectionConfirmed) break;
      state.inspectionSaveQueued = false;
      const generation = state.inspectionSaveGeneration;
      const payload = structuredClone(state.inspectionPayload);
      state.inspectionSavingGeneration = generation;
      setInspectionSaveState('Saved in this practice tab · syncing with server…');
      try {
        const data = await postInspectionSnapshot(team, payload, false);
        if (state.inspectionTeam?.id === team.id) {
          state.inspectionLatest[team.id] = data.latest;
          state.inspectionHistory = data.history || state.inspectionHistory;
          state.inspectionStatus = data.latest.status;
          state.inspectionLastSyncedGeneration = Math.max(state.inspectionLastSyncedGeneration, generation);
          if (state.inspectionSaveGeneration === generation) {
            state.inspectionPayload = mergeInspectionPayload(data.latest.payload);
            const localSaved = storeInspectionLocal({ serverSyncedAt: data.latest.inspectedAt });
            setInspectionSaveState(localSaved ? 'Saved in this practice tab and synced with server.' : 'Synced with server. Local device backup could not be updated.', localSaved ? 'workflow-status' : 'workflow-status error');
            updateInspectionStatusDisplay();
          } else {
            state.inspectionSaveQueued = true;
            setInspectionSaveState('Latest changes are safe on this device · syncing newer version…');
          }
        }
      } catch (error) {
        succeeded = false;
        state.inspectionSaveQueued = false;
        const keptOnDevice = storeInspectionLocal();
        setInspectionSaveState(`${inspectionSaveErrorText(error)} ${keptOnDevice
          ? 'Draft kept on this device. Server save is not confirmed.'
          : 'Device backup could not be saved. Keep this page open and retry.'}`, 'error');
      }
    } while (succeeded && state.inspectionSaveQueued && state.inspectionTeam?.id);
    return succeeded;
  })();
  state.inspectionSaveInFlight = worker.finally(() => {
    state.inspectionSaveInFlight = null;
    state.inspectionSavingGeneration = 0;
    if (state.inspectionSaveQueued && state.inspectionTeam && !state.inspectionConfirmed) scheduleInspectionSave();
  });
  return state.inspectionSaveInFlight;
}

async function postInspectionSnapshot(team, payload, confirm) {
  const submit = () => api('/api/inspections', { method: 'POST', body: { teamId: team.id, payload, notes: '', confirm } });
  try {
    return await submit();
  } catch (error) {
    if (['FORBIDDEN', 'TEAM_NOT_FOUND'].includes(String(error?.message || '')) && await relinkInspectionTeam()) return submit();
    throw error;
  }
}

async function closeInspectionToTeams({ saveDraft = true } = {}) {
  clearTimeout(state.inspectionSaveTimer);
  if (saveDraft && !state.inspectionConfirmed) await saveInspection(false, { silent: true });
  forgetInspectionTeam();
  state.inspectionTeam = null;
  state.inspectionPayload = null;
  state.inspectionHistory = [];
  state.inspectionStatus = 'NOT_INSPECTED';
  state.inspectionConfirmed = false;
  await loadTeams();
  show('teams');
}

async function backFromInspection() {
  await closeInspectionToTeams();
}

function cancelStandaloneInspection() {
  clearTimeout(state.inspectionSaveTimer);
  const team = state.inspectionTeam;
  const payload = state.inspectionPayload ? structuredClone(state.inspectionPayload) : null;
  const localSaved = state.inspectionPayload ? storeInspectionLocal() : false;
  const sync = team && payload && !state.inspectionConfirmed
    ? (state.inspectionSaveInFlight
      ? state.inspectionSaveInFlight.then((ok) => ({ ok, message: $('inspectionSaveState').textContent }))
      : postInspectionSnapshot(team, payload, false)
        .then((data) => {
          state.inspectionLatest[team.id] = data.latest;
          return { ok: true, message: '' };
        })
        .catch((error) => ({ ok: false, message: error.message || 'unknown error' })))
    : Promise.resolve({ ok: true, message: '' });
  state.inspectionCancelSync = sync;

  forgetInspectionTeam();
  state.inspectionTeam = null;
  state.inspectionPayload = null;
  state.inspectionHistory = [];
  state.inspectionLoading = false;
  state.inspectionConfirmed = false;
  show('teams');

  const status = $('teamStatus');
  status.hidden = false;
  status.className = localSaved ? 'workflow-status' : 'workflow-status error';
  status.textContent = localSaved
    ? 'Inspection draft is saved on this device. Checking practice sync…'
    : 'Inspection draft could not be confirmed as saved on this device. Checking practice sync…';
  Promise.resolve(sync).then(({ ok, message }) => {
    status.className = ok && localSaved ? 'workflow-status' : 'workflow-status error';
    status.textContent = ok
      ? (localSaved ? 'Inspection draft is saved on this device and synced with the server.' : 'Inspection practice sync completed; local device save was unavailable.')
      : `${localSaved ? 'Inspection draft is saved on this device.' : 'Inspection draft is not confirmed as saved locally.'} Server sync failed: ${message || 'unknown error'}`;
  }).finally(() => {
    if (state.inspectionCancelSync === sync) state.inspectionCancelSync = null;
  });
}

function countControl(label, key, min, max) {
  const wrap = document.createElement('section');
  wrap.className = 'control-card';
  wrap.innerHTML = `<div class="control-title"><span>${label}</span><strong>${state.modalInput[key] ?? 0}</strong></div>`;
  const controls = document.createElement('div');
  controls.className = 'stepper';
  const minus = document.createElement('button');
  minus.type = 'button';
  minus.textContent = '-';
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.textContent = '+';
  const value = wrap.querySelector('strong');
  const set = (next) => {
    state.modalInput[key] = Math.max(min, Math.min(max, next));
    value.textContent = String(state.modalInput[key]);
    updateModalScore();
  };
  minus.addEventListener('click', () => set(Number(state.modalInput[key] || 0) - 1));
  plus.addEventListener('click', () => set(Number(state.modalInput[key] || 0) + 1));
  controls.append(minus, value, plus);
  wrap.append(controls);
  return wrap;
}

function segmentControl(label, key, values, labels = values, options = {}) {
  const wrap = document.createElement('section');
  wrap.className = [
    'control-card',
    options.compact ? 'compact-control' : '',
    options.number ? 'number-control' : ''
  ].filter(Boolean).join(' ');
  wrap.append(Object.assign(document.createElement('div'), { className: 'control-title', textContent: label }));
  const group = document.createElement('div');
  group.className = 'segments';
  values.forEach((value, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(labels[index]);
    button.dataset.controlKey = key;
    button.dataset.controlValue = String(value);
    button.className = [
      state.modalInput[key] === value ? 'selected' : '',
      key === 'colorSeparatedCorrectly' && value === false ? 'danger-option' : '',
      state.modalMission === 'M4' && ['vehicle1Passengers', 'vehicle2Passengers'].includes(key) && Number(value) >= 5 ? 'danger-option' : ''
    ].filter(Boolean).join(' ');
    button.addEventListener('click', () => {
      if (button.disabled) return;
      state.modalInput[key] = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  });
  wrap.append(group);
  return wrap;
}

function numberChoiceControl(label, key, max) {
  return segmentControl(label, key, Array.from({ length: max + 1 }, (_, index) => index), undefined, { number: true });
}

function m3NumberChoiceControl(label, key, imageSrcs, tone = 'blue') {
  const wrap = document.createElement('section');
  wrap.className = `control-card m3-control-card m3-${tone}`;
  wrap.append(Object.assign(document.createElement('div'), { className: 'control-title', textContent: label }));
  const body = document.createElement('div');
  body.className = 'm3-control-body';
  const images = document.createElement('div');
  images.className = 'm3-control-images';
  imageSrcs.forEach(({ src, alt, kind }) => {
    const image = document.createElement('img');
    image.className = `m3-control-image ${kind === 'object' ? 'm3-object-image' : 'm3-scene-image'}`;
    image.src = src;
    image.alt = alt || label;
    images.append(image);
  });
  const group = document.createElement('div');
  group.className = 'segments m3-number-choices';
  for (let value = 0; value <= 4; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.controlKey = key;
    button.dataset.controlValue = String(value);
    if (Number(state.modalInput[key] || 0) === value) button.classList.add('selected');
    button.addEventListener('click', () => {
      if (button.disabled) return;
      state.modalInput[key] = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  }
  body.append(images);
  body.append(group);
  wrap.append(body);
  return wrap;
}

function m4NumberChoiceControl(label, key, max, imageSrcs, tone = 'blue') {
  const wrap = document.createElement('section');
  wrap.className = `control-card m4-control-card m4-${tone}`;
  wrap.append(Object.assign(document.createElement('div'), { className: 'control-title', textContent: label }));
  const body = document.createElement('div');
  body.className = 'm4-control-body';
  const images = document.createElement('div');
  images.className = 'm4-control-images';
  imageSrcs.forEach(({ src, alt, kind }) => {
    const image = document.createElement('img');
    image.className = `m4-control-image ${kind === 'object' ? 'm4-object-image' : 'm4-scene-image'}`;
    image.src = src;
    image.alt = alt || label;
    images.append(image);
  });
  const group = document.createElement('div');
  group.className = 'segments m4-number-choices';
  for (let value = 0; value <= max; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.controlKey = key;
    button.dataset.controlValue = String(value);
    if (Number(state.modalInput[key] || 0) === value) button.classList.add('selected');
    if ((key === 'vehicle1Passengers' || key === 'vehicle2Passengers') && value >= 5) button.classList.add('danger-option');
    button.addEventListener('click', () => {
      if (button.disabled) return;
      if (state.modalMission === 'M4' && state.modalM4Touched) {
        state.modalM4Touched[key] = true;
        if (key === 'vehicleCount' && value < 2) {
          state.modalM4Touched.vehicle2Passengers = false;
          state.modalInput.colorSeparatedCorrectly = false;
        }
        if (key === 'vehicleCount' && value < 1) {
          state.modalM4Touched.vehicle1Passengers = false;
        }
      }
      state.modalInput[key] = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  }
  body.append(images, group);
  wrap.append(body);
  return wrap;
}

function m4ColorStatusControl() {
  const wrap = document.createElement('section');
  wrap.className = 'control-card m4-color-card';
  wrap.append(Object.assign(document.createElement('div'), { className: 'control-title', textContent: 'Passenger color status' }));
  const body = document.createElement('div');
  body.className = 'm4-color-body';
  [
    { value: true, label: 'Correctly Separated by Color', src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-Passenger-Correctly-separated.png' },
    { value: false, label: 'Not Correctly Separated by Color', src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-Passenger-Not-Correctly-separated.png' }
  ].forEach((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `m4-color-option ${state.modalInput.colorSeparatedCorrectly === option.value ? 'selected' : ''} ${option.value === false ? 'danger-option' : ''}`;
    button.dataset.controlKey = 'colorSeparatedCorrectly';
    button.dataset.controlValue = String(option.value);
    button.innerHTML = `
      <img src="${option.src}" alt="${option.label}" />
      <span>${option.label}</span>
    `;
    button.addEventListener('click', () => {
      if (button.disabled) return;
      if (!m4ColorStatusReady()) return;
      state.modalInput.colorSeparatedCorrectly = option.value;
      body.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    body.append(button);
  });
  wrap.append(body);
  return wrap;
}

function m4ColorStatusReady() {
  return state.modalMission === 'M4'
    && state.modalM4Touched?.vehicleCount === true
    && state.modalM4Touched?.vehicle1Passengers === true
    && state.modalM4Touched?.vehicle2Passengers === true
    && Number(state.modalInput.vehicleCount || 0) === 2;
}

function achievedControl(label, key) {
  return segmentControl(label, key, [false, true], ['Fail', 'Complete +10']);
}

const M1_DASHBOARD_ITEMS = [
  { number: 1, description: 'Robot A: Completing at least one Mission', key: 'aAchieved', points: 10 },
  { number: 2, description: 'Robot B: Completing at least one Mission', key: 'bAchieved', points: 10 },
  { number: 3, description: 'Robot C: leaving its Start Area', key: 'cAchieved', points: 10 },
  { number: 4, description: 'Automated Platform D: Completing at least one scoring action', key: 'dOther', points: 20 },
  { number: 5, description: 'Automated Platform D: fully automated (Parking-Tower)', key: 'dParkingTower', points: 40 }
];

function syncM1DashboardButtons() {
  document.querySelectorAll('#modalBody [data-m1-outcome]').forEach((button) => {
    const selected = state.modalInput[button.dataset.m1Key];
    const isPass = button.dataset.m1Outcome === 'pass';
    const active = selected === isPass;
    button.classList.toggle('selected-pass', active && isPass);
    button.classList.toggle('selected-fail', active && !isPass);
    button.setAttribute('aria-pressed', String(active));
  });
}

function commitM1Selection(key, value) {
  if (state.modalMission !== 'M1' || state.scoreViewOnly || state.modalInput[key] === value) return;
  const nextInput = { ...state.modalInput, [key]: value };
  const result = CALCULATORS.M1(nextInput);
  state.modalInput = nextInput;
  state.rawInput.missions.M1 = { ...nextInput, ...result, confirmed: true };
  state.m1DraftDirty = true;
  state.m1DraftGeneration += 1;
  renderScoring();
  updateModalScore({ persist: false });
  scheduleSave();
}

function m1DashboardControls() {
  const dashboard = document.createElement('section');
  dashboard.className = 'm1-dashboard-rows';
  dashboard.setAttribute('aria-label', 'Mission 1 scoring items');
  dashboard.innerHTML = M1_DASHBOARD_ITEMS.map((item) => `
      <div class="m1-dashboard-row" data-m1-row="${item.key}">
        <div class="m1-dashboard-description">${item.number}. ${item.description}</div>
        <strong class="m1-dashboard-points">${item.points} P</strong>
        <button type="button" class="m1-outcome-button" data-m1-key="${item.key}" data-m1-outcome="pass" aria-label="Pass item ${item.number}" aria-pressed="false">Pass</button>
        <button type="button" class="m1-outcome-button" data-m1-key="${item.key}" data-m1-outcome="fail" aria-label="Fail item ${item.number}" aria-pressed="false">Fail</button>
      </div>`).join('');
  dashboard.querySelectorAll('[data-m1-outcome]').forEach((button) => {
    button.disabled = state.scoreViewOnly;
    button.addEventListener('click', () => {
      if (button.disabled || state.scoreViewOnly) return;
      commitM1Selection(button.dataset.m1Key, button.dataset.m1Outcome === 'pass');
    });
  });
  return dashboard;
}

function setM1DashboardInline(enabled) {
  const backdrop = $('modalBackdrop');
  const content = $('dashboardContent');
  const popupFooter = $('dashboardMissionPopupFooter');
  if (!backdrop || !content) return;
  if (enabled) {
    content.append(backdrop);
    content.classList.add('dashboard-mission-popup');
    content.classList.add('m1-dashboard-open');
    $('scoringPage').classList.add('dashboard-mission-popup-open');
    popupFooter.hidden = false;
    dashboardPopupBackgroundState(true);
    backdrop.classList.add('m1-dashboard-inline');
    backdrop.querySelector('.modal')?.setAttribute('aria-modal', 'false');
  } else {
    if (backdrop.parentElement !== document.body) document.body.append(backdrop);
    content.classList.remove('m1-dashboard-open');
    backdrop.classList.remove('m1-dashboard-inline');
    backdrop.querySelector('.modal')?.setAttribute('aria-modal', 'true');
    const dashboardMissionOpen = /^m(?:[2-9]|10|11)$/.test(state.dashboardView);
    content.classList.toggle('dashboard-mission-popup', dashboardMissionOpen);
    $('scoringPage').classList.toggle('dashboard-mission-popup-open', dashboardMissionOpen);
    popupFooter.hidden = !dashboardMissionOpen;
    dashboardPopupBackgroundState(dashboardMissionOpen);
  }
}

function m2DraftStats() {
  const rows = M2_CATEGORIES.map((category) => {
    const count = Number(state.modalInput[category.key] || 0);
    const score = category.score(count);
    const item = category.itemStart && count > 0 ? category.itemStart + count - 1 : null;
    return { ...category, count, score, item };
  });
  const totalCars = rows.reduce((sum, row) => sum + row.count, 0);
  const finalScore = Math.min(rows.reduce((sum, row) => sum + row.score, 0), MISSION_MAX.M2);
  return { rows, totalCars, finalScore };
}

function m2CategoryControl(category) {
  const wrap = document.createElement('section');
  wrap.className = ['control-card m2-choice-card', category.tone ? `m2-${category.tone}` : '', category.choiceTone ? `m2-choice-${category.choiceTone}` : ''].filter(Boolean).join(' ');
  wrap.dataset.m2Key = category.key;
  const title = document.createElement('div');
  title.className = 'control-title';
  title.textContent = `${category.label} (${category.itemLabel})`;
  const body = document.createElement('div');
  body.className = 'm2-choice-body';
  body.innerHTML = `
    <img class="m2-area-image" src="${category.areaSrc}" alt="${category.label} area" />
    <div class="m2-choice-main"></div>
  `;
  const choices = document.createElement('div');
  choices.className = 'segments m2-number-choices';
  for (let value = 0; value <= category.max; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.m2Choice = category.key;
    button.dataset.m2Value = String(value);
    button.addEventListener('click', () => {
      if (button.disabled) return;
      state.modalInput[category.key] = value;
      updateModalScore();
    });
    choices.append(button);
  }
  const meta = document.createElement('div');
  meta.className = 'm2-choice-meta';
  meta.dataset.m2Meta = category.key;
  meta.innerHTML = `
    <span>0 Cars | ${category.itemLabel}</span>
    <strong>Score: 0</strong>
    <img class="m2-car-image" src="${category.carSrc}" alt="${category.label} car" />
  `;
  body.querySelector('.m2-choice-main').append(choices, meta);
  wrap.append(title, body);
  return wrap;
}

function refreshM2CarOptions() {
  if (state.modalMission !== 'M2') return;
  const { totalCars } = m2DraftStats();
  M2_CATEGORIES.forEach((category) => {
    const count = Number(state.modalInput[category.key] || 0);
    const item = category.itemStart && count > 0 ? `Item ${category.itemStart + count - 1}` : category.itemLabel;
    const meta = document.querySelector(`[data-m2-meta="${category.key}"]`);
    if (meta) meta.innerHTML = `
      <span>${count} Cars | ${item}</span>
      <strong>Score: ${category.score(count)}</strong>
      <img class="m2-car-image" src="${category.carSrc}" alt="${category.label} car" />
    `;
    const otherTotal = totalCars - count;
    document.querySelectorAll(`[data-m2-choice="${category.key}"]`).forEach((button) => {
      const value = Number(button.dataset.m2Value);
      button.classList.toggle('selected', value === count);
      button.disabled = otherTotal + value > 9;
    });
  });
}

function m2Summary() {
  const { rows, totalCars, finalScore } = m2DraftStats();
  const box = document.createElement('section');
  const valid = totalCars <= 9;
  box.className = `m2-summary ${valid ? 'valid' : totalCars > 9 ? 'invalid' : ''}`;
  box.innerHTML = `
    ${rows.map((row) => `<div><span>${row.label}</span><strong>${row.score}</strong></div>`).join('')}
    <div class="m2-score-row"><span>Mission 2 Score</span><strong>${finalScore}</strong></div>
  `;
  return box;
}

function sharedLimitConfig() {
  if (state.modalMission === 'M3') {
    return {
      keys: ['firstFloorPatients', 'secondFloorPatients'],
      max: 4,
      label: 'Patients remaining',
      unit: 'patients'
    };
  }
  if (state.modalMission === 'M10') {
    return {
      keys: ['firstFloorBikes', 'secondFloorBikes'],
      max: 6,
      label: 'Bikes remaining',
      unit: 'bikes'
    };
  }
  return null;
}

function refreshSharedLimitOptions(config) {
  if (!config) return;
  const values = Object.fromEntries(config.keys.map((key) => [key, Number(state.modalInput[key] || 0)]));
  config.keys.forEach((key) => {
    const otherTotal = config.keys
      .filter((item) => item !== key)
      .reduce((sum, item) => sum + values[item], 0);
    document.querySelectorAll(`[data-control-key="${key}"]`).forEach((button) => {
      const value = Number(button.dataset.controlValue);
      button.disabled = otherTotal + value > config.max;
    });
  });
}

function updateSharedLimitNotice(config) {
  const existing = $('modalBody').querySelector('.limit-notice');
  if (!config) {
    existing?.remove();
    return;
  }
  const used = config.keys.reduce((sum, key) => sum + Number(state.modalInput[key] || 0), 0);
  const remaining = Math.max(config.max - used, 0);
  const notice = existing || document.createElement('section');
  notice.className = `limit-notice ${remaining === 0 ? 'full' : ''}`.trim();
  notice.innerHTML = `
    <span>${config.label}</span>
    <strong>${remaining} / ${config.max} ${config.unit}</strong>
  `;
  if (!existing) $('modalBody').append(notice);
}

function refreshM3PatientOptions() {
  if (state.modalMission !== 'M3') return;
  refreshSharedLimitOptions(sharedLimitConfig());
}

function refreshM4PassengerOptions() {
  if (state.modalMission !== 'M4') return;
  const vehicleCount = Number(state.modalInput.vehicleCount || 0);
  if (vehicleCount < 1) state.modalInput.vehicle1Passengers = 0;
  if (vehicleCount < 2) state.modalInput.vehicle2Passengers = 0;
  const vehicle1Passengers = Number(state.modalInput.vehicle1Passengers || 0);
  const vehicle2Passengers = Number(state.modalInput.vehicle2Passengers || 0);
  const hasPassengerOverload = vehicle1Passengers > 4 || vehicle2Passengers > 4;
  const colorStatusReady = m4ColorStatusReady();
  if (hasPassengerOverload || !colorStatusReady) state.modalInput.colorSeparatedCorrectly = false;
  ['vehicle1Passengers', 'vehicle2Passengers'].forEach((key) => {
    const enabled = key === 'vehicle1Passengers' ? vehicleCount >= 1 : vehicleCount >= 2;
    const otherKey = key === 'vehicle1Passengers' ? 'vehicle2Passengers' : 'vehicle1Passengers';
    const otherValue = Number(state.modalInput[otherKey] || 0);
    document.querySelectorAll(`[data-control-key="${key}"]`).forEach((button) => {
      const value = Number(button.dataset.controlValue);
      button.disabled = !enabled || otherValue + value > 8;
      button.classList.toggle('selected', enabled && Number(button.dataset.controlValue) === Number(state.modalInput[key] || 0));
    });
  });
  document.querySelectorAll('[data-control-key="colorSeparatedCorrectly"]').forEach((button) => {
    const isCorrectOption = button.dataset.controlValue === 'true';
    button.disabled = !colorStatusReady || (hasPassengerOverload && isCorrectOption);
    button.classList.toggle('selected', colorStatusReady && button.dataset.controlValue === String(state.modalInput.colorSeparatedCorrectly));
  });
}

function refreshM10BikeOptions() {
  if (state.modalMission !== 'M10') return;
  refreshSharedLimitOptions(sharedLimitConfig());
}

function manualScoreControl(mission) {
  const wrap = document.createElement('section');
  wrap.className = 'control-card';
  wrap.innerHTML = `<div class="control-title"><span>Confirmed Score</span><strong>Max ${MISSION_MAX[mission]}</strong></div>`;
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = String(MISSION_MAX[mission]);
  input.step = '1';
  input.value = state.modalInput.score ?? 0;
  input.addEventListener('input', () => {
    state.modalInput.score = input.value === '' ? 0 : Number(input.value);
    updateModalScore();
  });
  wrap.append(input);
  return wrap;
}

function scoreBreakdownLabel(result, key) {
  if (key === 'finalScore') return `${result.mission.replace('M', 'Mission ')} Score`;
  if (result.mission === 'M1') {
    const labels = {
      aScore: 'Robot A',
      bScore: 'Robot B',
      cScore: 'Robot C',
      dOtherScore: 'Automated Platform D — scoring action',
      dParkingTowerScore: 'Automated Platform D — Parking-Tower',
      dScore: 'Automated Platform D total'
    };
    if (labels[key]) return labels[key];
  }
  return key.replace(/([A-Z])/g, ' $1').trim();
}

function breakdown(result) {
  const box = document.createElement('section');
  box.className = 'score-breakdown';
  const rows = Object.entries(result)
    .filter(([key, value]) => {
      if (result.mission === 'M5' && key === 'penaltyScore') return false;
      return /Score|Penalty|Total/.test(key) && typeof value === 'number';
    })
    .map(([key, value]) => {
      const row = document.createElement('div');
      if (key.toLowerCase().includes('penalty')) row.className = 'negative';
      row.innerHTML = `<span>${scoreBreakdownLabel(result, key)}</span><strong>${key.toLowerCase().includes('penalty') ? '-' : ''}${Math.abs(value)}</strong>`;
      return row;
    });
  box.replaceChildren(...rows);
  return box;
}

function m3ScoreBreakdown(result) {
  const rows = [
    ['Ambulances Score', result.ambulanceScore],
    ['Patients on First Floor Score', result.firstFloorScore],
    ['Patients on Second Floor Score', result.secondFloorScore],
    ['Bonus', result.bonusScore],
    ['Mission 3 Score', result.finalScore]
  ];
  const box = document.createElement('section');
  box.className = 'score-breakdown m3-score-breakdown';
  box.innerHTML = rows.map(([label, value]) => `
    <div>
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');
  return box;
}

function m4ScoreBreakdown(result) {
  const passengerScore = (count) => (result.m4ScoringModelRevision === M4_SCORING_MODEL_REVISION ? count : Math.min(count, 4)) * 20 - Math.max(count - 4, 0) * 20;
  const rows = [
    ['Electric Vehicles', result.vehicleCount * 20],
    ['Vehicle 1 passengers.', passengerScore(result.vehicle1Passengers)],
    ['Vehicle 2 passengers.', passengerScore(result.vehicle2Passengers)],
    ['Passenger color status', 0],
    ['bonus', result.bonusScore],
    ['Mission 4 Score', result.finalScore]
  ];
  const box = document.createElement('section');
  box.className = 'score-breakdown m4-score-breakdown';
  box.innerHTML = rows.map(([label, value]) => `
    <div>
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');
  return box;
}

function m5ScoreBreakdown(result) {
  const rows = [
    ['Waste Batteries Score', result.baseScore],
    ['Bonus', result.bonusScore],
    ['Mission 5 Score', result.finalScore]
  ];
  const box = document.createElement('section');
  box.className = 'score-breakdown m5-score-breakdown';
  box.innerHTML = rows.map(([label, value]) => `
    <div>
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');
  return box;
}

function m6ScoreBreakdown(result) {
  const rows = [
    ['Beverage Cartons', result.baseScore],
    ['Bonus', result.bonusScore],
    ['Mission 6 Score', result.finalScore]
  ];
  const box = document.createElement('section');
  box.className = 'score-breakdown m6-score-breakdown';
  box.innerHTML = rows.map(([label, value]) => `
    <div>
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');
  return box;
}

function simpleMissionScoreBreakdown(result, missionNumber, itemLabel) {
  const rows = [
    [itemLabel, result.baseScore],
    ['Bonus', result.bonusScore],
    [`Mission ${missionNumber} Score`, result.finalScore]
  ];
  const box = document.createElement('section');
  box.className = `score-breakdown m${missionNumber}-score-breakdown`;
  box.innerHTML = rows.map(([label, value]) => `
    <div>
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');
  return box;
}

function m10ScoreBreakdown(result) {
  const rows = [
    ['First Floor Score', result.firstFloorScore],
    ['Second Floor Score', result.secondFloorScore],
    ['Bonus', result.bonusScore],
    ['Mission 10 Score', result.finalScore]
  ];
  const box = document.createElement('section');
  box.className = 'score-breakdown m10-score-breakdown';
  box.innerHTML = rows.map(([label, value]) => `
    <div>
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');
  return box;
}

function m5BatteryControl() {
  const wrap = document.createElement('section');
  wrap.className = 'control-card m5-control-card m3-blue';
  const body = document.createElement('div');
  body.className = 'm5-control-body';
  body.innerHTML = `
    <div class="m5-control-images">
      <img class="m5-area-image" src="/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M5-Waste-Batteries-area.png" alt="Waste batteries area" />
      <img class="m5-battery-image" src="/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M5-Waste-Batteries.png" alt="Waste batteries" />
    </div>
  `;
  const group = document.createElement('div');
  group.className = 'segments m5-number-choices';
  for (let value = 0; value <= 5; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.controlKey = 'batteryCount';
    button.dataset.controlValue = String(value);
    if (Number(state.modalInput.batteryCount || 0) === value) button.classList.add('selected');
    button.addEventListener('click', () => {
      state.modalInput.batteryCount = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  }
  body.append(group);
  wrap.append(body);
  return wrap;
}

function m6CartonControl() {
  const wrap = document.createElement('section');
  wrap.className = 'control-card m6-control-card m3-blue';
  const body = document.createElement('div');
  body.className = 'm6-control-body';
  body.innerHTML = `
    <div class="m6-control-images">
      <img class="m6-area-image" src="/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M6-Beverage-Cartons-area.png" alt="Beverage cartons area" />
      <img class="m6-carton-image" src="/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M6-Beverage-Cartons.png" alt="Beverage carton" />
    </div>
  `;
  const group = document.createElement('div');
  group.className = 'segments m6-number-choices';
  for (let value = 0; value <= 5; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.controlKey = 'cartonCount';
    button.dataset.controlValue = String(value);
    if (Number(state.modalInput.cartonCount || 0) === value) button.classList.add('selected');
    button.addEventListener('click', () => {
      state.modalInput.cartonCount = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  }
  body.append(group);
  wrap.append(body);
  return wrap;
}

function singleItemMissionControl({ missionNumber, key, max, areaSrc, itemSrc, areaAlt, itemAlt, itemFirst = false }) {
  const wrap = document.createElement('section');
  wrap.className = `control-card m${missionNumber}-control-card m3-blue`;
  const body = document.createElement('div');
  body.className = `m${missionNumber}-control-body`;
  body.innerHTML = `
    <div class="m${missionNumber}-control-images">
      ${itemFirst ? `<img class="m${missionNumber}-item-image" src="${itemSrc}" alt="${itemAlt}" />` : `<img class="m${missionNumber}-area-image" src="${areaSrc}" alt="${areaAlt}" />`}
      ${itemFirst ? `<img class="m${missionNumber}-area-image" src="${areaSrc}" alt="${areaAlt}" />` : `<img class="m${missionNumber}-item-image" src="${itemSrc}" alt="${itemAlt}" />`}
    </div>
  `;
  const group = document.createElement('div');
  group.className = `segments m${missionNumber}-number-choices`;
  for (let value = 0; value <= max; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.controlKey = key;
    button.dataset.controlValue = String(value);
    if (Number(state.modalInput[key] || 0) === value) button.classList.add('selected');
    button.addEventListener('click', () => {
      state.modalInput[key] = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  }
  body.append(group);
  wrap.append(body);
  return wrap;
}

function m10BikeControl(label, key, tone, areaSrc) {
  const wrap = document.createElement('section');
  wrap.className = `control-card m10-control-card m10-${tone}`;
  wrap.append(Object.assign(document.createElement('div'), { className: 'control-title', textContent: label }));
  const body = document.createElement('div');
  body.className = 'm10-control-body';
  body.innerHTML = `
    <div class="m10-control-images">
      <img class="m10-area-image" src="${areaSrc}" alt="${label} area" />
      <img class="m10-bike-image" src="/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M10-Malfunctioning-Gigo-Bikes.png" alt="Malfunctioning Gigo bike" />
    </div>
  `;
  const group = document.createElement('div');
  group.className = 'segments m10-number-choices';
  for (let value = 0; value <= 6; value += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.controlKey = key;
    button.dataset.controlValue = String(value);
    if (Number(state.modalInput[key] || 0) === value) button.classList.add('selected');
    button.addEventListener('click', () => {
      if (button.disabled) return;
      state.modalInput[key] = value;
      group.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
      button.classList.add('selected');
      updateModalScore();
    });
    group.append(button);
  }
  body.append(group);
  wrap.append(body);
  return wrap;
}

function modalControls(mission) {
  if (mission === 'M1') return [m1DashboardControls()];
  if (mission === 'M2') return M2_CATEGORIES.map(m2CategoryControl);
  if (mission === 'M3') return [
    m3NumberChoiceControl('Ambulances', 'ambulances', [
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-ambulances-First-floor.png', alt: 'Ambulance station' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-ambulances.png', alt: 'Ambulance', kind: 'object' }
    ], 'blue'),
    m3NumberChoiceControl('Patients on First Floor', 'firstFloorPatients', [
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient-First-floor.png', alt: 'First floor patient area' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient.png', alt: 'Patient', kind: 'object' }
    ], 'yellow'),
    m3NumberChoiceControl('Patients on Second Floor', 'secondFloorPatients', [
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient-Second-floor.png', alt: 'Second floor patient area' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M3-Patient.png', alt: 'Patient', kind: 'object' }
    ], 'blue')
  ];
  if (mission === 'M4') return [
    m4NumberChoiceControl('Electric Vehicles', 'vehicleCount', 2, [
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-EV-Area.png', alt: 'Electric vehicle area' }
    ]),
    m4NumberChoiceControl('Vehicle 1 passengers', 'vehicle1Passengers', 8, [
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-EVcar.png', alt: 'Electric vehicle' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-P1.png', alt: 'Passenger 1', kind: 'object' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-P2.png', alt: 'Passenger 2', kind: 'object' }
    ]),
    m4NumberChoiceControl('Vehicle 2 passengers', 'vehicle2Passengers', 8, [
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-EVcar.png', alt: 'Electric vehicle' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-P1.png', alt: 'Passenger 1', kind: 'object' },
      { src: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M4-P2.png', alt: 'Passenger 2', kind: 'object' }
    ]),
    m4ColorStatusControl()
  ];
  if (mission === 'M5') return [m5BatteryControl()];
  if (mission === 'M6') return [m6CartonControl()];
  if (mission === 'M7') return [singleItemMissionControl({
    missionNumber: 7,
    key: 'tireCount',
    max: 5,
    areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M7-Waste-Tires-area.png',
    itemSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M7-Waste-Tires.png',
    areaAlt: 'Waste tires area',
    itemAlt: 'Waste tire'
  })];
  if (mission === 'M8') return [singleItemMissionControl({
    missionNumber: 8,
    key: 'bottleCount',
    max: 2,
    areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M8-PET-Bottles-area.png',
    itemSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M8-PET-Bottles.png',
    areaAlt: 'PET bottles area',
    itemAlt: 'PET bottle'
  })];
  if (mission === 'M9') return [singleItemMissionControl({
    missionNumber: 9,
    key: 'paperCount',
    max: 5,
    areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M9-Recyclable-Paper-area.png',
    itemSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M9-Recyclable-Paper.png',
    areaAlt: 'Recyclable paper area',
    itemAlt: 'Recyclable paper'
  })];
  if (mission === 'M10') return [
    m10BikeControl('First Floor', 'firstFloorBikes', 'yellow', '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M10-Malfunctioning-Gigo-BikesFirst-FloorArea.png'),
    m10BikeControl('Second Floor', 'secondFloorBikes', 'blue', '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M10-Malfunctioning-Gigo-BikesSecond-FloorArea.png')
  ];
  return [singleItemMissionControl({
    missionNumber: 11,
    key: 'bikeCount',
    max: 6,
    areaSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M11-Functional-Gigo-Bikes-Area.png',
    itemSrc: '/gm-judge-practice/vendor/accepted/r4m-advanced/assets/mission/M11-Functional-Gigo-Bikes.png',
    areaAlt: 'Functional Gigo bikes area',
    itemAlt: 'Functional Gigo bike',
    itemFirst: true
  })];
}

function updateModalScore({ persist = true } = {}) {
  $('modalBody').querySelectorAll('.score-breakdown, .m2-summary').forEach((item) => item.remove());
  const limitConfig = sharedLimitConfig();
  refreshM3PatientOptions();
  refreshM4PassengerOptions();
  refreshM10BikeOptions();
  updateSharedLimitNotice(limitConfig);
  const persistCurrentMission = (result) => {
    if (!persist || state.scoreViewOnly || !state.modalMission) return;
    const next = { ...state.modalInput, ...result, confirmed: true };
    const previous = state.rawInput.missions[state.modalMission];
    if (JSON.stringify(previous || null) === JSON.stringify(next)) return;
    state.rawInput.missions[state.modalMission] = next;
    renderScoring();
    scheduleSave();
  };
  if (state.modalMission === 'M2') {
    refreshM2CarOptions();
    const { finalScore } = m2DraftStats();
    $('modalLiveScore').textContent = `${finalScore} / ${MISSION_MAX.M2} pts`;
    try {
      persistCurrentMission(CALCULATORS.M2(state.modalInput));
    } catch {}
    $('modalBody').append(m2Summary());
    return;
  }
  try {
    const result = CALCULATORS[state.modalMission](state.modalInput);
    $('modalLiveScore').textContent = state.modalMission === 'M1'
      ? `${result.finalScore}/${MISSION_MAX.M1} P`
      : `${result.finalScore} / ${MISSION_MAX[state.modalMission]} pts`;
    persistCurrentMission(result);
    if (state.modalMission === 'M1') {
      syncM1DashboardButtons();
      return;
    }
    $('modalBody').append(state.modalMission === 'M3' ? m3ScoreBreakdown(result) : state.modalMission === 'M4' ? m4ScoreBreakdown(result) : state.modalMission === 'M5' ? m5ScoreBreakdown(result) : state.modalMission === 'M6' ? m6ScoreBreakdown(result) : state.modalMission === 'M7' ? simpleMissionScoreBreakdown(result, 7, 'Waste Tires') : state.modalMission === 'M8' ? simpleMissionScoreBreakdown(result, 8, 'PET Bottles') : state.modalMission === 'M9' ? simpleMissionScoreBreakdown(result, 9, 'Recyclable Paper') : state.modalMission === 'M10' ? m10ScoreBreakdown(result) : state.modalMission === 'M11' ? simpleMissionScoreBreakdown(result, 11, 'Functional Gigo Bikes') : breakdown(result));
  } catch (error) {
    $('modalLiveScore').textContent = error.message;
    if (persist && !state.scoreViewOnly && state.modalMission) {
      const next = { ...state.modalInput, confirmed: true };
      if (JSON.stringify(state.rawInput.missions[state.modalMission] || null) !== JSON.stringify(next)) {
        state.rawInput.missions[state.modalMission] = next;
        try { renderScoring(); } catch {}
        scheduleSave();
      }
    }
  }
}

function openMission(mission) {
  if (summaryIsOpen()) {
    if (!state.scoreViewOnly) return;
    closeSideDrawers();
  }
  if (mission === 'M2' || mission === 'M3' || (mission !== 'M1' && isTabletM4DashboardViewport())) {
    closeModal();
    showDashboardView(mission.toLowerCase());
    $('dashboardMissionBack').focus();
    return;
  }
  state.modalMission = mission;
  syncDashboardNavigationActiveState();
  state.modalInput = structuredClone(state.rawInput.missions[mission] || { confirmed: true });
  if (state.modalInput.confirmed !== true) state.modalInput.confirmed = true;
  if (mission === 'M1') {
    for (const key of ['aAchieved', 'bAchieved', 'cAchieved']) {
      if (Object.hasOwn(state.modalInput, key)) state.modalInput[key] = state.modalInput[key] === true;
    }
    if (typeof state.modalInput.dOther !== 'boolean') {
      if (typeof state.modalInput.dNonAuto === 'boolean') state.modalInput.dOther = state.modalInput.dNonAuto;
      else if (state.modalInput.dMode === 'non-auto') state.modalInput.dOther = true;
      else if (state.modalInput.dMode === 'none') state.modalInput.dOther = false;
    }
    if (typeof state.modalInput.dParkingTower !== 'boolean') {
      if (typeof state.modalInput.dAuto === 'boolean') state.modalInput.dParkingTower = state.modalInput.dAuto;
      else if (state.modalInput.dMode === 'auto') state.modalInput.dParkingTower = true;
      else if (state.modalInput.dMode === 'none') state.modalInput.dParkingTower = false;
    }
  }
  if (mission === 'M2') {
    M2_CATEGORIES.forEach((category) => {
      state.modalInput[category.key] = Number.isInteger(Number(state.modalInput[category.key])) ? Number(state.modalInput[category.key]) : 0;
    });
  }
  if (mission === 'M3') {
    ['ambulances', 'firstFloorPatients', 'secondFloorPatients'].forEach((key) => {
      state.modalInput[key] = Number.isInteger(Number(state.modalInput[key])) ? Number(state.modalInput[key]) : 0;
    });
  }
  if (mission === 'M4') {
    ['vehicleCount', 'vehicle1Passengers', 'vehicle2Passengers'].forEach((key) => {
      state.modalInput[key] = Number.isInteger(Number(state.modalInput[key])) ? Number(state.modalInput[key]) : 0;
    });
    state.modalInput.colorSeparatedCorrectly = state.modalInput.colorSeparatedCorrectly === true;
    const hasSavedMission = Boolean(state.rawInput.missions.M4);
    state.modalM4Touched = {
      vehicleCount: hasSavedMission,
      vehicle1Passengers: hasSavedMission,
      vehicle2Passengers: hasSavedMission
    };
  } else {
    state.modalM4Touched = null;
  }
  if (mission === 'M5') {
    state.modalInput.batteryCount = Number.isInteger(Number(state.modalInput.batteryCount)) ? Number(state.modalInput.batteryCount) : 0;
  }
  if (mission === 'M6') {
    state.modalInput.cartonCount = Number.isInteger(Number(state.modalInput.cartonCount)) ? Number(state.modalInput.cartonCount) : 0;
  }
  if (mission === 'M7') {
    state.modalInput.tireCount = Number.isInteger(Number(state.modalInput.tireCount)) ? Number(state.modalInput.tireCount) : 0;
  }
  if (mission === 'M8') {
    state.modalInput.bottleCount = Number.isInteger(Number(state.modalInput.bottleCount)) ? Number(state.modalInput.bottleCount) : 0;
  }
  if (mission === 'M9') {
    state.modalInput.paperCount = Number.isInteger(Number(state.modalInput.paperCount)) ? Number(state.modalInput.paperCount) : 0;
  }
  if (mission === 'M11') {
    state.modalInput.bikeCount = Number.isInteger(Number(state.modalInput.bikeCount)) ? Number(state.modalInput.bikeCount) : 0;
  }
  if (mission === 'M10') {
    state.modalInput.firstFloorBikes = Number.isInteger(Number(state.modalInput.firstFloorBikes)) ? Number(state.modalInput.firstFloorBikes) : 0;
    state.modalInput.secondFloorBikes = Number.isInteger(Number(state.modalInput.secondFloorBikes)) ? Number(state.modalInput.secondFloorBikes) : 0;
  }
  document.querySelector('.modal').className = mission === 'M4' ? 'modal mission-m4-modal' : mission === 'M3' ? 'modal mission-m3-modal' : mission === 'M5' ? 'modal mission-m5-modal' : mission === 'M6' ? 'modal mission-m6-modal' : mission === 'M7' ? 'modal mission-m7-modal' : mission === 'M8' ? 'modal mission-m8-modal' : mission === 'M9' ? 'modal mission-m9-modal' : mission === 'M10' ? 'modal mission-m10-modal' : mission === 'M11' ? 'modal mission-m11-modal' : mission === 'M2' ? 'modal mission-m2-modal' : mission === 'M1' ? 'modal mission-m1-modal' : 'modal';
  setM1DashboardInline(mission === 'M1');
  const missionName = MISSIONS.find(([id]) => id === mission)?.[1] || mission;
  $('modalTitle').textContent = mission === 'M1' ? 'Mission 1' : mission === 'M2' ? missionHeading(mission, missionName) : `${mission} - ${missionName}`;
  $('modalStatus').textContent = state.scoreViewOnly ? 'Score review' : 'Editing score';
  $('modalStatus').hidden = mission === 'M1';
  $('missionInfoBtn').hidden = mission === 'M1' || !INFO_IMAGES[mission];
  $('modalBody').replaceChildren(...modalControls(mission));
  $('modalBackdrop').hidden = false;
  updateModalScore({ persist: false });
  $('cancelMissionBtn').textContent = 'Back to Main Scoring';
  if (mission === 'M1') $('dashboardMissionBack').focus();
  if (state.scoreViewOnly) {
    $('modalBody').querySelectorAll('button, input, select, textarea').forEach((control) => {
      control.disabled = true;
    });
  }
}

function isTabletM4DashboardViewport() {
  return window.matchMedia('(orientation: landscape) and (min-width: 981px), (orientation: portrait) and (min-width: 621px)').matches;
}

function closeModal() {
  closeMissionInfo();
  closeRuleInfo();
  const wasMissionOpen = state.modalMission !== null;
  state.modalMission = null;
  syncDashboardNavigationActiveState();
  state.modalInput = {};
  state.modalM4Touched = null;
  setM1DashboardInline(false);
  $('missionInfoBtn').hidden = true;
  $('cancelMissionBtn').textContent = 'Back to Main Scoring';
  $('modalBackdrop').hidden = true;
  if (wasMissionOpen && state.dashboardView !== 'main') showDashboardView('main');
}

function returnToMainScoring() {
  if (state.modalMission) closeModal();
  showDashboardView('main');
  $('dashboardNavigation').querySelector('[data-dashboard-view="main"]')?.focus();
}

function scoreConfirmRows(scoreResult, options = {}) {
  const missionRows = enabledMissions().map(([mission, name]) => {
    const score = scoreResult.calculated.missionScores[mission] || 0;
    const maximum = MISSION_MAX[mission];
    return `<div class="score-confirm-row"><span>${mission} — ${name}</span><b aria-label="${score} of ${maximum} points"><strong>${score}</strong><small> / ${maximum} P</small></b></div>`;
  }).join('');
  const penalties = scoreResult.calculated.penalties;
  const penaltyTotal = penalties.totalGeneralPenalty > 0 ? `-${penalties.totalGeneralPenalty}` : '0';
  const totalWeight = scoreResult.calculated.totalRobotWeight === null || scoreResult.calculated.totalRobotWeight === undefined
    ? (inspectionEnabled() ? '-' : 'Not measured')
    : `${scoreResult.calculated.totalRobotWeight} g`;
  const completionTime = formatTime(scoreResult.calculated.completionTimeSeconds) || '-';
  const showTime = options.includeTime !== false;
  const timeRow = options.timeInput
    ? `<div class="score-confirm-row score-confirm-time"><span>Completion Time</span>${completionTimeInputs('score', scoreResult.calculated.completionTimeSeconds)}</div>`
    : showTime ? `<div class="score-confirm-row"><span>Completion Time</span><b>${completionTime}</b></div>` : '';
  return `
    <div class="score-confirm-grid">
      ${missionRows}
      <div class="score-confirm-row penalty"><span>Penalties</span><b>${penaltyTotal}</b></div>
      ${timeRow}
      <div class="score-confirm-row"><span>Total Weight</span><b>${totalWeight}</b></div>
    </div>
  `;
}

function setSummaryTimeInputs(seconds) {
  const parts = timePartsFromSeconds(seconds);
  $('summaryTimeMinutes').value = String(parts.minutes);
  $('summaryTimeSeconds').value = String(parts.seconds);
  $('summaryTimeMillis').value = String(parts.hundredths);
}

function readSummaryCompletionTime() {
  return readCompletionTime('summary');
}

function setupSignaturePad(canvasId, boxId, clearButtonId) {
  const previous = $(canvasId);
  const canvas = previous.cloneNode(true);
  previous.replaceWith(canvas);
  window.LargeSignaturePad.bind(canvas, {
    getValue: () => state.rawInput.studentSignature,
    onChange: value => {
      state.rawInput.studentSignature = value;
      updateSignaturePrompt();
      updateDashboardSubmitState();
      scheduleSave({ preserveSignatureAcknowledgement: true });
    },
    clearButton: $(clearButtonId),
    box: $(boxId)
  });
}

function setupSummarySignaturePad() {
  if ($('summarySubmitPanel').hidden) return;
  setupSignaturePad('summarySignatureCanvas', 'summarySignatureBox', null);
}

function submissionScope() {
  return { moduleId: MODULE_ID, competitionId: state.competition.id, userId: state.user.id,
    sessionId: state.session.id, resetGeneration: resetClient.identity.generation,
    scoringGroup: resetClient.namespace(), teamId: state.team.id, ruleVersion: state.competition.ruleVersion || RULE_VERSION };
}

async function submitScore() {
  if (state.submitting || state.scoreViewOnly || !state.team) return;
  const m4Review = m4ScoringReviewBlocker();
  if (m4Review) { $('submitState').className = 'error'; $('submitState').textContent = m4Review; return; }
  if (state.lottery?.error || !carLotteryDrawId()) {
    $('submitState').className = 'error';
    $('submitState').textContent = 'Car Lottery is unavailable. Return to Team List and reopen, or ask Admin/Printer to check the draw.';
    return;
  }
  if (state.carLotteryLocalError || state.carLotteryRecord?.reviewKeys?.length) {
    $('submitState').className = 'error';
    $('submitState').textContent = state.carLotteryLocalError || 'Car Lottery changed. Reassess the marked M2 counts before submitting.';
    return;
  }
  if (state.rawInput.completionTimeSeconds == null) state.rawInput.completionTimeSeconds = 0;
  if (state.rawInput.totalRobotWeight == null) state.rawInput.totalRobotWeight = inspectionEnabled() ? 0 : null;
  if (!state.rawInput.studentSignature) {
    $('submitState').className = 'error';
    $('submitState').textContent = 'Sign the displayed score in Summary before submitting.';
    return;
  }
  state.submitting = true;
  let scoreAccepted = false;
  let activeScope;
  $('submitState').className = 'workflow-status';
  $('submitState').textContent = 'Submitting...';
  try {
    const scoreResult = currentResult();
    const scope = submissionScope();
    activeScope = scope;
    const intent = {
      eventId: state.competition.eventId,
      competitionId: state.competition.id,
      teamId: state.team.id,
      moduleId: MODULE_ID,
      ruleVersion: state.competition.ruleVersion || RULE_VERSION,
      payload: {
        rawInput: structuredClone(state.rawInput),
        calculated: scoreResult.calculated,
        totalScore: scoreResult.totalScore,
        completionTimeSeconds: scoreResult.calculated.completionTimeSeconds,
        totalRobotWeight: scoreResult.calculated.totalRobotWeight,
        maxTotalScore: MAX_TOTAL_SCORE,
        ...(state.isResubmission ? { correctionReason: state.correctionReason.trim() } : {})
      }
    };
    const previousPending = pendingR4MSubmission(scope);
    const selectionGeneration = state.teamSelectionGeneration;
    const categoryId = state.team.categoryId;
    const stillCurrent = () => state.team?.id === scope.teamId && state.session?.id === scope.sessionId
      && state.team.categoryId === categoryId && state.competition?.id === scope.competitionId
      && state.teamSelectionGeneration === selectionGeneration && !state.scoreViewOnly && !resetClient.blocked
      && state.user?.id === scope.userId && resetClient.identity?.generation === scope.resetGeneration;
    const ensureRecoveryLock = () => ensureLock(scope.teamId, stillCurrent);
    const preserveRecoveryDraft = () => {
      if (!persistLocalScoringDraft({ serverSyncStatus: state.serverDraftSyncStatus || 'pending' }).ok) throw new Error('LOCAL_DRAFT_NOT_SAVED');
    };
    if (previousPending) {
      try { await ensureRecoveryLock(); }
      catch (error) {
        if (stillCurrent()) preserveRecoveryDraft();
        throw error;
      }
    }
    const retired = await resolveRejectedR4MSubmission(scope, body => api('/api/r4m-advanced/preparations/operations/status', { method: 'POST', body }), retireRejectedSubmission);
    if (!stillCurrent()) return;
    if (retired && previousPending?.cancellationRequest) {
      $('submitState').textContent = 'Previous attempt cancelled. Your draft and signature are kept. Press Submit to send the corrected score.';
      return;
    }
    if (!retired && previousPending && !r4mRecoveryEqual(previousPending.intent, intent)) {
      const recovered = await recoverPendingR4MSubmission(scope, intent, {
        readStatus: body => api('/api/r4m-advanced/preparations/operations/status', { method: 'POST', body }),
        cancel: body => api('/api/r4m-advanced/preparations/operations/cancel', { method: 'POST', body }),
        ensureLock: ensureRecoveryLock,
        confirm: message => confirm(message), retireAttempt: retireRejectedSubmission, isCurrent: stillCurrent,
        preserveDraft: preserveRecoveryDraft
      });
      if (!stillCurrent()) return;
      if (recovered) {
        $('submitState').textContent = recovered === 'DECLINED' ? 'Previous attempt kept. Your current draft is unchanged.'
          : 'Previous attempt cancelled. Your draft and signature are kept. Press Submit to send the corrected score.';
        return;
      }
    }
    const correctionBlocker = correctionSubmissionBlocker();
    if (correctionBlocker) { $('submitState').className = 'error'; $('submitState').textContent = correctionBlocker; return; }
    const pendingAtStart = assertR4MSamePendingSubmission(scope, intent);
    await saveDraft();
    if (state.draftLifecycle?.conflict) throw new Error('DRAFT_CONTENT_CONFLICT: reconcile the local and server drafts before submitting. Both drafts are preserved.');
    if (state.localDraftSaveStatus !== 'saved') throw new Error('LOCAL_DRAFT_NOT_SAVED');
    await ensureLock();
    const body = prepareSubmission(scope, intent);
    beginR4MSubmissionRecovery(scope, intent, body);
    const statementVersion = 'R4M_ADVANCED_SCORE_ACK_TH_V1';
    const statementText = 'ข้าพเจ้าได้รับทราบผลคะแนนการแข่งขันที่กรรมการแสดงให้ตรวจสอบแล้ว การลงลายเซ็นนี้เป็นการรับทราบผลคะแนน มิได้หมายถึงการยอมรับหรือรับรองว่าคะแนนดังกล่าวถูกต้อง';
    const scopeBody = { competitionId: state.competition.id, categoryId: state.team.categoryId, teamId: state.team.id };
    const savedPrepareRequest = getR4MRecoveryOperation(scope, body.submissionId, 'prepare');
    const prepareRequest = savedPrepareRequest || {
      operationKey: `${body.submissionId}.prepare`, scope: scopeBody, payload: { rawInput: body.payload.rawInput },
      carLotteryChecks: selectedM2Cars() > 0 || normalizeCarLotteryChecks(state.carLotteryChecks).every((value) => value === 'PASS' || value === 'FAIL')
        ? normalizeCarLotteryChecks(state.carLotteryChecks) : null
    };
    recordR4MRecoveryOperation(scope, body.submissionId, 'prepare', prepareRequest);
    const preparation = await api('/api/r4m-advanced/preparations/prepare', { method: 'POST', body: prepareRequest });
    if (preparation?.persisted !== true || !preparation.preparation?.preparationId
      || !preparation.preparation?.proposedSubmissionId || !preparation.preparation?.runId) {
      throw new Error('PREPARE did not return a durable authoritative preparation.');
    }
    recordR4MRecoveryResponse(scope, body.submissionId, 'prepare', preparation);
    const signatureParts = String(state.rawInput.studentSignature).match(/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!signatureParts?.[1]) throw new Error('The acknowledgement signature is invalid. Please sign again.');
    let acknowledgement = getR4MRecoveryResponse(scope, body.submissionId, 'ack');
    const savedAckRequest = getR4MRecoveryOperation(scope, body.submissionId, 'ack');
    const ackRequest = savedAckRequest || {
      preparationId: preparation.preparation.preparationId,
      operationKey: `${body.submissionId}.ack`,
      scope: scopeBody,
      runId: preparation.preparation.runId,
      rawInput: body.payload.rawInput,
      signerRole: 'STUDENT_TEAM_REPRESENTATIVE',
      signerIdentityRef: null,
      statementVersion,
      statementText,
      signatureBase64: signatureParts[1]
    };
    recordR4MRecoveryOperation(scope, body.submissionId, 'ack', ackRequest);
    const ackStatusRequest = {
      operationType: 'ACKNOWLEDGE', operationKey: ackRequest.operationKey, scope: ackRequest.scope,
      runId: ackRequest.runId, preparationId: ackRequest.preparationId, signerRole: ackRequest.signerRole,
      signerIdentityRef: ackRequest.signerIdentityRef, statementVersion: ackRequest.statementVersion,
      statementText: ackRequest.statementText, signatureBase64: ackRequest.signatureBase64,
      payload: { rawInput: ackRequest.rawInput }
    };
    const validateAckReadback = (result) => result?.acknowledgement?.preparationId === preparation.preparation.preparationId
      && result.acknowledgement.proposedSubmissionId === preparation.preparation.proposedSubmissionId
      && result.acknowledgement.proposedScoreRevision === preparation.preparation.proposedScoreRevision
      && result.acknowledgement.displayedScoreFingerprint === preparation.preparation.displayedScoreFingerprint
      && result.acknowledgement.statementVersion === statementVersion;
    const readAckStatus = async () => {
      const status = await api('/api/r4m-advanced/preparations/operations/status', { method: 'POST', body: ackStatusRequest });
      if (status?.status !== 'SAME_REQUEST_REPLAY' || status.persistedIdentityRead !== true || !validateAckReadback(status)) {
        throw new Error('ACK status did not verify the exact saved acknowledgement identity.');
      }
      return { persisted: true, acknowledgement: status.acknowledgement, recoveryReadback: true };
    };
    const postExactAck = async () => api('/api/r4m-advanced/preparations/acknowledgements/validate', { method: 'POST', body: ackRequest });
    if (acknowledgement) {
      if (!validateAckReadback(acknowledgement)) throw new Error('Saved ACK read-back does not match the current preparation.');
    } else if (pendingAtStart && savedAckRequest) {
      try {
        acknowledgement = await readAckStatus();
      } catch (error) {
        if (error?.data?.status !== 'POLICY_BLOCKED') throw error;
        acknowledgement = await postExactAck();
      }
    } else {
      try {
        acknowledgement = await postExactAck();
      } catch (error) {
        const ambiguous = !error?.status || error.status >= 500;
        if (!ambiguous) throw error;
        try {
          acknowledgement = await readAckStatus();
        } catch (statusError) {
          if (statusError?.data?.status !== 'POLICY_BLOCKED') throw statusError;
          acknowledgement = await postExactAck();
        }
      }
    }
    if (acknowledgement?.persisted !== true
      || acknowledgement.acknowledgement?.preparationId !== preparation.preparation.preparationId) {
      throw new Error('ACK was not durably recorded for the current preparation.');
    }
    recordR4MRecoveryResponse(scope, body.submissionId, 'ack', acknowledgement);
    const savedCommitRequest = getR4MRecoveryOperation(scope, body.submissionId, 'commit');
    const commitRequest = savedCommitRequest || {
      ...body,
      submissionId: preparation.preparation.proposedSubmissionId,
      preparationId: preparation.preparation.preparationId,
      commitOperationKey: `${body.submissionId}.commit`,
      statementVersion,
      statementText,
      ...(state.isResubmission ? { correctionReason: state.correctionReason.trim() } : {})
    };
    recordR4MRecoveryOperation(scope, body.submissionId, 'commit', commitRequest);
    const postExactCommit = () => api('/api/submissions', { method: 'POST', body: commitRequest });
    let result;
    try {
      result = await postExactCommit();
    } catch (error) {
      const ambiguous = !error?.status || error.status >= 500;
      if (!ambiguous) throw error;
      // There is no COMMIT status route. The existing COMMIT identity is
      // idempotent, so replay only this exact saved request and key once.
      result = await postExactCommit();
    }
    if (result?.score?.submissionId !== preparation.preparation.proposedSubmissionId
      || result?.score?.moduleId !== MODULE_ID || result?.score?.ruleVersion !== RULE_VERSION
      || !result.score.payload || !result.commitOperationId || !result.resultId
      || !(await validateR4MCommitReadback(scope, body.submissionId, result))) {
      throw new Error('No matching authoritative COMMIT read-back returned. Please retry.');
    }
    recordR4MRecoveryResponse(scope, body.submissionId, 'commit', result);
    clearR4MSubmissionRecovery(scope, body.submissionId);
    confirmSubmission(scope, body.submissionId);
    scoreAccepted = true;
    markLocalDraftOfficiallySubmitted(result.score.submissionId);
    $('submitState').className = 'workflow-status';
    $('submitState').textContent = result.idempotent ? 'Practice submission already accepted — not official' : 'Practice submitted — not official';
    if (state.team) await api('/api/locks/release', { method: 'POST', body: { teamId: state.team.id } }).catch(() => {});
    stopHeartbeat();
    state.team = null;
    await loadTeams();
    show('teams');
  } catch (error) {
    if (scoreAccepted) {
      state.scoreViewOnly = true;
      $('submitState').className = 'workflow-status';
      $('submitState').textContent = 'Score saved. Could not return to the team list. Reconnect and reload this page.';
    } else {
      if (activeScope) {
        let cancellationPending = false;
        try { cancellationPending = Boolean(pendingR4MSubmission(activeScope)?.cancellationRequest); } catch { /* Preserve unreadable journals. */ }
        const retired = await resolveRejectedR4MSubmission(activeScope,
          body => api('/api/r4m-advanced/preparations/operations/status', { method: 'POST', body }), retireRejectedSubmission);
        if (retired && cancellationPending && state.team?.id === activeScope.teamId) {
          $('submitState').className = 'workflow-status';
          $('submitState').textContent = 'Previous attempt cancelled. Your draft and signature are kept. Press Submit to send the corrected score.';
          return;
        }
      }
      $('submitState').className = 'error';
      $('submitState').textContent = submissionErrorMessage(error);
    }
  } finally {
    state.submitting = false;
  }
}

document.querySelectorAll('[data-penalty-counter]').forEach((button) => {
  button.addEventListener('click', () => {
    if (state.scoreViewOnly) return;
    const key = button.dataset.penaltyCounter;
    state.rawInput.penalties[key] = Math.max(0, Number(state.rawInput.penalties[key] || 0) + Number(button.dataset.delta));
    renderScoring();
    scheduleSave();
  });
});

document.querySelectorAll('[data-penalty-toggle]').forEach((button) => {
  button.addEventListener('click', () => {
    if (state.scoreViewOnly) return;
    state.rawInput.penalties[button.dataset.penaltyToggle] = button.dataset.value === 'true';
    renderScoring();
    scheduleSave();
  });
});

$('loginForm').addEventListener('submit', login);
$('initializationRetry').addEventListener('click', restore);
$('teamSearch').addEventListener('input', () => {
  state.teamSearch = $('teamSearch').value;
  renderTeamList();
});
$('logoutBtn').addEventListener('click', (event) => {
  event.preventDefault();
  event.stopPropagation();
  logoutWithConfirmation().catch((error) => alert(error.message));
});
$('backBtn').addEventListener('click', handleBackButton);
$('dashboardHomeBtn').addEventListener('click', backToTeams);
const dashboardNavigation = $('dashboardNavigation');
let pendingNavigationTap = null;
dashboardNavigation.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('.dashboard-tabs [data-dashboard-view]');
  if (!button || event.pointerType !== 'touch') {
    pendingNavigationTap = null;
    return;
  }
  pendingNavigationTap = {
    view: button.dataset.dashboardView,
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    scrollTop: dashboardNavigation.scrollTop,
    startedAt: performance.now(),
    moved: false,
    released: false
  };
}, { capture: true, passive: true });
dashboardNavigation.addEventListener('pointermove', (event) => {
  if (!pendingNavigationTap || event.pointerId !== pendingNavigationTap.pointerId) return;
  if (Math.hypot(event.clientX - pendingNavigationTap.x, event.clientY - pendingNavigationTap.y) > 10) pendingNavigationTap.moved = true;
}, { capture: true, passive: true });
dashboardNavigation.addEventListener('pointerup', (event) => {
  const tap = pendingNavigationTap;
  if (!tap || event.pointerId !== tap.pointerId) return;
  const releasedButton = event.target.closest('.dashboard-tabs [data-dashboard-view]');
  tap.released = Boolean(releasedButton && releasedButton.dataset.dashboardView === tap.view
    && !tap.moved
    && dashboardNavigation.scrollTop === tap.scrollTop
    && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= 10);
  tap.endedAt = performance.now();
}, { capture: true, passive: true });
dashboardNavigation.addEventListener('pointercancel', (event) => {
  if (pendingNavigationTap?.pointerId === event.pointerId) {
    pendingNavigationTap.canceled = true;
    pendingNavigationTap.endedAt = performance.now();
  }
}, { capture: true, passive: true });
dashboardNavigation.addEventListener('click', (event) => {
  const openPenaltyCategories = event.target.closest('[data-open-penalty-categories]');
  if (openPenaltyCategories) {
    setPenaltyOpen(true);
    return;
  }
  const counter = event.target.closest('[data-dashboard-penalty-counter]');
  if (counter) {
    if (state.scoreViewOnly) return;
    const key = counter.dataset.dashboardPenaltyCounter;
    state.rawInput.penalties[key] = Math.max(0, Number(state.rawInput.penalties[key] || 0) + Number(counter.dataset.delta));
    renderScoring();
    scheduleSave();
    return;
  }
  const clickedButton = event.target.closest('[data-dashboard-view]');
  if (!clickedButton) return;
  let button = clickedButton;
  const tap = pendingNavigationTap;
  pendingNavigationTap = null;
  // iPad Safari can retarget the synthesized click after a stationary touch; only
  // reconcile a neighboring target when the same tab received both pointer edges.
  if (event.detail > 0 && tap && performance.now() - (tap.endedAt || tap.startedAt) <= 800
    && clickedButton.dataset.dashboardView !== tap.view) {
    // Safari may retarget pointerup as well as the synthesized click. Use the
    // touch origin for a stationary, non-scrolling gesture; movement/cancel
    // still prevents a scroll gesture from activating a tab.
    const safeTap = !tap.canceled && !tap.moved && dashboardNavigation.scrollTop === tap.scrollTop;
    if (!safeTap) {
      navigationDiagnostic?.ignoredGestureClick(clickedButton.dataset.dashboardView, tap.view);
      return;
    }
    button = dashboardNavigation.querySelector(`.dashboard-tabs [data-dashboard-view="${CSS.escape(tap.view)}"]`) || clickedButton;
    navigationDiagnostic?.retargetedClick(clickedButton.dataset.dashboardView, button.dataset.dashboardView);
  }
  const view = button.dataset.dashboardView;
  navigationDiagnostic?.handlerEntry(view);
  if (view === 'summary') {
    closeModal();
    showDashboardView('summary');
    return;
  }
  closeModal();
  showDashboardView(view);
});
$('dashboardLotteryView').addEventListener('click', (event) => {
  const button = event.target.closest('[data-car-check]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const index = Number(button.dataset.carIndex);
  if (!Number.isInteger(index) || index < 0 || index >= 9) return;
  changeLocalCarLotteryAssessment(index, button.dataset.carCheck);
});
$('dashboardM3View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m3-choice]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const key = button.dataset.m3Choice;
  const value = Number(button.dataset.m3Value);
  if (!['ambulances', 'firstFloorPatients', 'secondFloorPatients'].includes(key)
    || !Number.isInteger(value) || value < 0 || value > 4) return;
  const currentInput = m3Input();
  if (m3ChoiceDisabled(key, value, currentInput)) return;
  const nextInput = { ...(state.rawInput.missions.M3 || {}), [key]: value, confirmed: true };
  const validation = m3DraftValidation(nextInput);
  state.rawInput.missions.M3 = validation.valid
    ? { ...nextInput, ...validation.result }
    : nextInput;
  renderScoring();
  scheduleSave();
});
$('dashboardM4View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m4-choice]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const key = button.dataset.m4Choice;
  const value = Number(button.dataset.m4Value);
  const maximum = key === 'vehicleCount' ? 2 : M4_PASSENGER_KEYS.includes(key) ? 4 : -1;
  if (maximum < 0 || !Number.isInteger(value) || value < 0 || value > maximum) return;
  const current = state.rawInput.missions.M4 || {};
  if (m4ChoiceDisabled(key, value, current)) return;
  const isNewDraft = !state.rawInput.missions.M4;
  const baseInput = isNewDraft
    ? { vehicleCount: 0, vehicle1BlackPassengers: 0, vehicle1WhitePassengers: 0, vehicle2BlackPassengers: 0, vehicle2WhitePassengers: 0 }
    : current;
  // An existing scoring control is the explicit review action; no extra confirmation UI.
  const reviewedInput = { ...baseInput, m4ScoringModelRevision: M4_SCORING_MODEL_REVISION };
  const nextInput = key === 'vehicleCount'
    ? transitionM4VehicleCount(reviewedInput, value)
    : { ...reviewedInput, [key]: value };
  nextInput.confirmed = true;
  const validation = m4DraftValidation(nextInput);
  state.rawInput.missions.M4 = validation.valid
    ? { ...nextInput, ...validation.result }
    : nextInput;
  renderScoring();
  scheduleSave();
});
$('dashboardM5View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m5-battery-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const batteryCount = Number(button.dataset.m5BatteryCount);
  if (!Number.isInteger(batteryCount) || batteryCount < 0 || batteryCount > 5) return;
  const nextInput = { ...(state.rawInput.missions.M5 || {}), batteryCount, confirmed: true };
  state.rawInput.missions.M5 = { ...nextInput, ...CALCULATORS.M5(nextInput) };
  renderScoring();
  scheduleSave();
});
$('dashboardM6View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m6-carton-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const cartonCount = Number(button.dataset.m6CartonCount);
  if (!Number.isInteger(cartonCount) || cartonCount < 0 || cartonCount > 5) return;
  const nextInput = { ...(state.rawInput.missions.M6 || {}), cartonCount, confirmed: true };
  state.rawInput.missions.M6 = { ...nextInput, ...CALCULATORS.M6(nextInput) };
  renderScoring();
  scheduleSave();
});
$('dashboardM7View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m7-tire-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const tireCount = Number(button.dataset.m7TireCount);
  if (!Number.isInteger(tireCount) || tireCount < 0 || tireCount > 5) return;
  const nextInput = { ...(state.rawInput.missions.M7 || {}), tireCount, confirmed: true };
  state.rawInput.missions.M7 = { ...nextInput, ...CALCULATORS.M7(nextInput) };
  renderScoring();
  scheduleSave();
});
$('dashboardM8View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m8-bottle-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const bottleCount = Number(button.dataset.m8BottleCount);
  if (!Number.isInteger(bottleCount) || bottleCount < 0 || bottleCount > 2) return;
  const nextInput = { ...(state.rawInput.missions.M8 || {}), bottleCount, confirmed: true };
  state.rawInput.missions.M8 = { ...nextInput, ...CALCULATORS.M8(nextInput) };
  renderScoring();
  scheduleSave();
});
$('dashboardM9View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m9-paper-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const paperCount = Number(button.dataset.m9PaperCount);
  if (!Number.isInteger(paperCount) || paperCount < 0 || paperCount > 5) return;
  const nextInput = { ...(state.rawInput.missions.M9 || {}), paperCount, confirmed: true };
  state.rawInput.missions.M9 = { ...nextInput, ...CALCULATORS.M9(nextInput) };
  renderScoring();
  scheduleSave();
});
$('dashboardM10View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m10-floor][data-m10-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const floorKey = button.dataset.m10Floor;
  const count = Number(button.dataset.m10Count);
  if (!['firstFloorBikes', 'secondFloorBikes'].includes(floorKey) || !Number.isInteger(count) || count < 0 || count > 6) return;
  const current = state.rawInput.missions.M10 || {};
  const firstFloorBikes = floorKey === 'firstFloorBikes' ? count : Number(current.firstFloorBikes || 0);
  const secondFloorBikes = floorKey === 'secondFloorBikes' ? count : Number(current.secondFloorBikes || 0);
  if (firstFloorBikes + secondFloorBikes > 6) return;
  const nextInput = { ...current, firstFloorBikes, secondFloorBikes, confirmed: true };
  state.rawInput.missions.M10 = { ...nextInput, ...CALCULATORS.M10(nextInput) };
  renderScoring();
  scheduleSave();
});
$('dashboardM11View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m11-bike-count]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const bikeCount = Number(button.dataset.m11BikeCount);
  if (!Number.isInteger(bikeCount) || bikeCount < 0 || bikeCount > 6) return;
  const nextInput = { ...(state.rawInput.missions.M11 || {}), bikeCount, confirmed: true };
  state.rawInput.missions.M11 = { ...nextInput, ...CALCULATORS.M11(nextInput) };
  renderScoring();
  scheduleSave();
});
$('reviewM2Button').addEventListener('click', openM2Review);
$('dashboardM2View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-m2-choice]');
  if (!button || button.disabled || !state.team || state.scoreViewOnly) return;
  const key = button.dataset.m2Choice;
  const value = Number(button.dataset.m2Value);
  const category = M2_CATEGORIES.find((item) => item.key === key);
  if (!category || !Number.isInteger(value) || value < 0 || value > category.max) return;
  const nextInput = { ...m2Input(), [key]: value };
  const currentTotal = selectedM2Cars();
  const nextTotal = selectedM2Cars(nextInput);
  // Confirming an unchanged count must remain possible while another color
  // still needs a reduction. The existing overall PASS limit still rejects increases.
  const confirmingReference = state.carLotteryRecord?.reviewKeys.includes(key) && value === m2Input()[key];
  if (nextTotal > countPassedCars() && nextTotal >= currentTotal && !confirmingReference) return;
  if (value > colorPassLimit(key, m2RandomOrder(state.team), state.carLotteryChecks)) return;
  if (!reassessLocalM2Count(key, value)) return;
  const result = CALCULATORS.M2(nextInput);
  state.rawInput.missions.M2 = { ...nextInput, ...result };
  renderScoring();
  scheduleSave();
});
$('dashboardViolation50View').addEventListener('click', (event) => {
  const button = event.target.closest('[data-dashboard-penalty-counter]');
  if (!button || state.scoreViewOnly) return;
  const key = button.dataset.dashboardPenaltyCounter;
  state.rawInput.penalties[key] = Math.max(0, Number(state.rawInput.penalties[key] || 0) + Number(button.dataset.delta));
  renderScoring();
  scheduleSave();
});
$('inspectionBackBtn').addEventListener('click', backFromInspection);
$('cancelInspectionBtn').addEventListener('click', () => {
  cancelStandaloneInspection();
});
$('confirmInspectionBtn').addEventListener('click', () => saveInspection(true));
$('dashboardSubmitButton').addEventListener('click', submitScore);
$('summaryViewPenaltyBtn').addEventListener('click', openPenaltyFromSummary);
$('summaryViewCloseBtn').addEventListener('click', () => setSummaryOpen(false));
$('officialResultClose').addEventListener('click', closeScoreViewToTeams);
$('summaryTimeMinutes').addEventListener('input', () => {
  state.rawInput.completionTimeSeconds = readSummaryCompletionTime();
  renderSummary();
  scheduleSave();
});
$('summaryTimeSeconds').addEventListener('input', () => {
  state.rawInput.completionTimeSeconds = readSummaryCompletionTime();
  renderSummary();
  scheduleSave();
});
$('summaryTimeMillis').addEventListener('input', () => {
  state.rawInput.completionTimeSeconds = readSummaryCompletionTime();
  renderSummary();
  scheduleSave();
});
$('summaryDrawerTab').addEventListener('click', toggleSummary);
$('closeSummaryDrawerBtn')?.addEventListener('click', closeSummaryDrawer);
$('summaryDrawer').addEventListener('click', (event) => {
  if (event.target === $('summaryDrawer')) closeSummaryDrawer();
});
$('ruleInfoTab')?.addEventListener('click', openRuleInfo);
$('cancelMissionBtn').addEventListener('click', returnToMainScoring);
$('dashboardMissionBack').addEventListener('click', returnToMainScoring);
$('missionInfoBtn')?.addEventListener('click', openMissionInfo);
$('closeInfoBtn')?.addEventListener('click', closeMissionInfo);
$('infoBackdrop')?.addEventListener('click', (event) => {
  if (event.target === $('infoBackdrop')) closeMissionInfo();
});
$('closeRuleInfoBtn')?.addEventListener('click', closeRuleInfo);
$('ruleInfoBackdrop')?.addEventListener('click', (event) => {
  if (event.target === $('ruleInfoBackdrop')) closeRuleInfo();
});
document.addEventListener('dblclick', (event) => event.preventDefault(), { passive: false });
document.addEventListener('touchmove', (event) => {
  const scoreOnly = !$('scoringPage').hidden
    && $('modalBackdrop').hidden
    && $('summaryDrawer').hidden;
  const targetCanScroll = event.target instanceof Element
    && (event.target.closest('.dashboard-content')
      || (state.dashboardView === 'violation5' && event.target.closest('#dashboardNavigation')));
  if (scoreOnly && !targetCanScroll) event.preventDefault();
}, { passive: false });
const teamHeaderResizeObserver = new ResizeObserver(() => requestAnimationFrame(fitTeamNameHeader));
for (const grid of document.querySelectorAll('.score-header .team-grid')) teamHeaderResizeObserver.observe(grid);
window.addEventListener('resize', () => requestAnimationFrame(fitTeamNameHeader));
window.addEventListener('orientationchange', () => requestAnimationFrame(fitTeamNameHeader));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (state.modalMission || /^m(?:[2-9]|10|11)$/.test(state.dashboardView)) {
      returnToMainScoring();
      return;
    }
    setSummaryOpen(false);
    setPenaltyOpen(false);
    closeMissionInfo();
    closeRuleInfo();
  }
});

setupCompletionTimeInputShortcuts();
restore();
