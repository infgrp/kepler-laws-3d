// 관찰자 시점 (Babylon.js): 궤도면을 비스듬히 내려다보며 타원, 두 초점, 같은 시간 부채꼴, 천체와 속도를 보여 준다.
import { state, emptyFocus, centerOf, toWorld } from './orbits.js';

const NSEC = 12;
const HEX = { V: '#4fa3ff', F: '#ff5c6c', A: '#3ee08f', A2: '#38a0f0', R: '#ffc94d', P: '#b98cff', SUN: '#ffb347' };

export class Overview {
  constructor(canvas) {
    const B = window.BABYLON;
    this.B = B;
    this.engine = new B.Engine(canvas, true, { stencil: true }, true);
    this.engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
    const scene = this.scene = new B.Scene(this.engine);
    scene.useRightHandedSystem = true;
    scene.clearColor = new B.Color4(0.02, 0.025, 0.075, 1);
    const cam = this.cam = new B.ArcRotateCamera('cam', -Math.PI / 2, 0.62, 200, B.Vector3.Zero(), scene);
    cam.attachControl(canvas, true);
    cam.wheelPrecision = 4; cam.lowerRadiusLimit = 20; cam.upperRadiusLimit = 900; cam.minZ = 0.5; cam.panningSensibility = 40;
    cam.useAutoRotationBehavior = true;
    cam.autoRotationBehavior.idleRotationSpeed = 0.06; cam.autoRotationBehavior.idleRotationWaitTime = 5000;
    new B.HemisphericLight('h', new B.Vector3(0, 1, 0), scene).intensity = 0.6;
    this.glow = new B.GlowLayer('glow', scene, { blurKernelSize: 48 }); this.glow.intensity = 0.8;
    // 별
    const stars = new B.PointsCloudSystem('stars', 1, scene);
    stars.addPoints(1400, (p) => { const u = Math.random() * 2 - 1, th = Math.random() * 6.283, s = Math.sqrt(1 - u * u); p.position = new B.Vector3(1500 * s * Math.cos(th), 1500 * u, 1500 * s * Math.sin(th)); const c = 0.5 + Math.random() * 0.5; p.color = new B.Color4(c, c, c * 1.05, 1); });
    stars.buildMeshAsync().then((m) => { m.material.pointSize = 1.6; m.material.disableLighting = true; m.material.emissiveColor = new B.Color3(1, 1, 1); this.glow.addExcludedMesh(m); });
    this.mat = (hex, a = 1) => { const m = new B.StandardMaterial('m', scene); const c = B.Color3.FromHexString(hex); m.diffuseColor = B.Color3.Black(); m.emissiveColor = c; m.disableLighting = true; m.specularColor = B.Color3.Black(); m.alpha = a; m.backFaceCulling = false; return m; };
    this.sun = B.MeshBuilder.CreateSphere('sun', { diameter: 1, segments: 24 }, scene); this.sun.material = this.mat(HEX.SUN);
    this.body = B.MeshBuilder.CreateSphere('body', { diameter: 1, segments: 16 }, scene); this.body.material = this.mat('#ffffff');
    this.vLine = B.MeshBuilder.CreateLines('v', { points: [B.Vector3.Zero(), B.Vector3.One()], updatable: true }, scene); this.vLine.color = B.Color3.FromHexString(HEX.V);
    this.rLine = B.MeshBuilder.CreateLines('r', { points: [B.Vector3.Zero(), B.Vector3.One()], updatable: true }, scene); this.rLine.color = B.Color3.FromHexString(HEX.R);
    this.r2Line = B.MeshBuilder.CreateLines('r2', { points: [B.Vector3.Zero(), B.Vector3.One()], updatable: true }, scene); this.r2Line.color = B.Color3.FromHexString(HEX.P);
    this.items = []; this.others = []; this.curK = -1; this.cur = null;
    this.engine.runRenderLoop(() => { if (this.S) scene.render(); });
    new ResizeObserver(() => this.engine.resize()).observe(canvas);
  }

  v(p) { return new this.B.Vector3(p[0], p[1], p[2]); }
  line(pts, hex, alpha = 1) { const l = this.B.MeshBuilder.CreateLines('l', { points: pts.map((p) => this.v(p)) }, this.scene); l.color = this.B.Color3.FromHexString(hex); l.alpha = alpha; this.glow.addExcludedMesh(l); this.items.push(l); return l; }
  ellipse(o, U, hex, alpha) { const pts = []; for (let j = 0; j <= 360; j++) { const E = (j / 360) * Math.PI * 2; pts.push(toWorld(o, o.a * (Math.cos(E) - o.e), o.b * Math.sin(E)).map((x) => x * U)); } return this.line(pts, hex, alpha); }
  sector(o, U, k0, k1, hex, alpha) {
    const B = this.B, pos = [0, 0, 0], idx = [], m = 40 * (k1 - k0);
    for (let i = 0; i <= m; i++) { const p = state(o, ((k0 + (i / m) * (k1 - k0)) / NSEC) * o.T).p; pos.push(p[0] * U, 0, p[2] * U); if (i) idx.push(0, i, i + 1); }
    const mesh = new B.Mesh('sec', this.scene), vd = new B.VertexData(); vd.positions = pos; vd.indices = idx; vd.applyToMesh(mesh);
    mesh.material = this.mat(hex, alpha); this.glow.addExcludedMesh(mesh); return mesh;
  }

  setOrbit(S) {
    const B = this.B;
    this.items.forEach((m) => m.dispose()); this.items = []; this.others.forEach((m) => m.dispose()); this.others = [];
    if (this.cur) { this.cur.dispose(); this.cur = null; } this.curK = -1;
    this.S = S;
    const o = S.o, U = S.U;
    // 동심원 격자
    const ra = S.sys ? Math.max(...S.sys.map((p) => p.ra)) : o.ra, Rg = ra * U * 1.25, step = S.sys ? 8 : 20;
    for (let r = step; r <= Rg; r += step) { const pts = []; for (let j = 0; j <= 96; j++) { const t = (j / 96) * Math.PI * 2; pts.push([r * Math.cos(t), 0, r * Math.sin(t)]); } this.line(pts, '#5a6ad0', 0.18); }
    for (let k = 0; k < 12; k++) { const t = (k / 12) * Math.PI * 2; this.line([[0, 0, 0], [Rg * Math.cos(t), 0, Rg * Math.sin(t)]], '#5a6ad0', 0.1); }
    const sunR = S.sys ? 2.2 : Math.min(3.2, 0.33 * o.rp * U);
    this.sun.scaling.setAll(sunR * 2.2);
    this.body.scaling.setAll(S.sys ? 2.2 : 2.6);
    if (S.sys) {
      const cols = ['#bab3aa', '#f1d29a', '#5fa8ff', '#ff7a4d'];
      S.sys.forEach((p, i) => {
        this.ellipse(p, U, cols[i], i === S.rider ? 0.95 : 0.55);
        if (i !== S.rider) { const m = B.MeshBuilder.CreateSphere('pl', { diameter: 2, segments: 12 }, this.scene); m.material = this.mat(cols[i]); m.orbit = p; this.others.push(m); }
      });
    } else this.ellipse(o, U, '#d9d2ff', 0.95);
    // 두 초점·축
    const F2 = emptyFocus(o).map((x) => x * U), C = centerOf(o).map((x) => x * U);
    this.foci = [this.line([toWorld(o, o.rp, 0).map((x) => x * U), toWorld(o, -o.ra, 0).map((x) => x * U)], HEX.P, 0.6)];
    const f2 = B.MeshBuilder.CreatePolyhedron('f2', { type: 1, size: 1.4 }, this.scene); f2.position = this.v(F2); f2.material = this.mat(HEX.P); this.items.push(f2); this.foci.push(f2);
    const c0 = B.MeshBuilder.CreateSphere('c', { diameter: 0.9 }, this.scene); c0.position = this.v(C); c0.material = this.mat('#8d88b8'); this.items.push(c0); this.foci.push(c0);
    // 부채꼴 (짝수 / 홀수 구간 색 번갈아)
    this.secs = [];
    for (let k = 0; k < NSEC; k++) { const s = this.sector(o, U, k, k + 1, k % 2 ? HEX.A2 : HEX.A, 0.16); this.items.push(s); this.secs.push(s); }
    // 카메라
    this.cam.setTarget(this.v(S.sys ? [0, 0, 0] : C));
    this.cam.radius = ra * U * 2.6;
  }

  update(S) {
    if (!this.S) return;
    const B = this.B, st = S.st, U = S.U, P = this.v(st.p.map((x) => x * U));
    this.body.position.copyFrom(P);
    const vh = st.vel.map((x) => x / st.v), vRef = S.sys ? Math.max(...S.sys.map((q) => q.vp)) : S.o.vp;
    const tip = P.add(this.v(vh.map((x) => x * 26 * (st.v / vRef))));
    this.vLine = B.MeshBuilder.CreateLines('v', { points: [P, tip], instance: this.vLine });
    this.vLine.setEnabled(!!S.show.vel);
    const strings = !!S.show.strings;
    this.rLine.setEnabled(strings); this.r2Line.setEnabled(strings);
    if (strings) {
      this.rLine = B.MeshBuilder.CreateLines('r', { points: [B.Vector3.Zero(), P], instance: this.rLine });
      this.r2Line = B.MeshBuilder.CreateLines('r2', { points: [this.v(emptyFocus(S.o).map((x) => x * U)), P], instance: this.r2Line });
    }
    (this.foci || []).forEach((m) => m.setEnabled(!!S.show.foci));
    const secOn = !!S.show.sectors;
    (this.secs || []).forEach((m) => m.setEnabled(secOn));
    const k = Math.floor((st.tm / S.o.T) * NSEC);
    if (k !== this.curK) { if (this.cur) this.cur.dispose(); this.curK = k; this.cur = this.sector(S.o, U, k, k + 1, k % 2 ? HEX.A2 : HEX.A, 0.5); }
    if (this.cur) this.cur.setEnabled(secOn);
    for (const m of this.others) { const p = state(m.orbit, S.t).p; m.position.set(p[0] * U, 0, p[2] * U); }
  }
}
