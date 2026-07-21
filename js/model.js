// ARCHIVE 705 — 행성 시뮬레이션 계산 모듈
// (d, m) 두 변인만으로 행성 상태를 결정하는 단순화 교육 모델.
// DOM에 의존하지 않는 순수 함수로, Node에서 단위 검증이 가능하다.

// 교육 모델 상수 — 금성(0.73, 0.81)≈480℃/95기압, 화성(1.54, 0.11)≈-63℃/0.01기압,
// 지구(1, 1)≈15℃/1기압이 나오도록 맞춘 계수.
export const CONST = {
  T0_COEF: 278,            // T₀ = 278 / √d (K) — 대기 없는 흑체 근사
  NO_ATMO_COOL: 0.94,      // 대기가 없으면 열을 붙잡지 못해 평균 온도가 낮아지는 보정
  RUNAWAY_BASE: 400,       // 폭주 온실 최저 온도 (℃)
  RUNAWAY_SLOPE: 1150,     // 폭주 온실에서 d가 가까울수록 오르는 기울기 (℃/AU)
  RUNAWAY_CAP: 950,        // 표시 상한
  GREENHOUSE_MODERATE: 10, // 0.8 < d < 1.3 구간의 적당한 온실 효과 (℃) → 지구 15℃
  GREENHOUSE_WEAK: 5,      // d ≥ 1.3 구간의 미약한 온실 효과 (℃)
  STRIP_FACTOR: 0.1,       // 자기장 소멸 시 태양풍이 대기를 벗겨내는 잔존 비율
  ATMO_MIN: 0.15,          // 이 미만이면 "대기 거의 없음"으로 취급
  ATMO_SPHERE: 0.5,        // 기권 배지 점등 기준
};

/**
 * 시뮬레이션 상태 계산.
 * @param {number} d 태양과의 거리 (지구=1, 0.5~2.0)
 * @param {number} m 행성 질량 (지구=1, 0.05~1.5)
 */
export function computeState(d, m) {
  // 1. 내부 열: 질량이 작으면 빨리 식는다 → 지질 활동 정지, 자기장 소멸, 암석권 두꺼움
  const interiorHot = m >= 0.3;
  const magnetField = interiorHot;
  const geoActive = interiorHot;
  const thickLithosphere = !interiorHot;

  // 2. 대기 보유량 A: 중력(질량)이 대기를 붙잡는다
  let A;
  if (m < 0.2) A = 0;
  else if (m < 0.5) A = (m - 0.2) / 0.3;
  else A = 1;
  // 자기장이 없으면 태양풍이 대기를 벗겨낸다 (화성의 핵심 원리)
  if (!magnetField) A *= CONST.STRIP_FACTOR;

  const hasAtmo = A >= CONST.ATMO_MIN;

  // 3. 기본 온도 (K) — 거리로만 결정
  const T0K = CONST.T0_COEF / Math.sqrt(d);
  const T0C = T0K - 273.15;

  // 4. 온실 효과 보정
  let tempC;
  let greenhouse; // 'none' | 'runaway' | 'moderate' | 'weak'
  if (!hasAtmo) {
    greenhouse = 'none';
    tempC = T0K * CONST.NO_ATMO_COOL - 273.15;
  } else if (d <= 0.8 && A >= CONST.ATMO_SPHERE) {
    // 물이 모두 증발 → 수증기·CO₂ 축적 → 폭주 온실
    greenhouse = 'runaway';
    tempC = Math.min(
      CONST.RUNAWAY_CAP,
      CONST.RUNAWAY_BASE + (0.8 - d) * CONST.RUNAWAY_SLOPE
    );
  } else if (d < 1.3) {
    greenhouse = 'moderate';
    tempC = T0C + CONST.GREENHOUSE_MODERATE * A;
  } else {
    greenhouse = 'weak';
    tempC = T0C + CONST.GREENHOUSE_WEAK * A;
  }

  // 5. 대기압 표시 (지구=1) — 폭주 온실에서도 대기 보유량에 비례
  let pressure;
  if (greenhouse === 'runaway') {
    pressure = (90 + (0.8 - d) * 70) * A; // d=0.73, A=1 → 약 95
  } else {
    pressure = Math.max(0.01, A);
  }

  // 5-1. 밤낮 온도 차: 대기가 없으면 열을 붙잡지 못해 편차가 크다
  const dayNightSwing = Math.round(10 + (1 - A) * 90);

  // 6. 물의 상태
  // 대기가 거의 없으면 액체 물이 표면에 머물 수 없다 (승화·우주로 유실)
  let water; // 'liquid' | 'ice' | 'vapor' | 'lost'
  if (greenhouse === 'runaway') water = 'vapor';
  else if (tempC < 0) water = 'ice';
  else if (tempC <= 100 && hasAtmo) water = 'liquid';
  else if (tempC <= 100) water = 'lost';
  else water = 'vapor';

  // 7. 권역 판정
  const spheres = {
    geo: true, // 암석 행성이므로 지권은 항상 존재
    atmo: A >= CONST.ATMO_SPHERE,
    hydro: water === 'liquid',
    bio: false,
  };
  spheres.bio = spheres.hydro && spheres.atmo && geoActive;

  // 8. 인과 사슬 활성 경로 (UI는 이 목록만 보고 하이라이트한다)
  const chains = [];
  if (greenhouse === 'runaway') chains.push('d-runaway');
  if (water === 'ice' && d >= 1.15) chains.push('d-cold');
  if (spheres.hydro) chains.push('d-good');
  if (m < 0.5) chains.push('m-low-grav');
  if (!magnetField) chains.push('m-low-cool', 'm-low-lith');
  if (m >= 0.5) chains.push('m-good');
  if (spheres.bio) chains.push('bio');

  return {
    d, m,
    A, hasAtmo,
    tempC, T0C, greenhouse,
    pressure, dayNightSwing,
    water,
    magnetField, geoActive, thickLithosphere,
    spheres,
    chains,
  };
}

// 화면 표시용 포맷터
export function formatTemp(state) {
  return `${Math.round(state.tempC)}℃`;
}

export function formatPressure(state) {
  const p = state.pressure;
  if (p >= 10) return `${Math.round(p)}`;
  if (p >= 0.1) return p.toFixed(1);
  return p.toFixed(2);
}

export function waterLabel(state) {
  switch (state.water) {
    case 'liquid': return '액체 (바다 형성)';
    case 'ice': return '얼음';
    case 'vapor': return state.greenhouse === 'runaway' ? '수증기 (증발·소실)' : '수증기';
    case 'lost': return '없음 (우주로 유실)';
    default: return '-';
  }
}
