// 케플러 궤도 위에 타기 — 1인칭 시점(three.js) + 관찰자 시점(Babylon.js) + 이론(KaTeX) + 해설(Azure 음성)
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { ORBITS, PLANETS, SOLAR, GM, KMS, DAYS, AU_M, YR_S, makeOrbit, state, emptyFocus, centerOf, toWorld } from './orbits.js';
import { buildTheory, focusSection, renderLive } from './theory.js';
import { Tour } from './tour.js';
import { Overview } from './overview.js';

const $ = (id) => document.getElementById(id);
const COL = { V: 0x4fa3ff, F: 0xff5c6c, A: 0x3ee08f, R: 0xffc94d, P: 0xb98cff, SUN: 0xffb347 };
const NSEC = 12;                 // 한 주기를 12 등분한 시간마다 부채꼴 하나
const SEC_PER_ORBIT = 36;        // 1× 에서 한 바퀴에 걸리는 실제 시간(초)
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], len: (a) => Math.hypot(a[0], a[1], a[2]) };
v3.norm = (a) => { const l = v3.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const S = {
  orbitId: 'ellipse', def: null, o: null, sys: null, rider: 2, U: 60, t: 0, st: null, rate: 1,
  timeScale: 1, paused: false, frame: 'chase', slowmo: false, slowNow: 1,
  show: { orbit: 1, foci: 0, strings: 0, sectors: 1, vel: 1, force: 1, labels: 1, grid: 1, dust: 1 },
  quality: '2', look: { yaw: 0, pitch: 0, drag: false, last: 0 }, snap: true, voiceOn: true, custom: { a: 1, e: 0.6 },
};

/* ---------- 1인칭 렌더러 ---------- */
const canvas = $('fp');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 20000);
scene.add(camera);
function pixelRatio(w) {
  const dpr = window.devicePixelRatio || 1;
  if (S.quality === '1') return Math.min(dpr, 1);
  if (S.quality === '4k') return Math.min(3, Math.max(dpr, 3840 / Math.max(w, 1)));
  return Math.min(2, Math.max(dpr, 1.5));
}
const lineMats = [];
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(pixelRatio(w));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  lineMats.forEach((m) => m.resolution.set(w, h));
}
new ResizeObserver(resize).observe(canvas);

/* ---------- 우주 배경: 은하수 띠 + 성운 + 별 두 겹 (GLSL) ---------- */
const NOISE = `
  float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p *= 2.03; a *= 0.5; } return s; }`;
const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
  fragmentShader: `varying vec3 vDir; uniform float uTime; ${NOISE}
    void main(){
      vec3 d = normalize(vDir);
      vec3 col = vec3(0.010,0.012,0.035);
      vec3 gn = normalize(vec3(0.42,0.80,0.43));
      float g = dot(d, gn), nz = fbm(d*3.2), nz2 = fbm(d*7.0+1.7);
      float band = exp(-g*g*16.0);
      col += vec3(0.22,0.20,0.40) * band * (0.25 + 0.75*nz) * 0.55;
      col += vec3(0.55,0.42,0.62) * exp(-g*g*70.0) * nz2 * 0.22;
      col -= vec3(0.05) * exp(-g*g*120.0) * smoothstep(0.45,0.7,nz2);
      float neb = fbm(d*1.5 + 3.1);
      col += mix(vec3(0.03,0.10,0.22), vec3(0.28,0.06,0.22), fbm(d*2.4+7.0)) * pow(neb, 3.0) * 0.55;
      vec3 c1 = floor(d*360.0); float r1 = hash(c1);
      vec3 c2 = floor(d*820.0); float r2 = hash(c2);
      float tw = 0.75 + 0.25*sin(uTime*1.7 + r1*90.0);
      col += mix(vec3(0.75,0.82,1.0), vec3(1.0,0.86,0.7), fract(r1*37.0)) * step(0.9972, r1) * (0.6 + 1.9*fract(r1*913.0)) * tw;
      col += vec3(0.8,0.85,1.0) * step(0.9965, r2) * (0.25 + 0.6*band);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
sky.frustumCulled = false; sky.renderOrder = -10;
scene.add(sky);

/* ---------- 태양: 쌀알 무늬 셰이더 + 빛무리 ---------- */
const sunMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform float uTime; ${NOISE}
    void main(){
      vec3 p = normalize(vP);
      float gr = fbm(p*9.0 + vec3(uTime*0.05, 0.0, uTime*0.03));
      float spots = smoothstep(0.72, 0.8, fbm(p*3.0 + 11.0));
      float mu = max(dot(normalize(vN), vV), 0.0);
      vec3 col = mix(vec3(1.0,0.45,0.08), vec3(1.0,0.93,0.65), gr);
      col *= 0.55 + 0.45*pow(mu, 0.45);
      col *= 1.0 - 0.45*spots;
      gl_FragColor = vec4(col*2.2, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), sunMat);
function glowTex(stops) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'), grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, c]) => grd.addColorStop(o, c));
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,230,170,0.95)'], [0.18, 'rgba(255,180,80,0.55)'], [0.45, 'rgba(255,110,40,0.14)'], [1, 'rgba(255,80,30,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(255,190,120,0.25)'], [0.5, 'rgba(200,120,255,0.05)'], [1, 'rgba(0,0,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
const sunGroup = new THREE.Group(); sunGroup.add(sun, sunGlow, sunHalo); scene.add(sunGroup);
const sunLight = new THREE.PointLight(0xfff0dc, 3.2, 0, 0); scene.add(sunLight);
scene.add(new THREE.AmbientLight(0x5a60a0, 0.55));

/* ---------- 궤도면 격자 (태양 중심 동심원 + 방사선) ---------- */
const grid = new THREE.Mesh(new THREE.CircleGeometry(1, 128).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uCam: { value: new THREE.Vector3() }, uStep: { value: 10 }, uR: { value: 300 } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `varying vec3 vW; uniform vec3 uCam; uniform float uStep; uniform float uR;
    void main(){
      float r = length(vW.xz), a = atan(vW.z, vW.x);
      float q = r/uStep; float ring = 1.0 - min(abs(fract(q-0.5)-0.5)/fwidth(q), 1.0);
      float q5 = r/(uStep*5.0); float ring5 = 1.0 - min(abs(fract(q5-0.5)-0.5)/fwidth(q5), 1.0);
      float s = a/(3.14159265/12.0); float rad = (1.0 - min(abs(fract(s-0.5)-0.5)/fwidth(s), 1.0)) * smoothstep(uStep*0.5, uStep*2.0, r);
      float l = max(max(ring*0.35, ring5*0.7), rad*0.3);
      float fade = (1.0 - smoothstep(uR*0.75, uR, r)) * exp(-length(vW - uCam)*0.004);
      gl_FragColor = vec4(vec3(0.42,0.5,1.0), l*fade*0.55);
    }`,
}));
grid.position.y = -0.03; grid.renderOrder = -5;
scene.add(grid);

/* ---------- 떠다니는 빛 알갱이 (속도감) ---------- */
const dustN = 1500, dustPos = new Float32Array(dustN * 3);
for (let i = 0; i < dustN * 3; i++) dustPos[i] = Math.random() * 120;
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uCam: { value: new THREE.Vector3() }, uPR: { value: 1 } },
  vertexShader: `uniform vec3 uCam; uniform float uPR; varying float vA;
    void main(){ vec3 rel = mod(position - uCam + 60.0, 120.0) - 60.0; vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
      float d = length(rel); vA = (1.0 - smoothstep(25.0, 60.0, d));
      gl_PointSize = uPR * clamp(40.0 / -mv.z, 1.0, 5.0); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(vec3(0.7,0.78,1.0), a * vA * 0.5); }`,
}));
dust.frustumCulled = false;
scene.add(dust);

/* ---------- 글자·화살표 ---------- */
function label(text, color, { size = 64, italic = false } = {}) {
  const font = `${italic ? 'italic ' : ''}700 ${size}px ${italic ? 'Georgia, "Times New Roman", serif' : '"IBM Plex Sans KR", "Malgun Gothic", sans-serif'}`;
  const m = document.createElement('canvas').getContext('2d'); m.font = font;
  const w = Math.ceil(m.measureText(text).width + size * 0.6), h = Math.ceil(size * 1.5);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size * 0.14; g.strokeStyle = 'rgba(4,6,22,0.85)'; g.strokeText(text, w / 2, h / 2);
  g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  sp.renderOrder = 12; sp.userData.aspect = w / h;
  sp.scale.set(0.034 * (w / h) * (size / 64), 0.034 * (size / 64), 1);
  return sp;
}
function arrow(color, text, r = 0.07) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, depthTest: false, depthWrite: false });
  const HL = r * 9;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 12).translate(0, 0.5, 0), mat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(r * 2.8, HL, 16).translate(0, HL / 2, 0), mat);
  shaft.renderOrder = head.renderOrder = 9;
  const lab = label(text, color, { size: 60, italic: true });
  grp.add(shaft, head, lab);
  grp.setLen = (L) => {
    const hl = Math.min(HL, L * 0.45);
    head.scale.setScalar(hl / HL); shaft.scale.y = Math.max(1e-3, L - hl); head.position.y = L - hl; lab.position.y = L + 0.3 + r * 3;
  };
  grp.setLen(3);
  return grp;
}
const Yax = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3();
function aim(obj, d) { obj.quaternion.setFromUnitVectors(Yax, tmpV.set(d[0], d[1], d[2]).normalize()); }
function fatMat(color, width, opts = {}) { const m = new LineMaterial({ color, linewidth: width, worldUnits: false, transparent: true, ...opts }); lineMats.push(m); return m; }

const vArrow = arrow(COL.V, 'v'), fArrow = arrow(COL.F, 'F');
// 멀리서도 탑승 천체가 보이게: 화면 크기가 일정한 고리 표시
const riderRing = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, "rgba(0,0,0,0)"], [0.62, "rgba(0,0,0,0)"], [0.7, "rgba(190,215,255,0.95)"], [0.78, "rgba(190,215,255,0)"], [1, "rgba(0,0,0,0)"]]), depthTest: false, transparent: true, sizeAttenuation: false }));
riderRing.scale.setScalar(0.045); riderRing.renderOrder = 11;
scene.add(vArrow, fArrow);

/* ---------- 탑승 천체 ---------- */
const BODY = {
  earth: { col: 0x3f86e0, em: 0x0a2050, name: '지구' }, mars: { col: 0xc9643c, em: 0x2a0e05, name: '화성' }, mercury: { col: 0x9f978d, em: 0x151210, name: '수성' },
  venus: { col: 0xe9c88c, em: 0x2a2010, name: '금성' }, probe: { col: 0xb7a2ff, em: 0x241a50, name: '가상 행성' }, comet: { col: 0x9aa3b8, em: 0x202436, name: '핼리 혜성' },
};
function bodyMesh(kind, radius) {
  const b = BODY[kind] || BODY.probe;
  const grp = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), new THREE.MeshStandardMaterial({ color: b.col, emissive: b.em, emissiveIntensity: 0.6, roughness: 0.75 }));
  grp.add(m);
  if (kind === 'earth') { const atm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0.35, 'rgba(120,180,255,0.0)'], [0.48, 'rgba(120,180,255,0.35)'], [1, 'rgba(80,120,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); atm.scale.setScalar(radius * 3.2); grp.add(atm); }
  return grp;
}
// 혜성 꼬리: 언제나 태양 반대쪽, 태양에 가까울수록 길고 밝다
const tailMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uA: { value: 1 } },
  vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = position.y; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying float vY; varying vec3 vN; varying vec3 vV; uniform float uA;
    void main(){ float a = (1.0 - vY) * pow(abs(dot(vN, vV)), 1.5); gl_FragColor = vec4(mix(vec3(0.75,0.85,1.0), vec3(0.45,0.6,1.0), vY), a*0.55*uA); }`,
});
const tailGeo = new THREE.CylinderGeometry(0.0, 1, 1, 32, 1, true).translate(0, 0.5, 0);   // y: 0(머리) → 1(끝)
const tail = new THREE.Mesh(tailGeo, tailMat); tail.renderOrder = 6;
const coma = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex([[0, 'rgba(220,235,255,0.9)'], [0.3, 'rgba(150,190,255,0.35)'], [1, 'rgba(100,140,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));

/* ---------- 궤도에 붙는 것들 (궤도를 바꿀 때마다 새로 만든다) ---------- */
let orbitGroup = null, rider = null, others = [], sectorMesh = null, sectorEdges = null;
let strR = null, strR2 = null, strGeoR = null, strGeoR2 = null;
const disposeGroup = (g) => g && g.traverse((o) => { if (o.geometry && o.geometry !== tailGeo) o.geometry.dispose(); });

function orbitLine(o, U, color, width, opacity = 0.9) {
  const pts = [];
  for (let j = 0; j <= 720; j++) { const E = (j / 720) * Math.PI * 2; pts.push(...v3.mul(toWorld(o, o.a * (Math.cos(E) - o.e), o.b * Math.sin(E)), U)); }
  const g = new LineGeometry(); g.setPositions(pts);
  const l = new Line2(g, fatMat(color, width, { opacity })); l.computeLineDistances(); l.frustumCulled = false;
  return l;
}
function dashed(a, b, color, width = 1.6, opacity = 0.75) {
  const g = new LineGeometry(); g.setPositions([...a, ...b]);
  const l = new Line2(g, fatMat(color, width, { opacity, dashed: true, dashSize: 1.2, gapSize: 0.9 })); l.computeLineDistances(); l.frustumCulled = false;
  return l;
}
// 근일점·원일점·초점 표시. 천체에 탄 시점에서는 카메라가 바로 위를 지나가므로 가까워지면 옅게 감춘다
// (그러지 않으면 작은 마름모가 화면을 덮을 만큼 커졌다 사라지며 번쩍인다)
let marks = [];
function marker(color, size) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(size), new THREE.MeshBasicMaterial({ color, transparent: true })); marks.push(m); return m; }

function buildSectors(o, U) {
  // 한 주기를 NSEC 등분한 시간 구간마다 부채꼴. 삼각형마다 꼭짓점을 따로 두고 구간 번호를 함께 넣는다.
  // 지금 구간 안에서 '지나간 부분'은 조각마다 켜지 않고, 화소마다 태양→천체 방향과 비교해 매끄럽게 칠한다.
  // (예전에는 48조각이 0.06초마다 하나씩 켜져, 태양 바라보기 시점에서 발밑의 경계선이 계속 튀며 깜빡였다.)
  const m = 48, pos = [], sid = [];
  for (let k = 0; k < NSEC; k++) {
    for (let i = 0; i < m; i++) {
      const u0 = (k + i / m) / NSEC, u1 = (k + (i + 1) / m) / NSEC;
      const p0 = v3.mul(state(o, u0 * o.T).p, U), p1 = v3.mul(state(o, u1 * o.T).p, U);
      pos.push(0, 0, 0, ...p0, ...p1);
      for (let j = 0; j < 3; j++) sid.push(k);
    }
  }
  // 공전 방향의 부호 (xz 평면에서 r × v 의 부호): 한 구간은 늘 반 바퀴(π)보다 좁으므로 이 부호 하나로 앞뒤를 가른다
  const q0 = state(o, 0).p, q1 = state(o, o.T / 1000).p;
  const turn = Math.sign(q0[0] * q1[2] - q0[2] * q1[0]) || 1;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('sid', new THREE.Float32BufferAttribute(sid, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uCur: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) }, uTurn: { value: turn }, uPrev: { value: -1 }, uFade: { value: 0 }, uOp: { value: 1 } },
    vertexShader: `attribute float sid; varying float vS; varying vec2 vXZ; void main(){ vS = sid; vXZ = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying float vS; varying vec2 vXZ; uniform float uCur; uniform vec2 uDir; uniform float uTurn; uniform float uPrev; uniform float uFade; uniform float uOp;
      void main(){
        bool even = mod(floor(vS + 0.5), 2.0) < 0.5;
        vec3 c = even ? vec3(0.24,0.88,0.56) : vec3(0.22,0.62,0.95);
        float a = 0.13;
        if (abs(vS - uCur) < 0.5) {
          vec2 f = vXZ / max(length(vXZ), 1e-4);
          float s = (f.x*uDir.y - f.y*uDir.x) * uTurn;        // > 0 이면 천체보다 뒤 (이미 쓸고 지나간 쪽)
          float w = fwidth(s) + 1e-5;
          a = mix(0.1, 0.5, smoothstep(-w, w, s));
        } else if (abs(vS - uPrev) < 0.5) a = mix(0.13, 0.5, uFade);   // 막 끝난 구간은 잠깐 남았다가 옅어진다
        gl_FragColor = vec4(c, a*uOp);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = -2; mesh.position.y = 0.02;
  // 경계선: 태양에서 각 구간의 시작점까지
  const seg = [];
  for (let k = 0; k < NSEC; k++) seg.push(0, 0.03, 0, ...v3.add(v3.mul(state(o, (k / NSEC) * o.T).p, U), [0, 0.03, 0]));
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  const edges = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: COL.A, transparent: true, opacity: 0.45 }));
  return [mesh, edges];
}

function buildScene() {
  if (orbitGroup) { disposeGroup(orbitGroup); scene.remove(orbitGroup); }
  orbitGroup = new THREE.Group(); others = []; marks = [];
  const o = S.o, U = S.U;
  const sunR = S.sys ? 2.2 : Math.min(3.2, 0.33 * o.rp * U);
  sun.scale.setScalar(sunR); sunGlow.scale.setScalar(sunR * 9); sunHalo.scale.setScalar(sunR * 26);
  const ra = S.sys ? Math.max(...S.sys.map((p) => p.ra)) : o.ra;
  grid.scale.setScalar(ra * U * 1.6); grid.material.uniforms.uR.value = ra * U * 1.6;
  grid.material.uniforms.uStep.value = S.sys ? 4 : 10;
  // 탑승 천체의 궤도와 기하
  const main = orbitLine(o, U, 0xd9d2ff, 2.6, 0.95); main.name = 'orbit'; orbitGroup.add(main);
  const foci = new THREE.Group(); foci.name = 'foci';
  const F2 = v3.mul(emptyFocus(o), U), C = v3.mul(centerOf(o), U);
  const peri = v3.mul(toWorld(o, o.rp, 0), U), apo = v3.mul(toWorld(o, -o.ra, 0), U);
  const minA = v3.add(C, v3.mul(toWorld(o, 0, o.b), U)), minB = v3.add(C, v3.mul(toWorld(o, 0, -o.b), U));
  foci.add(dashed(peri, apo, COL.P), dashed(minA, minB, COL.P, 1.3, 0.5));
  const f2m = marker(COL.P, 0.55); f2m.position.set(...F2); foci.add(f2m);
  const cm = marker(0x8d88b8, 0.3); cm.position.set(...C); foci.add(cm);
  orbitGroup.add(foci);
  const labels = new THREE.Group(); labels.name = 'labels';
  const addLab = (text, color, p, dy = 1.6, opts) => { const l = label(text, color, opts); l.position.set(p[0], p[1] + dy, p[2]); labels.add(l); return l; };
  if (!S.sys) {
    addLab('F (태양)', COL.SUN, [0, 0, 0], sunR + 1.4, { size: 46 });
    const lf2 = addLab("F′ (빈 초점)", COL.P, F2, 1.5, { size: 42 }); lf2.name = 'labF2';
    const pm = marker(0xffffff, 0.35); pm.position.set(...peri); labels.add(pm);
    const am = marker(0xffffff, 0.35); am.position.set(...apo); labels.add(am);
    addLab('근일점', 0xffffff, peri, 1.4, { size: 40 }); addLab('원일점', 0xffffff, apo, 1.4, { size: 40 });
  }
  orbitGroup.add(labels);
  // 같은 시간 = 같은 넓이 부채꼴
  [sectorMesh, sectorEdges] = buildSectors(o, U);
  const sec = new THREE.Group(); sec.name = 'sectors'; sec.add(sectorMesh, sectorEdges); orbitGroup.add(sec);
  // 두 초점까지의 선분 r, r′
  strGeoR = new LineGeometry(); strGeoR.setPositions([0, 0, 0, 1, 0, 0]);
  strGeoR2 = new LineGeometry(); strGeoR2.setPositions([0, 0, 0, 1, 0, 0]);
  strR = new Line2(strGeoR, fatMat(COL.R, 2.4, { opacity: 0.95 })); strR2 = new Line2(strGeoR2, fatMat(COL.P, 2.4, { opacity: 0.95 }));
  strR.frustumCulled = strR2.frustumCulled = false;
  const strings = new THREE.Group(); strings.name = 'strings'; strings.add(strR, strR2);
  strings.add(Object.assign(label('r', COL.R, { size: 56, italic: true }), { name: 'labR' }), Object.assign(label('r′', COL.P, { size: 56, italic: true }), { name: 'labR2' }));
  orbitGroup.add(strings);
  // 탑승 천체
  const bodyKind = S.sys ? PLANETS[S.rider].body : S.def.body;
  const bodyR = S.sys ? 0.75 : bodyKind === 'comet' ? 0.28 : 0.65;
  rider = bodyMesh(bodyKind, bodyR); orbitGroup.add(rider);
  rider.add(riderRing);
  if (bodyKind === 'comet') { rider.add(coma); coma.scale.setScalar(2.4); orbitGroup.add(tail); }
  // 행성계: 다른 행성과 궤도, 이름표
  if (S.sys) {
    S.sys.forEach((p, i) => {
      const ol = orbitLine(p, U, PLANETS[i].col, i === S.rider ? 2.6 : 1.6, i === S.rider ? 0.95 : 0.6); ol.name = i === S.rider ? 'orbit' : 'orbitOther'; orbitGroup.add(ol);
      if (i === S.rider) return;
      const m = bodyMesh(PLANETS[i].body, 0.6); orbitGroup.add(m);
      const lab = label(`${PLANETS[i].name}  T = ${p.T.toFixed(2)}년`, PLANETS[i].col, { size: 40 }); lab.position.y = 1.4; m.add(lab); lab.name = 'pl';
      others.push({ o: p, mesh: m, lab });
    });
    main.visible = false;
    const myLab = label(`${PLANETS[S.rider].name}  T = ${o.T.toFixed(2)}년`, PLANETS[S.rider].col, { size: 40 }); myLab.position.y = 1.5; myLab.name = 'pl'; rider.add(myLab);
    addLab('태양', COL.SUN, [0, 0, 0], sunR + 1.4, { size: 46 });
  }
  scene.add(orbitGroup);
  applyShow();
  resize();
}

/* ---------- 궤도 고르기 ---------- */
let ov = null;
function setOrbit(id, opts = {}) {
  S.orbitId = id;
  if (id === 'system') {
    S.sys = PLANETS.map((p) => makeOrbit(p)); S.o = S.sys[S.rider]; S.def = ORBITS.find((d) => d.id === 'system'); S.U = 40; S.rate = 1 / 24;
  } else {
    S.sys = null;
    S.def = id === 'custom' ? { id: 'custom', name: '직접 만든 궤도', a: S.custom.a, e: S.custom.e, w: 0, body: 'probe' } : ORBITS.find((d) => d.id === id);
    S.o = makeOrbit(S.def); S.U = 60 / S.o.a; S.rate = S.o.T / SEC_PER_ORBIT;
    if (opts.keepSlow !== true) setSlowmo(S.o.e > 0.85);
  }
  if (opts.restart !== false) { S.t = opts.u != null ? opts.u * S.o.T : 0; S.snap = true; }
  buildScene();
  if (ov) ov.setOrbit(S);
  document.querySelectorAll('#orbitChips .chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
  $('eOut').textContent = S.o.e.toFixed(3); $('eIn').value = S.o.e;
  $('aOut').textContent = `${S.o.a.toFixed(2)} AU`; $('aIn').value = Math.min(20, S.o.a);
  $('riderBox').hidden = !S.sys;
  drawGraph(); drawHodoBg(); drawDial();
}
function changeOrbit(id, opts) {
  if (id === S.orbitId && id !== 'custom' && !opts) return;
  const fade = $('fade'); fade.classList.add('on');
  setTimeout(() => { setOrbit(id, opts); fade.classList.remove('on'); }, reduced ? 0 : 380);
}

/* ---------- 그래프: r(t), v(t), 면적 속도 / 행성계에서는 log a – log T ---------- */
const gcv = $('graph'), gctx = gcv.getContext('2d');
let graphBg = null;
function drawGraph() {
  const w = gcv.clientWidth, h = gcv.clientHeight, pr = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !S.o) return;
  gcv.width = w * pr; gcv.height = h * pr;
  const off = document.createElement('canvas'); off.width = gcv.width; off.height = gcv.height;
  const g = off.getContext('2d'); g.scale(pr, pr);
  g.font = '10px "JetBrains Mono", monospace';
  if (S.sys) {
    $('graphHead').innerHTML = '<span><i class="sw cR"></i>log a (AU)</span><span><i class="sw cV"></i>log T (년)</span><span class="right">기울기 = 3/2</span>';
    const X = (a) => 30 + ((Math.log10(a) + 0.5) / 2.0) * (w - 40), Yv = (T) => h - 6 - ((Math.log10(T) + 0.7) / 3.0) * (h - 12);
    g.strokeStyle = 'rgba(160,175,255,0.15)'; g.beginPath(); g.moveTo(X(0.3), Yv(Math.pow(0.3, 1.5))); g.lineTo(X(31), Yv(Math.pow(31, 1.5))); g.stroke();
    g.strokeStyle = '#3ee08f'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(0.32), Yv(Math.pow(0.32, 1.5))); g.lineTo(X(31), Yv(Math.pow(31, 1.5))); g.stroke(); g.setLineDash([]);
    SOLAR.forEach((p, i) => {
      const x = X(p.a), y = Yv(p.T), mine = i < 4;
      g.fillStyle = mine ? '#ffc94d' : 'rgba(233,236,255,0.75)'; g.beginPath(); g.arc(x, y, mine ? 3.6 : 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(200,205,240,0.85)'; g.fillText(p.name, x + 5, y + (i % 2 ? 11 : -4));
    });
    g.fillStyle = 'rgba(169,176,214,0.7)'; g.fillText('T² / a³ = 1 (년²/AU³)', 6, 11);
    graphBg = off; return;
  }
  $('graphHead').innerHTML = '<span><i class="sw cR"></i>태양까지 거리 r(t)</span><span><i class="sw cV"></i>속력 v(t)</span><span><i class="sw cA"></i>면적 속도</span><span class="right" id="hS"></span>';
  const o = S.o, W = 600;
  g.strokeStyle = 'rgba(160,175,255,0.12)'; for (let k = 1; k < NSEC; k++) { const x = (k / NSEC) * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  const yR = (r) => h - 5 - (r / o.ra) * (h - 12), yV = (v) => h - 5 - (v / o.vp) * (h - 12);
  g.strokeStyle = '#3ee08f'; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, h * 0.42); g.lineTo(w, h * 0.42); g.stroke(); g.setLineDash([]);
  g.lineWidth = 1.6;
  g.strokeStyle = '#ffc94d'; g.beginPath();
  for (let j = 0; j <= W; j++) { const s = state(o, (j / W) * o.T), x = (j / W) * w; j ? g.lineTo(x, yR(s.r)) : g.moveTo(x, yR(s.r)); }
  g.stroke();
  g.strokeStyle = '#4fa3ff'; g.beginPath();
  for (let j = 0; j <= W; j++) { const s = state(o, (j / W) * o.T), x = (j / W) * w; j ? g.lineTo(x, yV(s.v)) : g.moveTo(x, yV(s.v)); }
  g.stroke();
  g.fillStyle = 'rgba(169,176,214,0.7)'; g.fillText('근일점', 3, 11); g.textAlign = 'center'; g.fillText('원일점', w / 2, 11); g.textAlign = 'right'; g.fillText('근일점', w - 3, 11);
  graphBg = off;
}
function drawGraphMarker() {
  if (!graphBg) return;
  const w = gcv.width, h = gcv.height;
  gctx.clearRect(0, 0, w, h); gctx.drawImage(graphBg, 0, 0);
  if (S.sys) return;
  const x = (S.st.tm / S.o.T) * w;
  gctx.fillStyle = 'rgba(255,255,255,0.9)'; gctx.fillRect(x - 1, 0, 2, h);
  gctx.beginPath(); gctx.arc(x, 6, 4, 0, Math.PI * 2); gctx.fill();
}
new ResizeObserver(() => S.o && drawGraph()).observe(gcv);
gcv.addEventListener('click', (e) => { if (S.sys) return; const r = gcv.getBoundingClientRect(); S.t = ((e.clientX - r.left) / r.width) * S.o.T; S.snap = true; });

/* ---------- 속도 원(호도그래프) 작은 창 ---------- */
const hcv = $('hodo'), hctx = hcv.getContext('2d');
let hodoBg = null, hodoMap = null;
function drawHodoBg() {
  const w = hcv.clientWidth, h = hcv.clientHeight, pr = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !S.o) return;
  hcv.width = w * pr; hcv.height = h * pr;
  const o = S.o, off = document.createElement('canvas'); off.width = hcv.width; off.height = hcv.height;
  const g = off.getContext('2d'); g.scale(pr, pr);
  // 궤도면 좌표의 속도 (vx, vy). 원의 중심 (0, e·GM/h), 반지름 GM/h
  const R = GM / o.h, cy = o.e * R;
  const sc = Math.min((w - 20) / (2 * R), (h - 30) / (2 * R)), top = 20 + (h - 26 - 2 * R * sc) / 2;
  const map = (vx, vy) => [w / 2 + vx * sc, top + (cy + R - vy) * sc];
  hodoMap = { map, sc };
  const [ox, oy] = map(0, 0);
  g.strokeStyle = 'rgba(160,175,255,0.18)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(8, oy); g.lineTo(w - 8, oy); g.stroke(); g.beginPath(); g.moveTo(ox, 16); g.lineTo(ox, h - 6); g.stroke();
  g.strokeStyle = 'rgba(79,163,255,0.75)'; g.lineWidth = 1.6; g.beginPath();
  for (let j = 0; j <= 240; j++) { const th = (j / 240) * Math.PI * 2, [x, y] = map(-R * Math.sin(th), R * (o.e + Math.cos(th))); j ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  const [cx0, cy0] = map(0, cy);
  g.fillStyle = '#b98cff'; g.beginPath(); g.arc(cx0, cy0, 2.6, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(ox, oy, 2.2, 0, 7); g.fill();
  hodoBg = off;
}
function drawHodo() {
  if (!hodoBg || !hodoMap) return;
  const w = hcv.width, h = hcv.height, pr = w / hcv.clientWidth;
  hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, w, h); hctx.drawImage(hodoBg, 0, 0);
  hctx.setTransform(pr, 0, 0, pr, 0, 0);
  const st = S.st, [x0, y0] = hodoMap.map(0, 0), [x1, y1] = hodoMap.map(st.vx, st.vy);
  hctx.strokeStyle = '#4fa3ff'; hctx.lineWidth = 2.4; hctx.beginPath(); hctx.moveTo(x0, y0); hctx.lineTo(x1, y1); hctx.stroke();
  const ang = Math.atan2(y1 - y0, x1 - x0); hctx.fillStyle = '#4fa3ff'; hctx.beginPath();
  hctx.moveTo(x1, y1); hctx.lineTo(x1 - 9 * Math.cos(ang - 0.4), y1 - 9 * Math.sin(ang - 0.4)); hctx.lineTo(x1 - 9 * Math.cos(ang + 0.4), y1 - 9 * Math.sin(ang + 0.4)); hctx.fill();
  hctx.font = 'italic 700 13px Georgia, serif'; hctx.fillText('v', x1 + 4, y1 - 4);
}
new ResizeObserver(() => S.o && drawHodoBg()).observe(hcv);

/* ---------- 둘러보기 (끌기) ---------- */
canvas.addEventListener('pointerdown', (e) => { S.look.drag = true; S.look.px = e.clientX; S.look.py = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!S.look.drag) return;
  S.look.yaw = Math.max(-3, Math.min(3, S.look.yaw - (e.clientX - S.look.px) * 0.0045));
  S.look.pitch = Math.max(-1.3, Math.min(1.3, S.look.pitch - (e.clientY - S.look.py) * 0.0045));
  S.look.px = e.clientX; S.look.py = e.clientY; S.look.last = performance.now();
});
const endDrag = () => { S.look.drag = false; S.look.last = performance.now(); };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

/* ---------- 계기판 ---------- */
const H = { v: $('hV'), vau: $('hVau'), r: $('hR'), r2: $('hR2'), sum: $('hSum'), sumN: $('hSumN'), dA: $('hA'), t: $('hT'), tT: $('hTT'), acc: $('hAcc'), th: $('hTh'), dot: $('dDot'), slow: $('slowTag') };
let lastHud = 0, lastLive = 0;
const fmtTime = (yr, T) => (T > 3 ? `${yr.toFixed(2)} 년` : `${(yr * DAYS).toFixed(0)} 일`);
function hud(now) {
  if (now - lastHud < 70) return; lastHud = now;
  const st = S.st, o = S.o;
  H.v.textContent = (st.v * KMS).toFixed(1); H.vau.textContent = `${st.v.toFixed(2)} AU/년`;
  H.r.textContent = st.r.toFixed(3); H.r2.textContent = `r′ = ${st.r2.toFixed(3)}`;
  H.sum.textContent = (st.r + st.r2).toFixed(3); H.sumN.textContent = `2a = ${(2 * o.a).toFixed(3)}`;
  H.dA.textContent = st.dA.toFixed(3);
  H.t.textContent = fmtTime(st.tm, o.T); H.tT.textContent = `T = ${o.T > 3 ? o.T.toFixed(1) + ' 년' : (o.T * DAYS).toFixed(1) + ' 일'}`;
  H.acc.textContent = ((st.acc * AU_M) / (YR_S * YR_S) * 1000).toFixed(o.a > 5 ? 3 : 2);
  const deg = ((st.theta * 180) / Math.PI + 360) % 360;
  H.th.textContent = `θ = ${deg.toFixed(0)}°`;
  // 작은 궤도 그림의 점
  const sc = 38 / o.a, X = st.x * sc, Yp = -st.y * sc;
  H.dot.setAttribute('cx', (X + o.a * o.e * sc).toFixed(2)); H.dot.setAttribute('cy', Yp.toFixed(2));
  H.slow.hidden = S.slowNow > 0.999;
  if (!H.slow.hidden) H.slow.textContent = `근일점 슬로 모션 ×${S.slowNow < 0.1 ? S.slowNow.toFixed(3) : S.slowNow.toFixed(2)}`;
  const hs = $('hS'); if (hs) hs.textContent = `${Math.floor((st.tm / o.T) * NSEC) + 1} / ${NSEC} 구간`;
  drawGraphMarker(); drawHodo();
  if (now - lastLive > 250 && !document.body.classList.contains('no-theory')) { lastLive = now; renderLive($('live'), st, o, S.sys); }
}
function drawDial() {
  const o = S.o, sc = 38 / o.a, el = $('dial');
  el.querySelector('#dEll').setAttribute('rx', (o.a * sc).toFixed(2)); el.querySelector('#dEll').setAttribute('ry', (o.b * sc).toFixed(2));
  el.querySelector('#dEll').setAttribute('cx', 0);
  el.querySelector('#dSun').setAttribute('cx', (o.a * o.e * sc).toFixed(2));
  el.querySelector('#dF2').setAttribute('cx', (-o.a * o.e * sc).toFixed(2));
}

/* ---------- 매 프레임 ---------- */
const clock = new THREE.Clock();
const qCur = new THREE.Quaternion(), qTgt = new THREE.Quaternion(), qLook = new THREE.Quaternion();
const mL = new THREE.Matrix4(), eLook = new THREE.Euler(0, 0, 0, 'YXZ');
const eyeOff = new THREE.Vector3(), tgtOff = new THREE.Vector3(), vE = new THREE.Vector3(), vT = new THREE.Vector3(), vUp = new THREE.Vector3(0, 1, 0);
let tour = null;
function camGoal(p, vh, rh) {
  const n = [0, 1, 0];
  switch (S.frame) {
    case 'cockpit': return [v3.add(n, v3.mul(vh, 0.0)), v3.add(v3.mul(vh, 30), v3.mul(n, -0.6))];
    case 'sun': return [v3.add(v3.mul(n, 1.4), v3.mul(rh, 1.2)), v3.mul(p, -1)];
    case 'high': { const D = v3.len(p); return [v3.add(v3.add(v3.mul(vh, -4), v3.mul(rh, 0.45 * D + 12)), v3.mul(n, 1.0 * D + 22)), v3.mul(p, -0.28)]; }
    default: return [v3.add(v3.mul(vh, -12), v3.mul(n, 3.6)), v3.mul(vh, 6)];   // chase
  }
}
function frame() {
  requestAnimationFrame(frame);
  const dtReal = Math.min(clock.getDelta(), 0.05), now = performance.now();
  if (!S.o) return;
  // 슬로 모션: 혜성처럼 근일점을 순식간에 지나는 궤도에서만 (화면의 시간 흐름만 늦춘다, 물리는 그대로)
  const r0 = state(S.o, S.t).r;
  S.slowNow = S.slowmo ? Math.min(1, Math.max(0.004, 4 * Math.pow(r0 / S.o.a, 1.5))) : 1;
  if (!S.paused) S.t += dtReal * S.timeScale * S.rate * S.slowNow;
  const st = S.st = state(S.o, S.t), U = S.U;
  const p = v3.mul(st.p, U), vh = v3.norm(st.vel), rh = v3.norm(st.p);
  rider.position.set(...p);
  rider.rotation.y += dtReal * 0.6;
  // 카메라: 위치·시선의 '상대 위치'를 부드럽게 바꾼다 (천체를 따라가되 틀을 바꿀 때 튀지 않게)
  const [eo, to] = camGoal(p, vh, rh);
  const k = S.snap ? 1 : 1 - Math.exp(-dtReal / 0.35);
  eyeOff.lerp(vE.set(...eo), k); tgtOff.lerp(vT.set(...to), k);
  const eye = new THREE.Vector3(...p).add(eyeOff), tgt = new THREE.Vector3(...p).add(tgtOff);
  camera.position.copy(eye);
  mL.lookAt(eye, tgt, vUp); qTgt.setFromRotationMatrix(mL);
  if (S.snap) { qCur.copy(qTgt); S.snap = false; } else qCur.slerp(qTgt, 1 - Math.exp(-dtReal / 0.08));
  if (!S.look.drag && now - S.look.last > 1600) { const kk = 1 - Math.exp(-dtReal / 0.5); S.look.yaw -= S.look.yaw * kk; S.look.pitch -= S.look.pitch * kk; }
  eLook.set(S.look.pitch, S.look.yaw, 0); qLook.setFromEuler(eLook);
  camera.quaternion.copy(qCur).multiply(qLook);
  // 화살표: 속도(궤도에 접함)와 태양이 끄는 힘(태양 쪽)
  const vRef = S.sys ? Math.max(...S.sys.map((q) => q.vp)) : S.o.vp, rRef = S.sys ? Math.min(...S.sys.map((q) => q.rp)) : S.o.rp;
  vArrow.position.set(...p); aim(vArrow, vh); vArrow.setLen(Math.max(0.35, 8 * (st.v / vRef)));
  fArrow.position.set(...p); aim(fArrow, v3.mul(rh, -1)); fArrow.setLen(Math.max(0.3, Math.min(st.r * U * 0.85, 7 * (rRef / st.r) ** 2)));
  const onBoard = S.frame === 'cockpit' || S.frame === 'sun';   // 천체 위에 탄 시점: 천체와 화살표는 감춘다 (계기판·작은 창으로 본다)
  vArrow.visible = !!S.show.vel && !onBoard; fArrow.visible = !!S.show.force && !onBoard;
  rider.children.forEach((c) => { if (c !== riderRing) c.visible = !onBoard && (c.name !== 'pl' || !!S.show.labels); });
  riderRing.visible = S.frame === 'high';
  // r, r′ 선분
  if (S.show.strings && strR) {
    const F2 = v3.mul(emptyFocus(S.o), U), lift = [0, 0.05, 0];
    strGeoR.setPositions([...lift, ...v3.add(p, lift)]); strGeoR2.setPositions([...v3.add(F2, lift), ...v3.add(p, lift)]);
    const lr = orbitGroup.getObjectByName('labR'), lr2 = orbitGroup.getObjectByName('labR2');
    lr.position.set(...v3.add(v3.mul(p, 0.5), [0, 0.9, 0])); lr2.position.set(...v3.add(v3.mul(v3.add(p, F2), 0.5), [0, 0.9, 0]));
  }
  // 부채꼴: 지금 구간과 그 안에서 지나간 부분
  if (sectorMesh) {
    const su = sectorMesh.material.uniforms, ud = sectorMesh.userData, cur = Math.floor((st.tm / S.o.T) * NSEC) % NSEC;
    if (ud.cur !== undefined && ud.cur !== cur) { su.uPrev.value = ud.cur; ud.fade0 = now; }   // 구간이 바뀌면 끝난 구간을 0.9초 동안 옅게 만든다
    ud.cur = cur; su.uCur.value = cur;
    su.uFade.value = ud.fade0 ? Math.max(0, 1 - (now - ud.fade0) / 900) : 0;
    su.uDir.value.set(st.p[0], st.p[2]).normalize();
  }
  // 행성계의 다른 행성
  for (const ot of others) { const s2 = state(ot.o, S.t); ot.mesh.position.set(...v3.mul(s2.p, U)); }
  // 혜성 꼬리
  if (tail.parent) {
    tail.visible = !onBoard;
    const L = Math.min(40, 9 / Math.max(0.3, st.r) * (U / 3.37) * 0.9);
    tail.position.set(...p); aim(tail, rh); tail.scale.set(Math.max(0.4, L * 0.12), L, Math.max(0.4, L * 0.12));
    tailMat.uniforms.uA.value = Math.min(1, 2.5 / st.r); coma.scale.setScalar(1.2 + Math.min(4, 3 / st.r));
  }
  // 카메라 가까이 온 표시는 옅게
  for (const mk of marks) { const op = Math.min(1, Math.max(0, (camera.position.distanceTo(mk.position) - 4) / 8)); mk.material.opacity = op; mk.material.visible = op > 0.01; }
  // 배경
  grid.material.uniforms.uCam.value.copy(camera.position);
  dust.material.uniforms.uCam.value.copy(camera.position); dust.material.uniforms.uPR.value = renderer.getPixelRatio();
  sky.position.copy(camera.position);
  sky.material.uniforms.uTime.value = sunMat.uniforms.uTime.value = now / 1000;
  renderer.render(scene, camera);
  if (ov) ov.update(S);
  hud(now);
  if (tour) tour.tick();
}

/* ---------- 설정 UI ---------- */
function setFrame(f) { S.frame = f; document.querySelectorAll('#frameSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.frame === f)); }
function setSlowmo(on) { S.slowmo = !!on; const cb = $('slowIn'); if (cb) cb.checked = S.slowmo; }
function applyShow() {
  if (!orbitGroup) return;
  for (const name of ['orbit', 'foci', 'labels', 'sectors', 'strings']) orbitGroup.children.filter((c) => c.name === name).forEach((c) => { c.visible = !!S.show[name]; });
  orbitGroup.children.filter((c) => c.name === 'orbitOther').forEach((c) => { c.visible = !!S.show.orbit; });
  if (S.sys) orbitGroup.children.filter((c) => c.name === 'orbit').forEach((c) => { c.visible = !!S.show.orbit; });
  orbitGroup.traverse((o) => { if (o.name === 'pl') o.visible = !!S.show.labels; });
  if (sectorMesh) sectorMesh.material.uniforms.uOp.value = S.show.sectors >= 1 ? 1 : 0.45;
  grid.visible = !!S.show.grid; dust.visible = !!S.show.dust;
}
function setShow(key, on) {
  S.show[key] = on === true ? 1 : on === false ? 0 : +on;
  const cb = document.querySelector(`#toggles input[data-show="${key}"]`); if (cb) cb.checked = !!S.show[key];
  applyShow();
}
function setQuality(q) { S.quality = q; document.querySelectorAll('#qualSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.q === q)); resize(); }
function highlight(id) {
  document.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
  if (!id) return;
  const el = id === 'graph' ? document.querySelector('.graph') : id === 'hodo' ? $('hodoWrap') : $(id);
  if (el) (el.closest('.g') || el).classList.add('hl');
}
const app = {
  get voiceOn() { return S.voiceOn; },
  highlight,
  applyScene(sc, partial) {
    if (sc.frame) setFrame(sc.frame);
    if (sc.show) for (const [k, v] of Object.entries(sc.show)) setShow(k, v);
    if (sc.timeScale) setTimeScale(sc.timeScale);
    if (sc.hodo != null) document.body.classList.toggle('no-hodo', !sc.hodo);
    if (sc.rider != null && sc.rider !== S.rider) { S.rider = sc.rider; if (S.orbitId === 'system') changeOrbit('system', { restart: false }); }
    if (sc.orbit && sc.orbit !== S.orbitId) changeOrbit(sc.orbit, { u: sc.u });
    else if (sc.restart && !partial) { S.t = (sc.u || 0) * S.o.T; S.snap = true; }
    if (sc.slowmo != null) setSlowmo(sc.slowmo);
    if (sc.theory) { if (document.body.classList.contains('no-theory') && innerWidth > 980) toggleTheory(true); focusSection(sc.theory); }
    if (!partial) highlight(sc.hl || null);
  },
};
function setTimeScale(v) { S.timeScale = v; $('timeScale').value = v; $('timeOut').textContent = `${(+v).toFixed(2)}×`; }
function toggleTheory(on) {
  const show = on ?? document.body.classList.contains('no-theory');
  document.body.classList.toggle('no-theory', !show); $('btnTheory').setAttribute('aria-pressed', show);
  placeCaption();
}
function placeCaption() {
  const cap = $('caption'), dock = !document.body.classList.contains('no-theory') && innerWidth > 980;
  if (dock && cap.parentElement !== $('theory')) $('theory').insertBefore(cap, $('live'));
  if (!dock && cap.parentElement !== document.body) document.body.appendChild(cap);
  cap.classList.toggle('docked', dock);
}
addEventListener('resize', placeCaption);

function initUI() {
  $('orbitChips').innerHTML = ORBITS.map((d, i) => `<button class="chip" data-id="${d.id}" title="${d.note}"><kbd>${i + 1}</kbd>${d.name}</button>`).join('');
  $('orbitChips').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) changeOrbit(b.dataset.id); });
  $('frameSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-frame]'); if (b) setFrame(b.dataset.frame); });
  $('qualSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) setQuality(b.dataset.q); });
  $('riderSeg').innerHTML = PLANETS.map((p, i) => `<button data-r="${i}">${p.name}</button>`).join('');
  $('riderSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; S.rider = +b.dataset.r; markRider(); setOrbit('system', { restart: false }); });
  const custom = () => { S.custom = { a: +$('aIn').value, e: +$('eIn').value }; $('eOut').textContent = S.custom.e.toFixed(3); $('aOut').textContent = `${S.custom.a.toFixed(2)} AU`; };
  $('eIn').addEventListener('input', custom); $('aIn').addEventListener('input', custom);
  $('eIn').addEventListener('change', () => setOrbit('custom', { restart: false, keepSlow: false }));
  $('aIn').addEventListener('change', () => setOrbit('custom', { restart: false, keepSlow: true }));
  $('slowIn').addEventListener('change', (e) => setSlowmo(e.target.checked));
  $('timeScale').addEventListener('input', (e) => setTimeScale(+e.target.value));
  $('toggles').addEventListener('change', (e) => { const k = e.target.dataset.show; if (k) setShow(k, e.target.checked); });
  $('btnSet').addEventListener('click', () => { const s = $('settings'); s.hidden = !s.hidden; $('btnSet').setAttribute('aria-expanded', !s.hidden); });
  $('btnTheory').addEventListener('click', () => toggleTheory());
  $('thClose').addEventListener('click', () => toggleTheory(false));
  $('btnVoice').addEventListener('click', () => { S.voiceOn = !S.voiceOn; $('btnVoice').setAttribute('aria-pressed', S.voiceOn); $('btnVoice').textContent = S.voiceOn ? '🔊 음성' : '🔇 음성'; tour.setVoice(S.voiceOn); });
  $('btnTour').addEventListener('click', () => (tour.on ? tour.stop() : tour.start(0)));
  $('swap').addEventListener('click', () => document.body.classList.toggle('swap'));
  addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    const k = e.key;
    if (k === ' ') { S.paused = !S.paused; e.preventDefault(); }
    else if (k === 'ArrowUp') { setTimeScale(Math.min(4, S.timeScale * 1.25)); e.preventDefault(); }
    else if (k === 'ArrowDown') { setTimeScale(Math.max(0.1, S.timeScale / 1.25)); e.preventDefault(); }
    else if (/^[1-6]$/.test(k)) changeOrbit(ORBITS[+k - 1].id);
    else if (k === 'f' || k === 'F') { const fr = ['chase', 'cockpit', 'sun', 'high']; setFrame(fr[(fr.indexOf(S.frame) + 1) % fr.length]); }
    else if (k === 'v' || k === 'V') document.body.classList.toggle('swap');
    else if (k === 't' || k === 'T') toggleTheory();
    else if (k === 'r' || k === 'R') { S.t = 0; S.snap = true; }
    else if (k === 'Escape') { $('settings').hidden = true; }
  });
  if (innerWidth <= 1100) toggleTheory(false); else placeCaption();
}
function markRider() { document.querySelectorAll('#riderSeg button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.r === S.rider)); }

/* ---------- 시작 ---------- */
async function boot() {
  initUI();
  setFrame(S.frame); setQuality(S.quality); markRider();
  buildTheory($('thBody'));
  try { ov = new Overview($('ov')); } catch (e) { console.error(e); $('ovWrap').hidden = true; }
  const p = new URLSearchParams(location.search);   // 확인용: ?free=1 ?orbit=halley ?u=0.5 ?frame=high ?step=3 ?mute=1 ?pause=1 ?show=foci,strings ?e=0.8
  if (p.get('e')) { S.custom = { a: +(p.get('a') || 1), e: +p.get('e') }; $('eIn').value = S.custom.e; $('aIn').value = S.custom.a; }
  setOrbit(p.get('orbit') || (p.get('e') ? 'custom' : 'ellipse'), { u: p.get('u') ? +p.get('u') : 0 });
  resize();
  frame();
  const steps = await (await fetch('js/narration.json')).json();
  tour = new Tour(app, steps);
  $('loading').textContent = '준비되었습니다. 소리를 켜고 시작하세요.';
  $('startTour').disabled = $('startFree').disabled = false;
  $('startTour').onclick = () => { $('intro').classList.add('gone'); tour.start(0); };
  $('startFree').onclick = () => { $('intro').classList.add('gone'); };
  if (p.get('frame')) setFrame(p.get('frame'));
  if (p.get('show')) p.get('show').split(',').forEach((k) => setShow(k, 1));
  if (p.get('hide')) p.get('hide').split(',').forEach((k) => setShow(k, 0));
  if (p.get('pause')) S.paused = true;
  if (p.get('swap')) document.body.classList.add('swap');
  if (p.get('free') || p.get('step')) $('intro').classList.add('gone');
  if (p.get('step')) { S.voiceOn = !p.get('mute'); tour.start(+p.get('step')); if (p.get('mute')) tour.setVoice(false); }
}
$('startTour').disabled = $('startFree').disabled = true;
boot().catch((e) => { console.error(e); const ld = $('loading'); ld.textContent = '3D 엔진을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고침해 주세요.'; ld.classList.add('err'); });
window.__kep = { S, state };
