// 해설 투어: 단계마다 장면 설정 + Azure 음성(audio/stepNN.mp3) + 자막
// 장면 설정 키: orbit, u(주기 대비 시작 위치), frame, show{...}, hodo, slowmo, timeScale, rider, theory(섹션 id), hl(강조), restart, at[{u, set}]
const BASE = { orbit: 1, sectors: 0, foci: 0, strings: 0, vel: 1, force: 1, labels: 1 };
export const SCENES = [
  { orbit: 'ellipse', u: 0.42, frame: 'chase', show: { ...BASE }, hodo: 0, timeScale: 1, theory: 'sec-intro', restart: true },
  { orbit: 'ellipse', frame: 'high', show: { ...BASE, foci: 1 }, hodo: 0, theory: 'sec-1', at: [{ u: 0.7, set: { frame: 'chase' } }] },
  { orbit: 'ellipse', frame: 'high', show: { ...BASE, foci: 1, strings: 1 }, hodo: 0, theory: 'sec-1', hl: 'hSum' },
  { orbit: 'ellipse', frame: 'sun', show: { ...BASE, foci: 1, vel: 0, force: 0 }, hodo: 0, theory: 'sec-1', hl: 'hR', restart: true, u: 0.3 },
  { orbit: 'ellipse', frame: 'high', show: { ...BASE, sectors: 1 }, hodo: 0, theory: 'sec-2', hl: 'hA' },
  { orbit: 'ellipse', frame: 'chase', show: { ...BASE, sectors: 0.5 }, hodo: 0, theory: 'sec-L', hl: 'hAcc' },
  { orbit: 'ellipse', frame: 'chase', show: { ...BASE, sectors: 0.5 }, hodo: 0, theory: 'sec-v', hl: 'graph', restart: true, u: 0.35 },
  { orbit: 'ellipse', frame: 'high', show: { ...BASE }, hodo: 1, theory: 'sec-hodo', hl: 'hodo' },
  { orbit: 'halley', u: 0.45, frame: 'chase', show: { ...BASE }, hodo: 1, slowmo: true, theory: 'sec-energy', hl: 'hV', restart: true },
  { orbit: 'system', u: 0, frame: 'high', rider: 2, show: { ...BASE }, hodo: 0, theory: 'sec-3', hl: 'graph', restart: true },
  { orbit: 'ellipse', u: 0.5, frame: 'chase', show: { ...BASE, foci: 1 }, hodo: 1, theory: 'sec-newton', restart: true },
  { orbit: 'ellipse', frame: 'chase', show: { ...BASE, sectors: 1 }, hodo: 1, theory: 'sec-keq' },
];

export class Tour {
  constructor(app, steps) {
    this.app = app; this.steps = steps; this.i = -1; this.on = false; this.paused = false;
    this.audio = new Audio(); this.audio.preload = 'auto';
    this.timer = 0; this.fired = new Set(); this.fakeStart = 0; this.fakeDur = 0;
    this.audio.addEventListener('ended', () => this.ended());
    this.audio.addEventListener('error', () => { if (this.on) this.fake(); });
    const $ = (id) => document.getElementById(id);
    this.el = { box: $('caption'), title: $('capTitle'), text: $('capText'), dots: $('capDots'), play: $('capPlay'), auto: $('capAuto') };
    this.el.dots.innerHTML = steps.map((s, k) => `<i data-k="${k}" title="${k + 1}. ${s.title}"></i>`).join('');
    this.el.dots.addEventListener('click', (e) => { const k = e.target.dataset.k; if (k != null) this.go(+k); });
    $('capPrev').onclick = () => this.go(Math.max(0, this.i - 1));
    $('capNext').onclick = () => this.go(Math.min(steps.length - 1, this.i + 1));
    $('capPlay').onclick = () => this.togglePause();
    $('capClose').onclick = () => this.stop();
  }
  start(k = 0) { this.on = true; this.el.box.hidden = false; document.getElementById('btnTour').classList.add('on'); this.go(k); }
  stop() {
    this.on = false; this.audio.pause(); clearTimeout(this.timer); this.el.box.hidden = true;
    document.getElementById('btnTour').classList.remove('on'); this.app.highlight(null);
    this.app.applyScene({ hodo: 1, show: { vel: 1, force: 1, sectors: 1 } }, true);
  }
  dur() { const s = this.steps[this.i]; return Math.max(6, (s.say || s.text).length * 0.115) * 1000; }
  go(k) {
    clearTimeout(this.timer); this.i = k; this.fired.clear(); this.paused = false; this.el.play.textContent = '⏸ 멈춤';
    const st = this.steps[k], sc = SCENES[k] || {};
    this.el.title.textContent = `${k + 1}. ${st.title}`; this.el.text.textContent = st.text;
    [...this.el.dots.children].forEach((d, j) => { d.className = j === k ? 'on' : j < k ? 'done' : ''; });
    this.app.applyScene({ slowmo: false, ...sc });
    this.audio.pause(); this.useFake = false;
    if (this.app.voiceOn) {
      this.audio.src = `audio/step${String(k).padStart(2, '0')}.mp3`;
      this.audio.currentTime = 0;
      this.audio.play().catch(() => this.fake());
    } else this.fake();
  }
  fake() { this.audio.pause(); this.fakeStart = performance.now(); this.fakeDur = this.dur(); this.useFake = true; }
  progress() {
    if (!this.on) return 0;
    if (this.useFake) return Math.min(1, (performance.now() - this.fakeStart) / this.fakeDur);
    return this.audio.duration ? this.audio.currentTime / this.audio.duration : 0;
  }
  tick() {
    if (!this.on || this.paused) return;
    const u = this.progress(), sc = SCENES[this.i] || {};
    (sc.at || []).forEach((a, j) => { if (u >= a.u && !this.fired.has(j)) { this.fired.add(j); this.app.applyScene(a.set, true); } });
    if (this.useFake && u >= 1) { this.useFake = false; this.ended(); }
  }
  ended() {
    if (!this.on) return;
    if (this.el.auto.checked && this.i < this.steps.length - 1) this.timer = setTimeout(() => this.go(this.i + 1), 1600);
  }
  togglePause() {
    this.paused = !this.paused; this.el.play.textContent = this.paused ? '▶ 이어서' : '⏸ 멈춤';
    if (this.useFake) { if (this.paused) this.fakeLeft = this.fakeDur - (performance.now() - this.fakeStart); else this.fakeStart = performance.now() - (this.fakeDur - this.fakeLeft); }
    else if (this.paused) this.audio.pause(); else this.audio.play().catch(() => {});
    clearTimeout(this.timer);
  }
  setVoice(on) {
    if (!this.on) return;
    if (!on) { const u = this.progress(); this.audio.pause(); this.useFake = true; this.fakeDur = this.dur(); this.fakeStart = performance.now() - u * this.fakeDur; }
    else this.go(this.i);
  }
}
