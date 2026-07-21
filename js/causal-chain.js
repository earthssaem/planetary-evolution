// ARCHIVE 705 — 인과 사슬 패널
// CAUSAL_GROUPS 정의로 DOM을 만들고, model이 준 활성 경로 ID만 점등한다.

import { CAUSAL_GROUPS } from './dialogue.js';

const chainEls = new Map();

export function buildCausalPanel() {
  const root = document.getElementById('causal-groups');
  for (const group of CAUSAL_GROUPS) {
    const g = document.createElement('div');
    g.className = 'causal-group';
    const title = document.createElement('div');
    title.className = 'causal-group-title';
    title.textContent = group.title;
    g.appendChild(title);

    for (const chain of group.chains) {
      const row = document.createElement('div');
      row.className = 'chain';
      row.style.setProperty('--chain-c', chain.color);
      chain.nodes.forEach((label, i) => {
        if (i > 0) {
          const arrow = document.createElement('span');
          arrow.className = 'arrow';
          arrow.textContent = '→';
          arrow.setAttribute('aria-hidden', 'true');
          row.appendChild(arrow);
        }
        const node = document.createElement('span');
        node.className = 'node';
        node.textContent = label;
        row.appendChild(node);
      });
      g.appendChild(row);
      chainEls.set(chain.id, row);
    }
    root.appendChild(g);
  }
}

export function updateCausalPanel(state) {
  for (const [id, el] of chainEls) {
    el.classList.toggle('active', state.chains.includes(id));
  }
}
