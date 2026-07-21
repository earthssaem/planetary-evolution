// ARCHIVE 705 — 부트스트랩: 시뮬레이터 컨트롤러 + UI 바인딩

import { computeState, formatTemp, formatPressure, waterLabel } from './model.js';
import { updatePlanetView } from './planet-view.js';
import { buildCausalPanel, updateCausalPanel } from './causal-chain.js';
import { initLumen, sayPassive, isBusy } from './lumen.js';
import { ACT1 } from './dialogue.js';
import { runGame } from './game-flow.js';

// ── 별 파티클 배경 ─────────────────────────────
function buildStars() {
  const root = document.getElementById('stars');
  const n = 70;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = 'star';
    const size = Math.random() < 0.85 ? 1.5 : 2.5;
    s.style.cssText = `left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 100).toFixed(2)}%;` +
      `width:${size}px;height:${size}px;animation-delay:${(Math.random() * 4).toFixed(2)}s;` +
      `animation-duration:${(3 + Math.random() * 4).toFixed(2)}s;`;
    root.appendChild(s);
  }
}

// ── 수치 패널·배지 갱신 ────────────────────────
function updateReadouts(state) {
  const temp = document.getElementById('read-temp');
  temp.textContent = formatTemp(state);
  temp.className = state.tempC >= 100 ? 'hot' : state.tempC < -20 ? 'cold' : state.spheres.hydro ? 'good' : '';

  document.getElementById('read-pressure').textContent = formatPressure(state);
  document.getElementById('read-water').textContent = waterLabel(state);

  const mag = document.getElementById('read-magnet');
  mag.textContent = state.magnetField ? '있음' : '없음';
  mag.className = state.magnetField ? 'good' : '';

  const swing = document.getElementById('read-swing');
  swing.textContent = `약 ±${state.dayNightSwing}℃${state.hasAtmo ? '' : ' (대기 없음)'}`;
  swing.className = state.dayNightSwing >= 60 ? 'hot' : 'good';
}

function updateBadges(state) {
  const map = { geo: state.spheres.geo, atmo: state.spheres.atmo, hydro: state.spheres.hydro, bio: state.spheres.bio };
  for (const [key, on] of Object.entries(map)) {
    const badge = document.getElementById(`badge-${key}`);
    badge.classList.toggle('on', on);
    badge.querySelector('.badge-state').textContent = on ? 'O' : 'X';
  }
  const geoName = document.querySelector('#badge-geo .badge-name');
  geoName.innerHTML = state.thickLithosphere ? '지권<small class="badge-sub"> · 두꺼운 암석권</small>' : '지권';
}

// 스크린리더용 상태 요약 (조작이 멈춘 뒤 한 번만 알림)
let srTimer = null;
function updateSrStatus(state) {
  clearTimeout(srTimer);
  srTimer = setTimeout(() => {
    const formed = Object.entries({ 지권: state.spheres.geo, 기권: state.spheres.atmo, 수권: state.spheres.hydro, 생물권: state.spheres.bio })
      .filter(([, on]) => on).map(([k]) => k).join(', ') || '없음';
    document.getElementById('sr-status').textContent =
      `표면 온도 ${formatTemp(state)}, 대기압 ${formatPressure(state)}, 물의 상태 ${waterLabel(state)}, 형성된 권역: ${formed}`;
  }, 800);
}

// 폭주 온실 임계점을 처음 넘을 때 한 번 짚어 준다
let runawayNoticed = false;
function maybeNoticeRunaway(prev, state) {
  if (runawayNoticed || !prev) return;
  if (prev.greenhouse !== 'runaway' && state.greenhouse === 'runaway' && !isBusy()) {
    runawayNoticed = true;
    sayPassive(ACT1.runawayNotice);
  }
}

// ── 시뮬레이터 컨트롤러 ────────────────────────
function createSim() {
  const sliderD = document.getElementById('slider-d');
  const sliderM = document.getElementById('slider-m');
  const outD = document.getElementById('value-d');
  const outM = document.getElementById('value-m');
  const rowD = document.getElementById('slider-row-d');
  const rowM = document.getElementById('slider-row-m');

  const listeners = new Set();
  let state = null;

  // 관찰 과제용 머무름(dwell) 추적: classify(state)가 준 라벨별 체류 시간(ms)
  let classify = null;
  let dwell = null;
  let lastLabel = null;
  let lastT = 0;

  function refresh() {
    const d = Number(sliderD.value);
    const m = Number(sliderM.value);
    outD.value = d.toFixed(2);
    outM.value = m.toFixed(2);
    const prev = state;
    state = computeState(d, m);
    updatePlanetView(state);
    updateCausalPanel(state);
    updateReadouts(state);
    updateBadges(state);
    updateSrStatus(state);
    maybeNoticeRunaway(prev, state);
  }

  function accountDwell() {
    if (!classify) return;
    const now = performance.now();
    dwell[lastLabel] = (dwell[lastLabel] || 0) + (now - lastT);
    lastT = now;
    lastLabel = classify(state);
  }

  function onSliderInput() {
    refresh();
    accountDwell();
    listeners.forEach((cb) => cb(state));
  }

  sliderD.addEventListener('input', onSliderInput);
  sliderM.addEventListener('input', onSliderInput);

  const sim = {
    getValues: () => ({ d: state.d, m: state.m }),
    getState: () => state,
    setValues(d, m) {
      sliderD.value = String(d);
      sliderM.value = String(m);
      refresh();
    },
    setLocked({ d, m }) {
      sliderD.disabled = d;
      sliderM.disabled = m;
      rowD.classList.toggle('locked', d);
      rowM.classList.toggle('locked', m);
    },
    lockAll() { sim.setLocked({ d: true, m: true }); },
    unlockAll() { sim.setLocked({ d: false, m: false }); },
    // 관찰 과제 시작: classifyFn(state) → 상태 라벨
    startTracking(classifyFn) {
      classify = classifyFn;
      dwell = {};
      lastLabel = classify(state);
      lastT = performance.now();
    },
    stopTracking() { classify = null; dwell = null; },
    // 라벨별 체류 시간 스냅숏 (현재 상태의 진행 중 체류분 포함)
    getTracked() {
      if (!classify) return null;
      const snap = { ...dwell };
      snap[lastLabel] = (snap[lastLabel] || 0) + (performance.now() - lastT);
      return snap;
    },
    onInput: (cb) => listeners.add(cb),
    offInput: (cb) => listeners.delete(cb),
    refresh,
  };

  refresh();
  return sim;
}

// ── 시작 ──────────────────────────────────────
buildStars();
initLumen();
buildCausalPanel();
const sim = createSim();
runGame(sim);
