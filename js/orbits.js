// 궤도 계산: 케플러 방정식 E - e sin E = M 을 뉴턴 방법으로 풀어 정확한 위치·속도를 얻는다.
// 단위: 거리 AU, 시간 년, GM(태양) = 4π² AU³/년²  →  주기 T = a^1.5 년
export const GM = 4 * Math.PI * Math.PI;
export const KMS = 4.740470;          // 1 AU/년 = 4.74 km/s
export const DAYS = 365.25;
export const AU_M = 1.495978707e11, YR_S = 3.15576e7;

// 고를 수 있는 궤도 (실제 값)
export const ORBITS = [
  { id: 'earth', name: '지구', a: 1.0, e: 0.0167, w: 0, body: 'earth', note: '거의 원에 가까운 타원 (e = 0.017)' },
  { id: 'mars', name: '화성', a: 1.524, e: 0.0934, w: 0, body: 'mars', note: '눈에 띄게 찌그러진 행성 궤도 (e = 0.093)' },
  { id: 'mercury', name: '수성', a: 0.387, e: 0.2056, w: 0, body: 'mercury', note: '행성 가운데 가장 납작한 궤도 (e = 0.206)' },
  { id: 'ellipse', name: '이심률 0.6', a: 1.0, e: 0.6, w: 0, body: 'probe', note: '법칙이 잘 보이도록 만든 가상의 납작한 궤도' },
  { id: 'halley', name: '핼리 혜성', a: 17.83, e: 0.967, w: 0, body: 'comet', note: '주기 75년, 매우 길쭉한 혜성 궤도 (e = 0.967)' },
  { id: 'system', name: '행성계 (제3법칙)', system: true, note: '수성·금성·지구·화성이 함께 도는 모습' },
];

// 행성계 장면: 실제 긴반지름·이심률·근일점 경도(도)
export const PLANETS = [
  { id: 'mercury', name: '수성', a: 0.387, e: 0.2056, w: 77.5, col: 0xbab3aa, body: 'mercury' },
  { id: 'venus', name: '금성', a: 0.723, e: 0.0068, w: 131.5, col: 0xf1d29a, body: 'venus' },
  { id: 'earth', name: '지구', a: 1.0, e: 0.0167, w: 102.9, col: 0x5fa8ff, body: 'earth' },
  { id: 'mars', name: '화성', a: 1.524, e: 0.0934, w: 336.0, col: 0xff7a4d, body: 'mars' },
];
// 제3법칙 표·그래프: 실측 주기(년)
export const SOLAR = [
  { name: '수성', a: 0.3871, T: 0.2408 }, { name: '금성', a: 0.7233, T: 0.6152 }, { name: '지구', a: 1.0, T: 1.0 },
  { name: '화성', a: 1.5237, T: 1.8808 }, { name: '목성', a: 5.2028, T: 11.862 }, { name: '토성', a: 9.5388, T: 29.457 },
  { name: '천왕성', a: 19.191, T: 84.011 }, { name: '해왕성', a: 30.069, T: 164.79 },
];

export function makeOrbit({ a, e, w = 0, ...rest }) {
  const b = a * Math.sqrt(1 - e * e), T = Math.pow(a, 1.5), n = (2 * Math.PI) / T;
  const h = Math.sqrt(GM * a * (1 - e * e));          // 단위 질량당 각운동량 |r × v|
  const rp = a * (1 - e), ra = a * (1 + e);
  const vp = h / rp, va = h / ra;
  const wr = (w * Math.PI) / 180;
  return { ...rest, a, e, b, T, n, h, rp, ra, vp, va, w: wr, cw: Math.cos(wr), sw: Math.sin(wr), area: Math.PI * a * b };
}

export function solveE(M, e) {
  const TAU = 2 * Math.PI;
  M = ((M % TAU) + TAU) % TAU;
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 40; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-13) break;
  }
  return E;
}

// 궤도면 = xz 평면(y 위), 위에서 보면 시계 반대 방향으로 돈다. 근일점은 w 방향.
// 평면 좌표 (x, y) → 3차원 (X, 0, Z) = 회전 후 (x', 0, -y')
export function toWorld(o, x, y) {
  const xr = x * o.cw - y * o.sw, yr = x * o.sw + y * o.cw;
  return [xr, 0, -yr];
}

export function state(o, t) {
  const M = o.n * t, E = solveE(M, o.e), cE = Math.cos(E), sE = Math.sin(E);
  const x = o.a * (cE - o.e), y = o.b * sE;
  const r = o.a * (1 - o.e * cE);
  const Ed = o.n / (1 - o.e * cE);
  const vx = -o.a * sE * Ed, vy = o.b * cE * Ed;
  const v = Math.hypot(vx, vy);
  const theta = Math.atan2(y, x);                       // 참이각 (근일점에서 잰 각)
  const tm = ((t % o.T) + o.T) % o.T;
  return {
    t, tm, M: (((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)), E, theta, r, v, x, y, vx, vy,
    r2: 2 * o.a - r,                                     // 빈 초점까지 거리
    p: toWorld(o, x, y), vel: toWorld(o, vx, vy), acc: GM / (r * r),
    dA: 0.5 * Math.abs(x * vy - y * vx),
  };
}
export const emptyFocus = (o) => toWorld(o, -2 * o.a * o.e, 0);
export const centerOf = (o) => toWorld(o, -o.a * o.e, 0);
