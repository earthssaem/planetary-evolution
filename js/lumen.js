// ARCHIVE 705 — 복원 보조 유닛 루멘
// say(): 대사 배열을 타이핑 연출로 순서대로 출력. 탭하면 타이핑 완료 → 다음 대사.
// 반환 Promise는 마지막 대사까지 읽었을 때 resolve된다.
// 부가 기능: 지나간 대사 로그(구체 탭), 말풍선 접기(─ 버튼), 키보드 조작.

const el = {
  root: null, bubble: null, text: null, next: null,
  orb: null, log: null, logList: null,
};

let typing = null;   // 진행 중 타이핑 { timer, full, resolve }
let advance = null;  // 현재 탭 대기 resolver
const TYPE_MS = 18;
const history = []; // 표시된 모든 대사

export function initLumen() {
  el.root = document.getElementById('lumen');
  el.bubble = document.getElementById('lumen-bubble');
  el.text = document.getElementById('lumen-text');
  el.next = document.getElementById('lumen-next');
  el.orb = document.getElementById('lumen-orb');
  el.log = document.getElementById('lumen-log');
  el.logList = document.getElementById('lumen-log-list');

  el.bubble.addEventListener('click', onTap);
  el.bubble.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); }
  });

  document.getElementById('lumen-min').addEventListener('click', (e) => {
    e.stopPropagation();
    collapse(true);
  });

  el.orb.addEventListener('click', onOrbTap);
  el.orb.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOrbTap(); }
  });
  document.getElementById('lumen-log-close').addEventListener('click', () => { el.log.hidden = true; });
}

export function showLumen() {
  el.root.hidden = false;
}

// 대사 출력 중(타이핑 또는 탭 대기)인지 — 안내를 덮어써도 되는지 판단용
export function isBusy() {
  return typing !== null || advance !== null;
}

function collapse(on) {
  el.bubble.classList.toggle('collapsed', on);
  el.orb.classList.toggle('pending', on && !el.bubble.classList.contains('hidden'));
}

function onOrbTap() {
  if (el.bubble.classList.contains('collapsed') && !el.bubble.classList.contains('hidden')) {
    collapse(false); // 접힌 말풍선 다시 펴기
  } else {
    toggleLog();
  }
}

function toggleLog() {
  if (el.log.hidden) {
    el.logList.innerHTML = '';
    for (const line of history.slice(-40)) {
      const li = document.createElement('li');
      li.textContent = line;
      el.logList.appendChild(li);
    }
    el.log.hidden = false;
    el.logList.scrollTop = el.logList.scrollHeight;
  } else {
    el.log.hidden = true;
  }
}

function onTap() {
  if (typing) {
    // 타이핑 중 탭 → 즉시 전체 출력, 다음 탭에서 진행
    clearInterval(typing.timer);
    el.text.textContent = typing.full;
    advance = typing.resolve;
    typing = null;
    el.next.hidden = false;
  } else if (advance) {
    const fn = advance;
    advance = null;
    fn();
  }
}

function openBubble() {
  el.bubble.classList.remove('hidden');
  collapse(false); // 새 대사가 오면 접힘 해제
}

function typeLine(line) {
  history.push(line);
  return new Promise((resolve) => {
    openBubble();
    el.next.hidden = true;
    el.text.textContent = '';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      el.text.textContent = line;
      el.next.hidden = false;
      advance = resolve;
      return;
    }
    let i = 0;
    const timer = setInterval(() => {
      i++;
      el.text.textContent = line.slice(0, i);
      if (i >= line.length) {
        clearInterval(timer);
        typing = null;
        el.next.hidden = false;
        advance = resolve;
      }
    }, TYPE_MS);
    typing = { timer, full: line, resolve };
  });
}

/**
 * 대사 출력. lines: string | string[]
 * keepOpen: 마지막 대사 후에도 말풍선 유지 (기본: 닫음)
 */
export async function say(lines, { keepOpen = false } = {}) {
  const arr = Array.isArray(lines) ? lines : [lines];
  for (const line of arr) {
    await typeLine(line);
  }
  if (!keepOpen) hideBubble();
}

// 탭 대기 없이 띄워 두기만 하는 짧은 안내 (진행을 막지 않음)
export function sayPassive(line) {
  history.push(line);
  openBubble();
  el.next.hidden = true;
  el.text.textContent = line;
  advance = null;
  if (typing) { clearInterval(typing.timer); typing = null; }
}

export function hideBubble() {
  el.bubble.classList.add('hidden');
  el.orb.classList.remove('pending');
}
