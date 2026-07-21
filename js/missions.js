// ARCHIVE 705 — 복원 미션 진행 (의뢰서 → 슬라이더 재현 → 판정 → 복원 연출 → 보고서)

import { say, sayPassive } from './lumen.js';
import { setCorrupted } from './planet-view.js';
import { showBrief, runQuiz, waitClick, delay } from './ui.js';

const btnRestore = () => document.getElementById('btn-restore');
const btnBrief = () => document.getElementById('btn-brief');
const missionTag = () => document.getElementById('mission-tag');
const caption = () => document.getElementById('planet-caption');

export function matchesTarget(sim, mission) {
  const { d, m } = sim.getValues();
  const t = mission.target;
  return {
    dOk: Math.abs(d - t.d) <= t.tolD,
    mOk: Math.abs(m - t.m) <= t.tolM,
  };
}

/**
 * 미션 하나를 처음부터 끝까지 진행한다.
 * @param sim main.js의 시뮬레이터 컨트롤러
 * @param mission dialogue.MISSIONS 항목
 * @param opts.skipQuizzes 지구(3막)처럼 보고서 대신 별도 연출로 이어질 때
 * @param opts.onBeforeReveal 노이즈가 걷히기 직전 호출 (지구 단계 연출 준비용)
 */
export async function runMission(sim, mission, { skipQuizzes = false, onBeforeReveal = null } = {}) {
  missionTag().hidden = false;
  missionTag().textContent = mission.codeName;
  caption().textContent = `${mission.id} — 데이터 파손 상태`;

  // 복원 전: 저채도·노이즈 상태
  setCorrupted(true);
  sim.unlockAll();

  await showBrief(mission);
  await say(mission.enterSay);

  btnBrief().hidden = false;
  btnRestore().hidden = false;
  btnRestore().classList.add('pulse');
  const reopenBrief = () => showBrief(mission, { buttonLabel: '닫기' });
  btnBrief().addEventListener('click', reopenBrief);

  // 판정 루프: 맞을 때까지 재시도
  for (;;) {
    await waitClick(btnRestore());
    const { dOk, mOk } = matchesTarget(sim, mission);
    if (dOk && mOk) break;
    const key = !dOk && !mOk ? 'both' : !dOk ? 'd' : 'm';
    sayPassive(mission.failSay[key]);
  }

  btnRestore().hidden = true;
  btnRestore().classList.remove('pulse');
  btnBrief().hidden = true;
  btnBrief().removeEventListener('click', reopenBrief);
  sim.lockAll(); // 연출 중 조작 방지

  // 복원 연출: 노이즈가 걷히고 채도가 살아난다
  sayPassive(mission.successSay);
  await delay(700);
  if (onBeforeReveal) onBeforeReveal();
  setCorrupted(false);
  await delay(1700);
  caption().textContent = mission.resultName;

  if (!skipQuizzes) {
    await say(mission.afterRestoreSay);
    for (const quiz of mission.quizzes) {
      await runQuiz(quiz);
      await say(quiz.correctSay);
    }
    sim.unlockAll();
  }
}
