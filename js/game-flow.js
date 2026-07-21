// ARCHIVE 705 — 게임 흐름 상태 머신
// intro → 1막(캘리브레이션) → 2막(금성→화성) → 3막(지구) → 에필로그(자유 탐색)
//
// 진행 위치는 sessionStorage 체크포인트에 막 단위로 저장되어, 실수로
// 새로고침해도 해당 막의 처음부터 재개된다 (탭을 닫으면 소멸 — 기록 없음).
// 교사용: URL에 ?act=1|venus|mars|earth|free 를 붙이면 해당 지점으로 점프.

import { INTRO_CARDS, ACT1, MISSIONS, EARTH_ENDING, FLOW } from './dialogue.js';
import { say, sayPassive, hideBubble, showLumen } from './lumen.js';
import { runMission } from './missions.js';
import { renderEarthStage, setAlive } from './planet-view.js';
import { showOverlay, hideOverlay, runQuiz, waitClick, escapeHTML, buildInteractionSVG, delay } from './ui.js';

const missionTag = () => document.getElementById('mission-tag');
const caption = () => document.getElementById('planet-caption');
const btnProceed = () => document.getElementById('btn-proceed');

// ── 체크포인트 ────────────────────────────────
const CK_KEY = 'archive705.stage';
const STAGE_ORDER = ['act1', 'venus', 'mars', 'earth'];
const STAGE_ALIASES = {
  intro: 'intro',
  '1': 'act1', act1: 'act1',
  '2': 'venus', venus: 'venus',
  mars: 'mars',
  '3': 'earth', earth: 'earth',
  free: 'free',
};

function saveCheckpoint(stage) {
  try { sessionStorage.setItem(CK_KEY, stage); } catch { /* 시크릿 모드 등 */ }
}
function clearCheckpoint() {
  try { sessionStorage.removeItem(CK_KEY); } catch { /* 무시 */ }
}
function resolveStartStage() {
  const param = new URLSearchParams(location.search).get('act');
  if (param && STAGE_ALIASES[param]) return STAGE_ALIASES[param];
  try {
    const saved = sessionStorage.getItem(CK_KEY);
    if (saved && (STAGE_ORDER.includes(saved) || saved === 'free')) return saved;
  } catch { /* 무시 */ }
  return 'intro';
}

// ── 진행도 표시 ───────────────────────────────
function setProgress(stage) {
  const seq = ['intro', ...STAGE_ORDER];
  const idx = stage === 'free' ? seq.length : seq.indexOf(stage);
  document.querySelectorAll('#progress li').forEach((li, i) => {
    li.classList.toggle('done', i < idx);
    li.classList.toggle('current', i === idx);
  });
}

export async function runGame(sim) {
  const start = resolveStartStage();

  if (start === 'intro') {
    setProgress('intro');
    await intro();
  }

  document.getElementById('sim-screen').hidden = false;
  showLumen();
  guardRefresh(true);

  if (start === 'free') {
    setProgress('free');
    await freeExplore(sim);
    await endingLoop(sim);
    return;
  }

  if (start !== 'intro' && start !== 'act1') sayPassive(FLOW.resume);

  const stages = {
    act1: () => act1(sim),
    venus: () => actVenus(sim),
    mars: () => actMars(sim),
    earth: () => act3(sim),
  };
  let idx = STAGE_ORDER.indexOf(start === 'intro' ? 'act1' : start);
  for (; idx < STAGE_ORDER.length; idx++) {
    const stage = STAGE_ORDER[idx];
    saveCheckpoint(stage);
    setProgress(stage);
    await stages[stage]();
  }
  await epilogue(sim);
}

// ── 새로고침 실수 방지 ─────────────────────────
function onBeforeUnload(e) {
  e.preventDefault();
  e.returnValue = '';
}
function guardRefresh(on) {
  if (on) addEventListener('beforeunload', onBeforeUnload);
  else removeEventListener('beforeunload', onBeforeUnload);
}

// ── 인트로 ────────────────────────────────────
async function intro() {
  for (let i = 0; i < INTRO_CARDS.length; i++) {
    const c = INTRO_CARDS[i];
    const last = i === INTRO_CARDS.length - 1;
    const root = showOverlay(`
      <div class="card">
        <span class="intro-step">${escapeHTML(c.step)}</span>
        <h1>${escapeHTML(c.title)}</h1>
        <p class="body" style="white-space: pre-line">${escapeHTML(c.body)}</p>
        <div class="actions">
          <button class="btn ghost spread" id="intro-skip">건너뛰기</button>
          <button class="btn primary" id="intro-next">${last ? '캘리브레이션 시작' : '다음'}</button>
        </div>
      </div>
    `);
    const which = await Promise.race([
      waitClick(root.querySelector('#intro-next')).then(() => 'next'),
      waitClick(root.querySelector('#intro-skip')).then(() => 'skip'),
    ]);
    if (which === 'skip') break;
  }
  hideOverlay();
}

// ── 1막: 캘리브레이션 ─────────────────────────
const DWELL_MS = 600; // 한 상태를 "관찰했다"로 인정하는 최소 체류 시간

// 요구된 모든 상태에 충분히 머물렀을 때 진행 버튼이 켜지는 관찰 과제
function observationTask(sim, { doneLabel, requiredLabels }) {
  return new Promise((resolve) => {
    const btn = btnProceed();
    btn.hidden = false;
    btn.disabled = true;
    btn.textContent = doneLabel;

    const isExplored = () => {
      const dwell = sim.getTracked();
      return dwell && requiredLabels.every((l) => (dwell[l] || 0) >= DWELL_MS);
    };
    const check = () => {
      if (btn.disabled && isExplored()) {
        btn.disabled = false;
        btn.classList.add('pulse');
      }
    };
    sim.onInput(check);
    // 슬라이더를 멈추고 머무는 시간도 인정해야 하므로 주기 점검 병행
    const timer = setInterval(check, 400);

    btn.addEventListener('click', () => {
      sim.offInput(check);
      clearInterval(timer);
      btn.hidden = true;
      btn.classList.remove('pulse');
      resolve();
    }, { once: true });
  });
}

async function act1(sim) {
  missionTag().hidden = false;
  missionTag().textContent = '1막 — 캘리브레이션';
  caption().textContent = '시뮬레이션 행성 (캘리브레이션)';

  await say(ACT1.enter);

  // 과제 1: 질량 고정, 거리만 조작 → 물의 세 가지 상태를 모두 관찰
  sim.setValues(1, 1);
  sim.setLocked({ d: false, m: true });
  sim.startTracking((s) => (s.water === 'vapor' ? '수증기' : s.water === 'liquid' ? '액체' : '얼음'));
  await say(ACT1.task1, { keepOpen: true });
  await observationTask(sim, {
    doneLabel: ACT1.task1DoneBtn,
    requiredLabels: ['수증기', '액체', '얼음'],
  });
  hideBubble();
  await runQuiz(ACT1.quiz1);
  await say(ACT1.quiz1.correctSay);

  // 과제 2: 거리 고정, 질량만 조작 → 대기 없음/희박/유지를 모두 관찰
  sim.setValues(1, 1);
  sim.setLocked({ d: true, m: false });
  sim.startTracking((s) => (s.A < 0.15 ? '대기 없음' : s.A < 0.99 ? '희박한 대기' : '대기 유지'));
  await say(ACT1.task2, { keepOpen: true });
  await observationTask(sim, {
    doneLabel: ACT1.task2DoneBtn,
    requiredLabels: ['대기 없음', '희박한 대기', '대기 유지'],
  });
  hideBubble();
  await runQuiz(ACT1.quiz2);
  await say(ACT1.quiz2.correctSay);

  // 자유 조작
  sim.stopTracking();
  sim.unlockAll();
  await say(ACT1.free.slice(0, 2));
  sayPassive(ACT1.free[2]);
  const btn = btnProceed();
  btn.hidden = false;
  btn.disabled = false;
  btn.textContent = ACT1.freeBtn;
  btn.classList.add('pulse');
  await waitClick(btn);
  btn.hidden = true;
  btn.classList.remove('pulse');
  hideBubble();
}

// ── 2막: 금성 → 화성 ──────────────────────────
async function actVenus(sim) {
  await runMission(sim, MISSIONS.venus);
  // 온실 효과 오개념 방지: 폭주를 배운 직후 "적당한 온실 효과"와 대비
  await say(FLOW.afterVenus);
}

async function actMars(sim) {
  await runMission(sim, MISSIONS.mars);
}

// ── 3막: 지구 ─────────────────────────────────
async function act3(sim) {
  // 노이즈가 걷히면 맨 암석 행성부터 시작해, 권역이 하나씩 깨어난다
  await runMission(sim, MISSIONS.earth, {
    skipQuizzes: true,
    onBeforeReveal: () => renderEarthStage('barren', sim.getState()),
  });

  const order = [
    ['geo', 'barren'],
    ['atmo', 'atmo'],
    ['hydro', 'hydro'],
    ['bio', 'bio'],
  ];
  const badges = order.map(([k]) => document.getElementById(`badge-${k}`));
  badges.forEach((b) => {
    b.classList.remove('on');
    b.querySelector('.badge-state').textContent = 'X';
  });
  await delay(500);
  for (const [key, stage] of order) {
    const b = document.getElementById(`badge-${key}`);
    b.classList.add('on', 'flash');
    b.querySelector('.badge-state').textContent = 'O';
    renderEarthStage(stage, sim.getState());
    await delay(1100);
    b.classList.remove('flash');
  }
  setAlive(true);
  await say(EARTH_ENDING.bioSay);

  // 권역 상호작용 다이어그램
  const root = showOverlay(`
    <div class="card">
      <span class="intro-step">TRR-03 — EARTH</span>
      <h2>${escapeHTML(EARTH_ENDING.interactTitle)}</h2>
      ${buildInteractionSVG()}
      <div class="actions"><button class="btn primary" id="to-summary">핵심 정리 보기</button></div>
    </div>
  `);
  sayPassive(EARTH_ENDING.interactSay);
  await waitClick(root.querySelector('#to-summary'));
  hideBubble();

  // 핵심 정리 (활동지 옮겨 적기용)
  const lines = EARTH_ENDING.summaryLines
    .map((l, i) => `<li><span class="num">${i + 1}</span><span><b>${escapeHTML(l.head)}</b><br>${l.body}</span></li>`)
    .join('');
  const sumRoot = showOverlay(`
    <div class="card summary-card">
      <div class="summary-title-sub">${escapeHTML(EARTH_ENDING.summarySub)}</div>
      <h2>${escapeHTML(EARTH_ENDING.summaryTitle)}</h2>
      <ul class="summary-lines">${lines}</ul>
      <p class="dim">${escapeHTML(EARTH_ENDING.summaryNote)}</p>
      <div class="actions"><button class="btn primary" id="to-epilogue">복원 기록 종료</button></div>
    </div>
  `);
  await waitClick(sumRoot.querySelector('#to-epilogue'));
  hideOverlay();
}

// ── 에필로그·자유 탐색 ────────────────────────
async function epilogue(sim) {
  await say(EARTH_ENDING.epilogue, { keepOpen: true });
  await endingLoop(sim);
}

// 엔딩 카드 ↔ 자유 탐색을 오가는 루프
async function endingLoop(sim) {
  for (;;) {
    const root = showOverlay(`
      <div class="card" style="text-align:center">
        <span class="intro-step">RESTORATION COMPLETE</span>
        <h1>ARCHIVE 705</h1>
        <p class="body">모든 행성 기록이 복원되었습니다.</p>
        <div class="actions" style="justify-content:center">
          <button class="btn" id="btn-free">자유 탐색 모드</button>
          <button class="btn primary" id="btn-restart">처음부터 다시</button>
        </div>
      </div>
    `);
    const which = await Promise.race([
      waitClick(root.querySelector('#btn-restart')).then(() => 'restart'),
      waitClick(root.querySelector('#btn-free')).then(() => 'free'),
    ]);
    if (which === 'restart') {
      clearCheckpoint();
      guardRefresh(false);
      location.reload();
      return;
    }
    await freeExplore(sim);
  }
}

// 완주 후 자유 탐색: 수업 마무리 토론용 샌드박스
async function freeExplore(sim) {
  hideOverlay();
  saveCheckpoint('free');
  setProgress('free');
  missionTag().hidden = false;
  missionTag().textContent = '자유 탐색 모드';
  caption().textContent = '자유 탐색 — 나만의 행성';
  setAlive(true);
  sim.unlockAll();
  sim.refresh();
  sayPassive(FLOW.freeMode);

  const btn = btnProceed();
  btn.hidden = false;
  btn.disabled = false;
  btn.textContent = FLOW.freeModeBtn;
  btn.classList.remove('pulse');
  await waitClick(btn);
  btn.hidden = true;
  hideBubble();
}
