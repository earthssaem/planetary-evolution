// ARCHIVE 705 — 게임 흐름 상태 머신
// intro → 1막(캘리브레이션) → 2막(금성→화성) → 3막(지구) → 에필로그

import { INTRO_CARDS, ACT1, MISSIONS, EARTH_ENDING } from './dialogue.js';
import { say, sayPassive, hideBubble, showLumen } from './lumen.js';
import { runMission } from './missions.js';
import { showOverlay, hideOverlay, runQuiz, waitClick, escapeHTML, buildInteractionSVG, delay } from './ui.js';

const missionTag = () => document.getElementById('mission-tag');
const caption = () => document.getElementById('planet-caption');
const btnProceed = () => document.getElementById('btn-proceed');

export async function runGame(sim) {
  await intro();

  document.getElementById('sim-screen').hidden = false;
  showLumen();
  guardRefresh(true);

  await act1(sim);
  await act2(sim);
  await act3(sim);
  await epilogue();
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
// 슬라이더 탐색 조건이 충족되면 진행 버튼이 켜지는 관찰 과제
function observationTask(sim, { doneLabel, isExplored }) {
  return new Promise((resolve) => {
    const btn = btnProceed();
    btn.hidden = false;
    btn.disabled = true;
    btn.textContent = doneLabel;

    const check = () => {
      if (isExplored(sim.getTracked())) {
        btn.disabled = false;
        btn.classList.add('pulse');
        sim.offInput(check);
      }
    };
    sim.onInput(check);
    check();

    btn.addEventListener('click', () => {
      sim.offInput(check);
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

  // 과제 1: 질량 고정, 거리만 조작
  sim.setValues(1, 1);
  sim.setLocked({ d: false, m: true });
  sim.startTracking('d');
  await say(ACT1.task1, { keepOpen: true });
  await observationTask(sim, {
    doneLabel: ACT1.task1DoneBtn,
    isExplored: (t) => t && t.min <= 0.75 && t.max >= 1.4,
  });
  hideBubble();
  await runQuiz(ACT1.quiz1);
  await say(ACT1.quiz1.correctSay);

  // 과제 2: 거리 고정, 질량만 조작
  sim.setValues(1, 1);
  sim.setLocked({ d: true, m: false });
  sim.startTracking('m');
  await say(ACT1.task2, { keepOpen: true });
  await observationTask(sim, {
    doneLabel: ACT1.task2DoneBtn,
    isExplored: (t) => t && t.min <= 0.15 && t.max >= 0.9,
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
async function act2(sim) {
  await runMission(sim, MISSIONS.venus);
  await runMission(sim, MISSIONS.mars);
}

// ── 3막: 지구 ─────────────────────────────────
async function act3(sim) {
  await runMission(sim, MISSIONS.earth, { skipQuizzes: true });

  // 권역이 차례로 깨어나는 연출
  const order = ['geo', 'atmo', 'hydro', 'bio'];
  const badges = order.map((k) => document.getElementById(`badge-${k}`));
  badges.forEach((b) => {
    b.classList.remove('on');
    b.querySelector('.badge-state').textContent = 'X';
  });
  await delay(400);
  for (const b of badges) {
    b.classList.add('on', 'flash');
    b.querySelector('.badge-state').textContent = 'O';
    await delay(750);
    b.classList.remove('flash');
  }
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

// ── 에필로그 ──────────────────────────────────
async function epilogue() {
  await say(EARTH_ENDING.epilogue, { keepOpen: true });
  const root = showOverlay(`
    <div class="card" style="text-align:center">
      <span class="intro-step">RESTORATION COMPLETE</span>
      <h1>ARCHIVE 705</h1>
      <p class="body">모든 행성 기록이 복원되었습니다.</p>
      <div class="actions" style="justify-content:center">
        <button class="btn primary" id="btn-restart">처음부터 다시</button>
      </div>
    </div>
  `);
  await waitClick(root.querySelector('#btn-restart'));
  guardRefresh(false);
  location.reload();
}
