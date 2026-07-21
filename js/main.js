// ARCHIVE 705 — 부트스트랩: 시뮬레이터 컨트롤러 + UI 바인딩

import { computeState, formatTemp, formatPressure, waterLabel } from './model.js';
import { updatePlanetView } from './planet-view.js';
import { buildCausalPanel, updateCausalPanel } from './causal-chain.js';
import { initLumen } from './lumen.js';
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

// ── 시뮬레이터 컨트롤러 ────────────────────────
function createSim() {
  const sliderD = document.getElementById('slider-d');
  const sliderM = document.getElementById('slider-m');
  const outD = document.getElementById('value-d');
  const outM = document.getElementById('value-m');
  const rowD = document.getElementById('slider-row-d');
  const rowM = document.getElementById('slider-row-m');

  const listeners = new Set();
  let tracking = null; // { which: 'd'|'m', min, max }
  let state = null;

  function refresh() {
    const d = Number(sliderD.value);
    const m = Number(sliderM.value);
    outD.value = d.toFixed(2);
    outM.value = m.toFixed(2);
    state = computeState(d, m);
    updatePlanetView(state);
    updateCausalPanel(state);
    updateReadouts(state);
    updateBadges(state);
  }

  function onSliderInput() {
    refresh();
    if (tracking) {
      const v = tracking.which === 'd' ? state.d : state.m;
      tracking.min = Math.min(tracking.min, v);
      tracking.max = Math.max(tracking.max, v);
    }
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
    startTracking(which) {
      const v = which === 'd' ? state.d : state.m;
      tracking = { which, min: v, max: v };
    },
    stopTracking() { tracking = null; },
    getTracked: () => (tracking ? { min: tracking.min, max: tracking.max } : null),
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
