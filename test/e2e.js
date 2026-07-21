// ARCHIVE 705 전체 흐름 자동 주행 (인트로 → 3막 엔딩 → 자유 탐색 → 재시작)
// 사용법: npm install --no-save playwright && node test/e2e.js
//   - CHROMIUM_PATH 환경 변수로 시스템 크로뮴을 지정할 수 있다 (미지정 시 Playwright 기본)
//   - 정적 서버(python3 -m http.server)를 스스로 띄우고 내린다
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');

const PORT = 8123;
const URL = `http://localhost:${PORT}/`;
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS_DIR || path.join(os.tmpdir(), 'archive705-shots');
const SHOT = (n) => path.join(SHOTS, `${n}.png`);

const CORRECT = [
  '수증기 → 액체 → 얼음',
  '대기압이 낮아지고 암석권',
  '온도가 높아 물이 모두 증발',
  '온실 효과를 폭주시켰',
  '태양풍에 대기를 빼앗겼',
  '내부 열을 빨리 잃고',
];

const TARGETS = {
  'VNS-02': { d: 0.73, m: 0.81 },
  'MRS-04': { d: 1.54, m: 0.11 },
  'TRR-03': { d: 1.0, m: 1.0 },
};

function waitForServer(retries = 40) {
  return new Promise((resolve, reject) => {
    const tryOnce = (left) => {
      http.get(URL, (res) => { res.resume(); resolve(); })
        .on('error', () => (left > 0 ? setTimeout(() => tryOnce(left - 1), 250) : reject(new Error('server not up'))));
    };
    tryOnce(retries);
  });
}

async function setSlider(page, id, value) {
  await page.evaluate(([id, value]) => {
    const el = document.getElementById(id);
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, [id, value]);
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
  await waitForServer();

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    // 폰트 등 리소스 로딩 실패는 앱 오류로 치지 않음 (프록시/오프라인 환경 한정 문제)
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(`console: ${m.text()}`);
  });

  await page.goto(URL);
  await page.waitForTimeout(600);
  await page.screenshot({ path: SHOT('01-intro') });

  let triedWrongQuiz = false;
  let triedWrongRestore = false;
  let triedFreeMode = false;
  const shotsTaken = new Set();
  const shotOnce = async (name) => {
    if (!shotsTaken.has(name)) { shotsTaken.add(name); await page.screenshot({ path: SHOT(name) }); }
  };
  const log = (...a) => console.log('  [drive]', ...a);

  const deadline = Date.now() + 240000;
  let done = false;

  while (!done && Date.now() < deadline) {
    await page.waitForTimeout(160);

    // 1) 오버레이 처리
    const overlayVisible = await page.evaluate(() => !document.getElementById('overlay').hidden);
    if (overlayVisible) {
      const introNext = page.locator('#intro-next');
      if (await introNext.count()) { log('intro next'); await introNext.click(); continue; }

      const briefOk = page.locator('#brief-ok');
      if (await briefOk.count()) {
        const tag = await page.locator('.brief-tag').innerText();
        await shotOnce(`brief-${tag.replace(/[^A-Z0-9-]/g, '')}`);
        log('brief ok', tag);
        await briefOk.click();
        continue;
      }

      const options = page.locator('.quiz-option:enabled');
      if (await options.count()) {
        const doneBtn = page.locator('#quiz-done:visible');
        if (await doneBtn.count()) { await doneBtn.click(); continue; }
        const texts = await options.allInnerTexts();
        // 금성 Q1에서 오답 1회 → 힌트 확인
        if (!triedWrongQuiz && texts.some((t) => t.includes('온도가 높아 물이 모두 증발'))) {
          triedWrongQuiz = true;
          const wrong = texts.findIndex((t) => !CORRECT.some((c) => t.includes(c)));
          log('quiz: intentionally wrong');
          await options.nth(wrong).click();
          await page.waitForTimeout(400);
          if (!(await page.locator('.quiz-hint').count())) errors.push('오답 힌트가 표시되지 않음');
          await shotOnce('quiz-hint');
          continue;
        }
        const right = texts.findIndex((t) => CORRECT.some((c) => t.includes(c)));
        if (right < 0) { errors.push('정답 선택지를 찾지 못함: ' + texts.join(' | ')); break; }
        log('quiz: correct answer');
        await options.nth(right).click();
        continue;
      }
      const doneBtn2 = page.locator('#quiz-done:visible');
      if (await doneBtn2.count()) { await doneBtn2.click(); continue; }

      // 엔딩 카드: 자유 탐색 1회 검증 후 재시작 버튼 확인
      const restartBtn = page.locator('#btn-restart');
      if (await restartBtn.count()) {
        await shotOnce('epilogue');
        if (!triedFreeMode) {
          triedFreeMode = true;
          log('ending: enter free explore');
          await page.click('#btn-free');
          await page.waitForTimeout(600);
          const free = await page.evaluate(() => ({
            dEnabled: !document.getElementById('slider-d').disabled,
            mEnabled: !document.getElementById('slider-m').disabled,
            tag: document.getElementById('mission-tag').textContent,
          }));
          if (!free.dEnabled || !free.mEnabled) errors.push('자유 탐색에서 슬라이더가 잠겨 있음');
          if (!free.tag.includes('자유 탐색')) errors.push('자유 탐색 태그 없음: ' + free.tag);
          await setSlider(page, 'slider-d', 0.6);
          await shotOnce('free-explore');
          await page.click('#btn-proceed'); // 엔딩 화면으로 복귀
          continue;
        }
        log('ending reached');
        done = true;
        break;
      }

      for (const [sel, name] of [['#to-summary', 'earth-interactions'], ['#to-epilogue', 'earth-summary']]) {
        const b = page.locator(sel);
        if (await b.count()) {
          await page.waitForTimeout(sel === '#to-summary' ? 2500 : 600);
          await shotOnce(name);
          log('overlay button', sel);
          await b.click();
          break;
        }
      }
      continue;
    }

    // 2) 복원 실행 버튼 (미션)
    const restoreVisible = await page.evaluate(() => {
      const b = document.getElementById('btn-restore');
      return b && !b.hidden;
    });
    if (restoreVisible) {
      const tag = await page.locator('#mission-tag').innerText();
      const code = Object.keys(TARGETS).find((k) => tag.includes(k));
      if (code) {
        if (code === 'VNS-02') await shotOnce('venus-corrupted');
        if (!triedWrongRestore && code === 'VNS-02') {
          triedWrongRestore = true;
          log('restore: intentionally wrong values');
          await setSlider(page, 'slider-d', 1.2);
          await setSlider(page, 'slider-m', 0.81);
          await page.click('#btn-restore');
          await page.waitForTimeout(500);
          const bubbleText = await page.locator('#lumen-text').innerText();
          if (!bubbleText.includes('일치하지 않습니다')) errors.push('복원 실패 안내가 표시되지 않음: ' + bubbleText);
          continue;
        }
        log('restore:', code);
        await setSlider(page, 'slider-d', TARGETS[code].d);
        await setSlider(page, 'slider-m', TARGETS[code].m);
        await page.click('#btn-restore');
        await page.waitForTimeout(2800);
        await shotOnce(`restored-${code}`);
        continue;
      }
    }

    // 3) 진행 버튼 (관찰 완료 / 복원 의뢰 확인)
    const proceed = await page.evaluate(() => {
      const b = document.getElementById('btn-proceed');
      if (!b || b.hidden) return null;
      return { disabled: b.disabled, text: b.textContent };
    });
    if (proceed) {
      if (!proceed.disabled) {
        log('proceed:', proceed.text);
        if (proceed.text.includes('복원 의뢰')) await shotOnce('act1-free');
        await page.click('#btn-proceed');
        continue;
      }
      // 관찰 과제: 잠긴 쪽을 제외한 슬라이더를 각 상태에 머무르며 이동 (dwell 판정)
      const which = await page.evaluate(() => (document.getElementById('slider-d').disabled ? 'm' : 'd'));
      log('explore slider', which);
      if (which === 'd') {
        for (const [v, name] of [[0.5, 'act1-hot'], [1.0, null], [1.6, 'act1-cold']]) {
          await setSlider(page, 'slider-d', v);
          await page.waitForTimeout(850);
          if (name) await shotOnce(name);
        }
        await setSlider(page, 'slider-d', 1.0);
      } else {
        for (const [v, name] of [[0.05, 'act1-lowmass'], [0.4, null], [1.0, null]]) {
          await setSlider(page, 'slider-m', v);
          await page.waitForTimeout(850);
          if (name) await shotOnce(name);
        }
      }
      continue;
    }

    // 4) 루멘 말풍선 진행
    const bubbleOpen = await page.evaluate(() => {
      const b = document.getElementById('lumen-bubble');
      return b && !b.classList.contains('hidden') && !b.classList.contains('collapsed')
        && !document.getElementById('lumen').hidden;
    });
    if (bubbleOpen) {
      await page.click('#lumen-bubble');
      continue;
    }
  }

  if (!done) errors.push('시간 내에 엔딩에 도달하지 못함');
  else console.log('\n엔딩 도달: 자유 탐색 왕복 + "처음부터 다시" 버튼 확인');

  // ── 체크포인트 URL 점프 스모크 테스트 ─────────────
  for (const [param, expect] of [['mars', 'MRS-04'], ['free', '자유 탐색']]) {
    const p2 = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    await p2.goto(`${URL}?act=${param}`);
    await p2.waitForTimeout(1500);
    const tag = await p2.locator('#mission-tag').innerText().catch(() => '');
    if (!tag.includes(expect)) errors.push(`?act=${param} 점프 실패: 태그="${tag}"`);
    else console.log(`?act=${param} 점프 확인 (${tag})`);
    await p2.close();
  }

  if (errors.length) {
    console.error('\n오류:');
    errors.forEach((e) => console.error(' -', e));
    process.exitCode = 1;
  } else {
    console.log(`콘솔 에러 0, 전 구간 통과 (스크린샷: ${SHOTS})`);
  }
  await browser.close();
  server.kill();
})();
