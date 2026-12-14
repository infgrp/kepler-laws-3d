// 이론 패널: KaTeX 로 케플러의 세 법칙과 그 유도를 쓰고, 지금 지점의 값을 실시간으로 보여 준다.
import { GM, KMS } from './orbits.js';

const cV = '\\color{#4fa3ff}', cF = '\\color{#ff5c6c}', cA = '\\color{#3ee08f}', cR = '\\color{#ffc94d}', cP = '\\color{#b98cff}';
const VV = `{${cV}\\mathbf v}`, RR = `{${cR}\\mathbf r}`, r = `{${cR}r}`, r2 = `{${cP}r'}`, FF = `{${cF}\\mathbf F}`, AA = `{${cA}A}`;

export const SECTIONS = [
  {
    id: 'sec-intro', title: '케플러의 세 법칙',
    html: `<p>케플러는 티코 브라헤가 20년 넘게 맨눈으로 잰 화성의 위치 기록을 붙들고 씨름한 끝에, 행성의 움직임을 세 문장으로 정리했습니다(1609년, 1619년).</p>
      <div class="box"><p><b>제1법칙(타원 궤도)</b> 행성은 태양을 한 초점으로 하는 타원 궤도를 돈다.</p>
      <p><b>제2법칙(면적 속도 일정)</b> 태양과 행성을 잇는 선분은 같은 시간 동안 같은 넓이를 쓸고 지나간다.</p>
      <p><b>제3법칙(조화의 법칙)</b> 공전 주기의 제곱은 궤도 긴반지름의 세제곱에 비례한다.</p></div>
      <p>약 70년 뒤 뉴턴은 이 세 법칙이 모두 <b class="cF">거리의 제곱에 반비례하는 만유인력</b> 하나에서 나온다는 것을 보였습니다. 아래에서 그 과정을 차례로 따라갑니다.</p>`,
  },
  {
    id: 'sec-1', title: '제1법칙: 타원과 두 초점',
    html: `<p>두 점 \\(F,\\,F'\\)(초점)까지의 거리의 합이 일정한 점들의 모임이 타원입니다.</p>
      <div class="box">$$${r}+${r2}=2a$$</div>
      <p>\\(a\\)는 긴반지름, \\(b\\)는 짧은반지름, 중심에서 초점까지의 거리는 \\(c\\)입니다. 이심률 \\(e=c/a\\)는 타원이 원에서 얼마나 찌그러졌는지를 나타냅니다(\\(0\\le e<1\\)).</p>
      $$c=ae,\\qquad b=a\\sqrt{1-e^{2}}$$
      <p>태양 \\(F\\)를 원점으로 하고 근일점 방향에서 잰 각 \\(\\theta\\)(참이각)를 쓰면 궤도는 극방정식</p>
      <div class="box">$$${r}=\\frac{a(1-e^{2})}{1+e\\cos\\theta}$$</div>
      <p>으로 쓸 수 있습니다. \\(\\theta=0\\)인 <b>근일점</b>에서 \\(${r}=a(1-e)\\)로 가장 가깝고, \\(\\theta=\\pi\\)인 <b>원일점</b>에서 \\(${r}=a(1+e)\\)로 가장 멉니다.</p>
      <p class="note">다른 초점 \\(F'\\)에는 아무것도 없습니다. 그래도 \\(${r}+${r2}\\)는 궤도 어디서나 \\(2a\\)입니다. 계기판의 \\(r+r'\\) 칸을 보세요.</p>`,
  },
  {
    id: 'sec-2', title: '제2법칙: 같은 시간, 같은 넓이',
    html: `<p>짧은 시간 \\(dt\\) 동안 위치각이 \\(d\\theta\\)만큼 바뀌면, 태양–행성 선분은 밑변 \\(r\\), 높이 \\(r\\,d\\theta\\)인 가는 삼각형을 쓸고 지나갑니다.</p>
      $$d${AA}=\\tfrac12\\,${r}^{2}\\,d\\theta$$
      <div class="box">$$\\frac{d${AA}}{dt}=\\frac12\\,${r}^{2}\\,\\frac{d\\theta}{dt}=\\frac12\\left\\lVert ${RR}\\times${VV}\\right\\rVert=\\text{일정}$$</div>
      <p>화면의 부채꼴은 한 주기를 12등분한 같은 시간 동안 쓸고 간 영역입니다. 태양 가까이에서는 짧고 넓게, 멀리서는 길고 좁게 생겼지만 넓이는 모두 \\(\\pi ab/12\\)로 같습니다.</p>
      <p class="note">태양 가까이에서는 \\(r\\)이 작으니 같은 넓이를 쓸려면 \\(d\\theta/dt\\)가 커야 합니다. 그래서 근일점 근처에서 빨리 지나갑니다.</p>`,
  },
  {
    id: 'sec-L', title: '왜 면적 속도가 일정한가: 중심력',
    html: `<p>단위 질량당 각운동량 \\(\\mathbf h=${RR}\\times${VV}\\)를 시간으로 미분해 봅시다.</p>
      $$\\frac{d\\mathbf h}{dt}=\\underbrace{${VV}\\times${VV}}_{=\\mathbf 0}+${RR}\\times\\mathbf a$$
      <p>태양이 당기는 힘 \\(${FF}\\)는 언제나 태양 쪽, 곧 \\(-${RR}\\) 방향(<b class="cF">중심력</b>)이므로 \\(\\mathbf a\\parallel${RR}\\)이고 \\(${RR}\\times\\mathbf a=\\mathbf 0\\)입니다.</p>
      <div class="box">$$\\mathbf h=${RR}\\times${VV}=\\text{일정},\\qquad h=\\lVert\\mathbf h\\rVert=2\\,\\frac{d${AA}}{dt}$$</div>
      <p>\\(\\mathbf h\\)의 방향이 일정하므로 궤도는 한 평면 위에 있고, 크기가 일정하므로 면적 속도가 일정합니다. 제2법칙은 힘이 거리에 어떻게 의존하든 <b>중심력이기만 하면</b> 성립합니다.</p>`,
  },
  {
    id: 'sec-v', title: '근일점과 원일점의 속력',
    html: `<p>근일점과 원일점에서는 속도가 \\(${RR}\\)에 수직이므로 \\(h=${r}\\,v\\)입니다.</p>
      $$a(1-e)\\,v_p=a(1+e)\\,v_a\\quad\\Longrightarrow\\quad \\frac{v_p}{v_a}=\\frac{1+e}{1-e}$$
      <p>이심률 0.6인 궤도라면 근일점에서 원일점보다 4배 빠릅니다. 일반적인 지점의 속력은 에너지 보존에서 나오는 <b>활력 방정식</b>(vis-viva)으로 구합니다.</p>
      <div class="box">$$v^{2}=GM\\left(\\frac{2}{${r}}-\\frac{1}{a}\\right)$$</div>
      <p class="note">이 앱의 단위(거리 AU, 시간 년)에서는 \\(GM=4\\pi^{2}\\)입니다. \\(1\\,\\text{AU/년}\\approx4.74\\,\\text{km/s}\\)이므로 지구의 공전 속력은 \\(2\\pi\\,\\text{AU/년}\\approx29.8\\,\\text{km/s}\\)입니다.</p>`,
  },
  {
    id: 'sec-3', title: '제3법칙: 주기와 긴반지름',
    html: `<p>한 바퀴 동안 쓸고 가는 넓이는 타원 전체 \\(\\pi ab\\)이고, 면적 속도는 \\(h/2\\)이므로</p>
      $$T=\\frac{\\pi ab}{h/2}=\\frac{2\\pi ab}{h}$$
      <p>입니다. 아래 유도에서 \\(h^{2}=GM\\,a(1-e^{2})=GM\\,b^{2}/a\\)를 얻으므로</p>
      <div class="box">$$T^{2}=\\frac{4\\pi^{2}a^{2}b^{2}}{GM\\,b^{2}/a}=\\frac{4\\pi^{2}}{GM}\\,a^{3}$$</div>
      <p>비례상수 \\(4\\pi^2/GM\\)에는 행성에 관한 것이 하나도 없습니다. 태양 둘레를 도는 모든 천체가 같은 \\(T^2/a^3\\)을 가집니다. 년과 AU로 재면 이 값은 정확히 1입니다.</p>
      <table class="tbl"><tr><th></th><th>a (AU)</th><th>T (년)</th><th>T²/a³</th></tr>
      <tr><td>수성</td><td>0.387</td><td>0.241</td><td>1.00</td></tr><tr><td>지구</td><td>1.000</td><td>1.000</td><td>1.00</td></tr>
      <tr><td>목성</td><td>5.203</td><td>11.86</td><td>1.00</td></tr><tr><td>해왕성</td><td>30.07</td><td>164.8</td><td>1.00</td></tr></table>
      <p class="note">로그를 취하면 \\(\\log T=\\tfrac32\\log a\\)인 직선입니다. 행성계 장면의 그래프에서 여덟 행성이 한 직선 위에 놓입니다.</p>`,
  },
  {
    id: 'sec-newton', title: '만유인력에서 타원으로',
    html: `<p>극좌표에서 가속도는 지름 방향과 그에 수직인 방향으로 나뉩니다.</p>
      $$\\mathbf a=\\left(\\ddot r-r\\dot\\theta^{2}\\right)\\hat{\\mathbf r}+\\frac1r\\frac{d}{dt}\\!\\left(r^{2}\\dot\\theta\\right)\\hat{\\boldsymbol\\theta}$$
      <p>힘이 중심력이면 둘째 항이 0이라 \\(r^2\\dot\\theta=h\\)(제2법칙)이고, 첫째 항은 \\(-GM/r^{2}\\)입니다. \\(u=1/r\\)로 놓고 \\(t\\) 대신 \\(\\theta\\)로 미분하면 \\(\\dot r=-h\\,u'\\), \\(\\ddot r=-h^{2}u^{2}u''\\)이므로</p>
      <div class="box">$$u''+u=\\frac{GM}{h^{2}}\\qquad(\\text{비네 방정식})$$</div>
      <p>단순 조화 진동과 같은 꼴입니다. 일반해는</p>
      $$u=\\frac{GM}{h^{2}}\\left(1+e\\cos\\theta\\right)\\quad\\Longrightarrow\\quad ${r}=\\frac{h^{2}/GM}{1+e\\cos\\theta}$$
      <p>이고, 이것은 원뿔 곡선의 극방정식입니다. \\(e<1\\)이면 타원(제1법칙)이며, \\(a(1-e^2)=h^2/GM\\)에서 위의 \\(h^{2}=GM\\,a(1-e^{2})\\)가 나옵니다.</p>`,
  },
  {
    id: 'sec-hodo', title: '속도 원 (호도그래프)',
    html: `<p>속도벡터의 시작점을 모두 한 점에 모으면 끝점은 어떤 모양을 그릴까요? 위의 해를 미분하면</p>
      <div class="box">$$${VV}=\\frac{GM}{h}\\bigl(-\\sin\\theta,\\;e+\\cos\\theta\\bigr)$$</div>
      <p>이므로 끝점은 중심 \\(\\bigl(0,\\;eGM/h\\bigr)\\), 반지름 \\(GM/h\\)인 <b class="cV">원</b>을 그립니다(해밀턴, 1847). 궤도는 타원이지만 속도는 언제나 원 위를 돕니다. 오른쪽 작은 창이 이 원입니다.</p>
      <p class="note">원점이 원의 중심에서 \\(e\\)배만큼 비켜 있으므로, 속력은 근일점에서 \\(\\tfrac{GM}{h}(1+e)\\), 원일점에서 \\(\\tfrac{GM}{h}(1-e)\\)입니다.</p>`,
  },
  {
    id: 'sec-keq', title: '케플러 방정식: 시각에서 위치로',
    html: `<p>시각 \\(t\\)에 행성이 어디 있는지는 제2법칙의 넓이를 거꾸로 풀어 구합니다. 궤도를 감싸는 원 위의 각 \\(E\\)(이심 근점 이각)를 쓰면 넓이 조건이</p>
      <div class="box">$$M=\\frac{2\\pi}{T}\\,t=E-e\\sin E\\qquad(\\text{케플러 방정식})$$</div>
      <p>이 됩니다. \\(M\\)(평균 근점 이각)은 시간에 비례해 고르게 늘지만, \\(E\\)는 대수적으로 풀리지 않습니다. 이 앱은 매 프레임 뉴턴 방법으로 풉니다.</p>
      $$E_{n+1}=E_n-\\frac{E_n-e\\sin E_n-M}{1-e\\cos E_n}$$
      <p>\\(E\\)를 얻으면 위치는 바로 나옵니다.</p>
      $$${r}=a(1-e\\cos E),\\qquad \\tan\\frac{\\theta}{2}=\\sqrt{\\frac{1+e}{1-e}}\\,\\tan\\frac{E}{2}$$`,
  },
  {
    id: 'sec-energy', title: '에너지와 궤도의 모양',
    html: `<p>단위 질량당 역학적 에너지는 궤도 위 어디서나 같고, 긴반지름만으로 정해집니다.</p>
      <div class="box">$$\\varepsilon=\\frac{v^{2}}{2}-\\frac{GM}{${r}}=-\\frac{GM}{2a}$$</div>
      <p>에너지가 음수이면 묶인 궤도(타원), 0이면 포물선, 양수이면 쌍곡선이 되어 다시 돌아오지 않습니다. 이심률은 에너지와 각운동량으로</p>
      $$e=\\sqrt{1+\\frac{2\\varepsilon h^{2}}{(GM)^{2}}}$$
      <p>입니다. 핼리 혜성은 \\(e=0.967\\)로 포물선에 가까운 타원입니다. 근일점에서는 약 \\(55\\,\\text{km/s}\\)로 금성 궤도 안쪽을 스치고, 원일점에서는 \\(1\\,\\text{km/s}\\)도 안 되는 속력으로 해왕성 궤도 너머를 지납니다.</p>`,
  },
];

export function buildTheory(el) {
  el.innerHTML = SECTIONS.map((s, i) => `<section id="${s.id}"><h3><span class="no">${String(i + 1).padStart(2, '0')}</span>${s.title}</h3>${s.html}</section>`).join('');
  const go = () => {
    if (!window.renderMathInElement) return setTimeout(go, 100);
    window.renderMathInElement(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false });
  };
  go();
}

export function focusSection(id) {
  document.querySelectorAll('.th-body section').forEach((s) => s.classList.toggle('focus', s.id === id));
  const el = document.getElementById(id), body = document.getElementById('thBody');
  if (el && body) body.scrollTo({ top: el.offsetTop - 6, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// 지금 지점의 값: 두 초점 거리의 합, 활력 방정식, 면적 속도, T²/a³
export function renderLive(el, st, o, sys) {
  if (!window.katex) return;
  const vv = GM * (2 / st.r - 1 / o.a);
  const t1 = `${r}+${r2}=${st.r.toFixed(3)}+${st.r2.toFixed(3)}=${(st.r + st.r2).toFixed(3)}=2a`;
  const t2 = `v^2=${(st.v * st.v).toFixed(2)},\\;\\;GM\\!\\left(\\tfrac2r-\\tfrac1a\\right)=${vv.toFixed(2)}`;
  const t3 = `\\tfrac{d${AA}}{dt}=\\tfrac12\\lVert${RR}\\times${VV}\\rVert=${st.dA.toFixed(4)}\\;\\;\\tfrac{T^2}{a^3}=${(o.T * o.T / o.a ** 3).toFixed(4)}`;
  el.innerHTML = `<div class="live-h"><span>지금 지점 (θ = ${(((st.theta * 180) / Math.PI + 360) % 360).toFixed(0)}°)</span><span>v = ${(st.v * KMS).toFixed(1)} km/s</span></div><div id="lv1"></div><div id="lv2"></div><div id="lv3"></div>${sys ? '<div id="lv4" class="note"></div>' : ''}`;
  window.katex.render(t1, el.querySelector('#lv1'), { throwOnError: false });
  window.katex.render(t2, el.querySelector('#lv2'), { throwOnError: false });
  window.katex.render(t3, el.querySelector('#lv3'), { throwOnError: false });
  if (sys) window.katex.render(`\\text{행성계: }\\tfrac{T^2}{a^3}=${sys.map((p) => (p.T * p.T / p.a ** 3).toFixed(3)).join(',\\;')}`, el.querySelector('#lv4'), { throwOnError: false });
}
