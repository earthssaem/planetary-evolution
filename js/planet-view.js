// ARCHIVE 705 — 행성 단면 SVG 렌더러
// computeState() 결과를 받아 SVG 요소의 색·두께·표시 여부만 갱신한다.

const $ = (id) => document.getElementById(id);

const R = 150; // 행성 반지름 (SVG 좌표)

function surfaceColor(state) {
  if (state.greenhouse === 'runaway') return '#33130d'; // 잿빛 용암 지각
  if (state.water === 'liquid') return '#1b5fae';       // 바다
  if (state.water === 'ice') {
    return state.hasAtmo ? '#c7dff0' : '#b65c38';       // 얼음 세계 / 붉은 냉동 사막(화성형)
  }
  // 뜨겁고 물이 없는 맨 암석
  return state.tempC > 200 ? '#6e4a33' : '#9c7a52';
}

function atmoColor(state) {
  if (state.greenhouse === 'runaway') return '#e8b45a'; // 짙은 황산 구름빛
  if (state.water === 'ice') return '#b8d9f2';
  return '#7cc4ff';
}

export function updatePlanetView(state) {
  const svg = $('planet-svg');

  // 표면
  $('surface-base').setAttribute('fill', surfaceColor(state));

  // 대륙: 액체 물이 있을 때만 (생물권이면 초록, 아니면 갈색)
  const land = $('land');
  land.classList.toggle('on', state.water === 'liquid');
  const landColor = state.spheres.bio ? '#3f8f52' : '#8a6b45';
  land.querySelectorAll('path').forEach((p) => p.setAttribute('fill', landColor));

  // 극관/얼음: 얼었을 때
  $('ice-caps').classList.toggle('on', state.water === 'ice');

  // 용암 균열: 폭주 온실
  $('lava-cracks').classList.toggle('on', state.greenhouse === 'runaway');

  // 구름: 대기 보유량에 비례, 폭주 시 짙은 황색 구름
  const clouds = $('clouds');
  const cloudOn = state.A >= 0.15;
  clouds.classList.toggle('on', cloudOn);
  clouds.style.setProperty('--cloud-opacity', String(Math.min(0.9, state.A * 0.9)));
  const cloudColor = state.greenhouse === 'runaway' ? '#e5c078' : '#ffffff';
  clouds.querySelectorAll('ellipse').forEach((e) => e.setAttribute('fill', cloudColor));

  // 대기층 발광
  const halo = $('atmo-halo');
  const haloR = R + 6 + state.A * 16 + (state.greenhouse === 'runaway' ? 8 : 0);
  halo.setAttribute('r', String(haloR));
  halo.style.opacity = String(Math.min(1, state.A * 1.2));
  svg.style.setProperty('--atmo-color', atmoColor(state));

  // 자기장
  $('magfield').classList.toggle('on', state.magnetField);

  // 내부 단면: 핵·맨틀은 내부 열 보유 여부에 따라 밝기 변화
  $('core').setAttribute('fill', state.geoActive ? 'url(#core-grad)' : 'url(#core-grad-cold)');
  $('mantle').setAttribute('fill', state.geoActive ? 'url(#mantle-grad)' : 'url(#mantle-grad-cold)');

  // 암석권 두께: 질량이 작을수록 두껍다 (m=1.5 → 8, m=0.05 → 44)
  const t = 8 + Math.max(0, (1.5 - state.m)) / 1.45 * 36;
  $('lithosphere').setAttribute('r', String(R - t / 2));
  $('lithosphere').setAttribute('stroke-width', String(t));
  $('lithosphere').setAttribute('stroke', state.thickLithosphere ? '#8d867e' : '#7a5b3f');
  $('litho-label').textContent = state.thickLithosphere ? '암석권 (두꺼움)' : '암석권';
}

// 복원 전 "노이즈·저채도" 상태 전환
export function setCorrupted(on) {
  $('planet-svg').classList.toggle('corrupted', on);
}

// 엔딩: 구름이 흐르는 "살아 움직이는" 상태
export function setAlive(on) {
  $('planet-svg').classList.toggle('alive', on);
}

/**
 * 지구 최종 복원 연출용: 권역이 하나씩 깨어나는 중간 단계를 렌더링한다.
 * base는 지구 조건의 실제 computeState 결과, stage에 따라 아직 형성 전인
 * 권역을 가린 합성 상태를 만들어 같은 렌더러로 그린다.
 * @param stage 'barren'(맨 암석) | 'atmo'(+대기) | 'hydro'(+바다) | 'bio'(완성)
 */
export function renderEarthStage(stage, base) {
  const s = { ...base, spheres: { ...base.spheres } };
  if (stage === 'barren') {
    s.A = 0;
    s.hasAtmo = false;
    s.water = 'lost';
    s.spheres.atmo = false;
    s.spheres.hydro = false;
    s.spheres.bio = false;
  } else if (stage === 'atmo') {
    s.water = 'lost';
    s.spheres.hydro = false;
    s.spheres.bio = false;
  } else if (stage === 'hydro') {
    s.spheres.bio = false;
  }
  updatePlanetView(s);
}
