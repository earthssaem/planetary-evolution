// ARCHIVE 705 — 복원 보조 유닛 루멘
// say(): 대사 배열을 타이핑 연출로 순서대로 출력. 탭하면 타이핑 완료 → 다음 대사.
// 반환 Promise는 마지막 대사까지 읽었을 때 resolve된다.

const el = {
  root: null, bubble: null, text: null, next: null,
};

let typing = null;   // 진행 중 타이핑 인터벌
let advance = null;  // 현재 탭 대기 resolver
const TYPE_MS = 18;

export function initLumen() {
  el.root = document.getElementById('lumen');
  el.bubble = document.getElementById('lumen-bubble');
  el.text = document.getElementById('lumen-text');
  el.next = document.getElementById('lumen-next');
  el.bubble.addEventListener('click', onTap);
}

export function showLumen() {
  el.root.hidden = false;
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

function typeLine(line) {
  return new Promise((resolve) => {
    el.bubble.classList.remove('hidden');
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
  el.bubble.classList.remove('hidden');
  el.next.hidden = true;
  el.text.textContent = line;
  advance = null;
  if (typing) { clearInterval(typing.timer); typing = null; }
}

export function hideBubble() {
  el.bubble.classList.add('hidden');
}
