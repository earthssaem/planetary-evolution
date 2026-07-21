// node test/model.test.js — 시뮬레이션 모델 수치 검증
import { computeState } from '../js/model.js';

let failed = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ── 금성 (d=0.73, m=0.81) ─────────────────────────────
{
  const s = computeState(0.73, 0.81);
  console.log('\n[금성] d=0.73 m=0.81 →', `${s.tempC.toFixed(1)}℃, 기압 ${s.pressure.toFixed(1)}, 물=${s.water}`);
  check('폭주 온실', s.greenhouse === 'runaway', s.greenhouse);
  check('온도 ≈ 480℃', Math.abs(s.tempC - 480) < 10, s.tempC.toFixed(1));
  check('대기압 90 이상 (≈95)', s.pressure >= 90 && Math.abs(s.pressure - 95) < 3, s.pressure.toFixed(1));
  check('수권 없음', !s.spheres.hydro);
  check('기권 있음', s.spheres.atmo);
  check('생물권 없음', !s.spheres.bio);
  check('지질 활동 유지', s.geoActive);
  check('인과: d-runaway', s.chains.includes('d-runaway'));
  check('밤낮 편차 작음(두꺼운 대기)', s.dayNightSwing <= 15, String(s.dayNightSwing));
}

// ── 화성 (d=1.54, m=0.11) ─────────────────────────────
{
  const s = computeState(1.54, 0.11);
  console.log('\n[화성] d=1.54 m=0.11 →', `${s.tempC.toFixed(1)}℃, 기압 ${s.pressure.toFixed(2)}, 물=${s.water}`);
  check('온도 ≈ -63℃', Math.abs(s.tempC - -63) < 5, s.tempC.toFixed(1));
  check('대기압 ≈ 0.01', s.pressure <= 0.02, s.pressure.toFixed(3));
  check('자기장 없음', !s.magnetField);
  check('지질 활동 정지·암석권 두꺼움', !s.geoActive && s.thickLithosphere);
  check('물은 얼음', s.water === 'ice', s.water);
  check('기권 없음', !s.spheres.atmo);
  check('생물권 없음', !s.spheres.bio);
  check('인과: 태양풍 대기 박탈', s.chains.includes('m-low-cool'));
  check('인과: 암석권', s.chains.includes('m-low-lith'));
  check('밤낮 편차 큼(대기 없음)', s.dayNightSwing >= 90, String(s.dayNightSwing));
}

// ── 지구 (d=1, m=1) ───────────────────────────────────
{
  const s = computeState(1, 1);
  console.log('\n[지구] d=1 m=1 →', `${s.tempC.toFixed(1)}℃, 기압 ${s.pressure.toFixed(2)}, 물=${s.water}`);
  check('온도 ≈ 15℃', Math.abs(s.tempC - 15) < 3, s.tempC.toFixed(1));
  check('대기압 ≈ 1', Math.abs(s.pressure - 1) < 0.1, s.pressure.toFixed(2));
  check('액체 물', s.water === 'liquid', s.water);
  check('자기장 있음', s.magnetField);
  check('권역 4개 모두 형성', s.spheres.geo && s.spheres.atmo && s.spheres.hydro && s.spheres.bio);
  check('인과: bio', s.chains.includes('bio'));
  check('밤낮 편차 작음', s.dayNightSwing <= 15, String(s.dayNightSwing));
}

// ── 경계값 ────────────────────────────────────────────
{
  const far = computeState(2.0, 1); // 멀리 → 동결
  check('d=2.0: 얼음', far.water === 'ice', far.water);
  check('d=2.0: 수권 없음', !far.spheres.hydro);
  check('d=2.0: 인과 d-cold', far.chains.includes('d-cold'));

  const nearNoAtmo = computeState(0.7, 0.1); // 가깝지만 대기 없음 → 폭주 온실 아님
  check('d=0.7 m=0.1: 폭주 아님(대기 없음)', nearNoAtmo.greenhouse === 'none', nearNoAtmo.greenhouse);
  check('d=0.7 m=0.1: 물 유실', nearNoAtmo.water === 'lost' || nearNoAtmo.water === 'vapor', nearNoAtmo.water);

  const smallCold = computeState(1.0, 0.25); // m<0.3 → 자기장 소멸 → 대기 박탈
  check('m=0.25: A 박탈됨', smallCold.A < 0.05, smallCold.A.toFixed(3));
  check('m=0.25: 기권 없음', !smallCold.spheres.atmo);

  const border = computeState(1.0, 0.3); // m=0.3 경계: 내부 열 유지
  check('m=0.3: 자기장 유지', border.magnetField);

  const halfAtmo = computeState(1.0, 0.35); // 희박한 대기
  check('m=0.35: 0<A<1', halfAtmo.A > 0 && halfAtmo.A < 1, halfAtmo.A.toFixed(2));

  const runEdge = computeState(0.8, 1);
  check('d=0.8: 폭주 온실 시작', runEdge.greenhouse === 'runaway', runEdge.greenhouse);
  const okEdge = computeState(0.81, 1);
  check('d=0.81: 적당한 온실', okEdge.greenhouse === 'moderate', okEdge.greenhouse);
  check('d=0.81: 액체 물(뜨겁지만)', okEdge.water === 'liquid', `${okEdge.tempC.toFixed(1)}℃/${okEdge.water}`);
}

console.log(failed === 0 ? '\n모든 검증 통과' : `\n${failed}개 실패`);
process.exit(failed === 0 ? 0 : 1);
