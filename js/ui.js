// ARCHIVE 705 — 오버레이·퀴즈·다이어그램 공용 UI 헬퍼

import { INTERACTIONS } from './dialogue.js';

const overlay = () => document.getElementById('overlay');
const content = () => document.getElementById('overlay-content');

export function showOverlay(innerHTML) {
  content().innerHTML = innerHTML;
  overlay().hidden = false;
  overlay().scrollTop = 0;
  // 키보드 사용자를 위해 첫 버튼으로 포커스 이동
  content().querySelector('button')?.focus({ preventScroll: true });
  return content();
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function hideOverlay() {
  overlay().hidden = true;
  content().innerHTML = '';
}

export function escapeHTML(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// 버튼 하나를 기다리는 유틸
export function waitClick(el) {
  return new Promise((resolve) => el.addEventListener('click', resolve, { once: true }));
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 의뢰서(데이터 카드) 오버레이.
 * @returns Promise — 시작 버튼을 누르면 resolve
 */
export function showBrief(mission, { buttonLabel = '복원 시뮬레이션 시작' } = {}) {
  const rows = mission.brief.rows
    .map(([k, v]) => `<tr><td>${escapeHTML(k)}</td><td>${escapeHTML(v)}</td></tr>`)
    .join('');
  const root = showOverlay(`
    <div class="card brief-card">
      <div class="brief-noise" aria-hidden="true"></div>
      <span class="brief-tag">${escapeHTML(mission.codeName)}</span>
      <h2>${escapeHTML(mission.brief.title)}</h2>
      <table class="brief-table"><tbody>${rows}</tbody></table>
      <p class="dim corrupt">${escapeHTML(mission.brief.corrupt)}</p>
      <div class="actions"><button class="btn primary" id="brief-ok">${escapeHTML(buttonLabel)}</button></div>
    </div>
  `);
  return waitClick(root.querySelector('#brief-ok')).then(hideOverlay);
}

/**
 * 퀴즈 오버레이. 정답을 고를 때까지 유지.
 * - 선택지는 매번 무작위 순서로 제시 (답 위치 공유 방지)
 * - 오답 → 힌트 표시. 오답 2회마다 선택지를 다시 섞어 재출제 (소거법 방지)
 * @param quiz {title, question, options:[{text, correct}], hint}
 * @returns Promise — 정답 후 resolve
 */
export function runQuiz(quiz) {
  return new Promise((resolve) => {
    let wrongCount = 0;

    const render = (reshuffled) => {
      const options = shuffle(quiz.options);
      const optionsHTML = options
        .map((o, i) => `<button class="quiz-option" data-i="${i}">${escapeHTML(o.text)}</button>`)
        .join('');
      const hintHTML = wrongCount > 0
        ? `<div class="quiz-hint">${escapeHTML(quiz.hint)}${reshuffled ? '<br><small class="dim">선택지 순서를 다시 섞었습니다. 힌트를 참고해 골라 보세요.</small>' : ''}</div>`
        : '';
      const root = showOverlay(`
        <div class="card">
          <span class="intro-step">${escapeHTML(quiz.title)}</span>
          <h2>${escapeHTML(quiz.question)}</h2>
          <div class="quiz-options">${optionsHTML}</div>
          <div id="quiz-hint-slot">${hintHTML}</div>
          <div class="actions"><button class="btn primary" id="quiz-done" hidden>확인</button></div>
        </div>
      `);
      const buttons = [...root.querySelectorAll('.quiz-option')];
      const hintSlot = root.querySelector('#quiz-hint-slot');
      const doneBtn = root.querySelector('#quiz-done');

      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const opt = options[Number(btn.dataset.i)];
          if (opt.correct) {
            btn.classList.add('correct');
            buttons.forEach((b) => (b.disabled = true));
            hintSlot.innerHTML = '';
            doneBtn.hidden = false;
            doneBtn.classList.add('pulse');
            doneBtn.focus({ preventScroll: true });
            doneBtn.addEventListener('click', () => { hideOverlay(); resolve(); }, { once: true });
          } else {
            wrongCount++;
            btn.classList.add('wrong');
            btn.disabled = true;
            hintSlot.innerHTML = `<div class="quiz-hint">${escapeHTML(quiz.hint)}</div>`;
            if (wrongCount % 2 === 0) setTimeout(() => render(true), 900);
          }
        });
      });
    };

    render(false);
  });
}

// ── 권역 상호작용 다이어그램 (지구 엔딩) ──────────────────
const SPHERE_NODES = {
  atmo: { x: 230, y: 78, label: '기권', color: '#7cc4ff' },
  geo: { x: 84, y: 250, label: '지권', color: '#f0954d' },
  hydro: { x: 376, y: 250, label: '수권', color: '#4d8df0' },
  bio: { x: 230, y: 402, label: '생물권', color: '#62d67d' },
};
const NODE_R = 42;

function flowPath(from, to) {
  const a = SPHERE_NODES[from];
  const b = SPHERE_NODES[to];
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  // 노드 가장자리에서 시작·종료
  const pad = NODE_R + 8;
  const x1 = a.x + ux * pad, y1 = a.y + uy * pad;
  const x2 = b.x - ux * (pad + 6), y2 = b.y - uy * (pad + 6);
  // 진행 방향의 왼쪽으로 휘어 왕복 흐름·교차 경로가 겹치지 않게
  const bend = len > 250 ? 58 : 30;
  const cx = (x1 + x2) / 2 - uy * bend;
  const cy = (y1 + y2) / 2 + ux * bend;
  // 라벨은 긴 대각 경로(중앙 교차)에서는 시작점 쪽 30% 지점에 배치해 겹침 방지
  const t = len > 250 ? 0.3 : 0.5;
  const mx = (1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t ** 2 * x2;
  const my = (1 - t) ** 2 * y1 + 2 * t * (1 - t) * cy + t ** 2 * y2;
  return { d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`, mx, my };
}

export function buildInteractionSVG() {
  const markers = Object.entries(SPHERE_NODES)
    .map(([k, n]) => `
      <marker id="arr-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="${n.color}"/>
      </marker>`)
    .join('');

  const flows = INTERACTIONS.map((f, i) => {
    const c = SPHERE_NODES[f.from].color;
    const { d, mx, my } = flowPath(f.from, f.to);
    const delaySec = (0.5 + i * 0.4).toFixed(1);
    return `
      <path class="flow-path" d="${d}" stroke="${c}" marker-end="url(#arr-${f.from})" style="animation-delay: 0s, ${delaySec}s"/>
      <text class="flow-label" x="${mx}" y="${my - 6}" fill="${c}" text-anchor="middle" style="animation-delay: ${delaySec}s">${escapeHTML(f.label)}</text>`;
  }).join('');

  const nodes = Object.entries(SPHERE_NODES)
    .map(([k, n]) => `
      <g class="sphere-node">
        <circle cx="${n.x}" cy="${n.y}" r="${NODE_R}" fill="${n.color}22" stroke="${n.color}"/>
        <text x="${n.x}" y="${n.y + 5}">${n.label}</text>
      </g>`)
    .join('');

  return `<svg class="interact-svg" viewBox="0 0 460 480" role="img" aria-label="지권, 기권, 수권, 생물권 사이의 상호작용 다이어그램">
    <defs>${markers}</defs>${flows}${nodes}</svg>`;
}

export { delay };
