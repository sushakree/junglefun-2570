/**
 * ฉากหลังป่าดิบชื้นลุ่มน้ำอเมซอน + กออ้อย (สัญลักษณ์บ่อสุพรรณฯ)
 * วาดเป็น SVG ตอนโหลดหน้า ใช้เลขสุ่มแบบกำหนด seed — ภาพเหมือนเดิมทุกครั้ง
 */
const f = n => Math.round(n * 10) / 10;
const rng = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const bez = (a, b, c, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; };
const bezT = (a, b, c, t) => [2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), 2 * (1 - t) * (b[1] - a[1]) + 2 * t * (c[1] - b[1])];
const unit = v => { const m = Math.hypot(v[0], v[1]) || 1; return [v[0] / m, v[1] / m]; };

/** แนวยอดไม้เป็นพุ่มกลม ๆ */
function canopy(r, { x0 = -40, x1 = 1640, y, amp, wMin, wMax, H = 900 }) {
  let x = x0;
  let d = `M${x0} ${H} L${x0} ${f(y)}`;
  while (x < x1) {
    const w = wMin + r() * (wMax - wMin);
    const ny = y + (r() - .5) * amp;
    d += ` A${f(w / 2)} ${f(w * (.32 + r() * .28))} 0 0 1 ${f(x + w)} ${f(ny)}`;
    x += w;
  }
  return `${d} L${f(x)} ${H} Z`;
}

/** ต้นไม้ยักษ์ทรงร่ม (kapok / ceiba) */
function kapok(r, x, base, s) {
  const top = base - 260 * s;
  let o = `<path d="M${f(x - 10 * s)} ${base} C${f(x - 6 * s)} ${f(base - 120 * s)} ${f(x - 4 * s)} ${f(top + 40 * s)} ${f(x - 2 * s)} ${f(top)} L${f(x + 2 * s)} ${f(top)} C${f(x + 4 * s)} ${f(top + 40 * s)} ${f(x + 6 * s)} ${f(base - 120 * s)} ${f(x + 10 * s)} ${base}Z"/>`;
  o += `<path d="M${f(x)} ${f(top + 12 * s)} q${f(-40 * s)} ${f(-8 * s)} ${f(-72 * s)} ${f(-30 * s)} M${f(x)} ${f(top + 16 * s)} q${f(46 * s)} ${f(-6 * s)} ${f(78 * s)} ${f(-28 * s)}" fill="none" stroke="currentColor" stroke-width="${f(3 * s)}"/>`;
  for (let i = 0; i < 9; i++) {
    const cx = x + (i - 4) * 21 * s + (r() - .5) * 14 * s;
    const cy = top - 30 * s + Math.abs(i - 4) * 5 * s + (r() - .5) * 12 * s;
    o += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(26 * s + r() * 16 * s)}" ry="${f(12 * s + r() * 8 * s)}"/>`;
  }
  return o;
}

/** ใบปาล์มแบบขนนก: ก้านโค้ง + ใบย่อยห้อยลง */
function frond(top, ang, L, leaf) {
  const a = ang * Math.PI / 180;
  const p1 = [top[0] + Math.cos(a) * L * .6, top[1] + Math.sin(a) * L * .6 - L * .1];
  const p2 = [top[0] + Math.cos(a) * L, top[1] + Math.sin(a) * L * .5 + L * .35];
  let d = `M${f(top[0])} ${f(top[1])} Q${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])}`;
  for (let t = .12; t <= 1.001; t += .07) {
    const P = bez(top, p1, p2, t), n = unit(bezT(top, p1, p2, t)), ll = leaf * (1 - t * .55);
    for (const sg of [1, -1]) d += ` M${f(P[0])} ${f(P[1])} l${f(-n[1] * sg * ll * .8)} ${f(n[0] * sg * ll * .8 + ll * .55)}`;
  }
  return d;
}

/** ปาล์มอาซาอี ลำต้นสูงเพรียว */
function palm(r, x, base, s, lean) {
  const top = [x + lean * s, base - 300 * s];
  let fr = '';
  for (let i = 0; i < 10; i++) fr += frond(top, -170 + i * (160 / 9) + (r() - .5) * 10, (90 + r() * 40) * s, 16 * s);
  return `<path d="M${x} ${base} Q${f(x + lean * s * .15)} ${f(base - 160 * s)} ${f(top[0])} ${f(top[1])}" fill="none" stroke="currentColor" stroke-width="${f(4 * s)}"/>`
    + `<path d="${fr}" fill="none" stroke="currentColor" stroke-width="${f(1.7 * s)}" stroke-linecap="round"/>`;
}

/** ใบไม้รูปหอก ใช้กับเถาวัลย์ */
const LEAF = 'M0 0 C7 -7 20 -7 28 0 C20 7 7 7 0 0Z';

function backScene() {
  const r = rng(2570);
  const river = 'M772 598 C720 630 600 650 640 705 C690 770 420 815 170 905 L1330 905 C1080 830 930 780 990 715 C1040 660 900 625 838 598 Z';
  let shim = '';
  for (let i = 0; i < 46; i++) {
    const k = Math.pow(r(), 1.25), y = 602 + k * 300;
    const cx = 805 - k * 60 + (r() - .5) * (90 + k * 700);
    const w = 14 + k * 90 * r() + 10;
    shim += `<line x1="${f(cx - w / 2)}" y1="${f(y)}" x2="${f(cx + w / 2)}" y2="${f(y)}" style="--d:${f(r() * 6)}s" stroke-width="${f(1 + k * 1.6)}"/>`;
  }
  let trees = '';
  [[150, 668, 1.05], [440, 650, .8], [1240, 655, .9], [1500, 672, 1.1]].forEach(([x, b, s]) => { trees += kapok(r, x, b, s); });
  let palms = '';
  [[300, 700, .9, -10], [560, 680, .65, 14], [1080, 690, .7, -16], [1390, 712, .95, 12], [40, 740, 1.1, 18]].forEach(([x, b, s, l]) => { palms += palm(r, x, b, s, l); });
  let birds = '';
  [[930, 430, 1], [962, 446, .8], [905, 452, .7]].forEach(([x, y, s]) => { birds += `<path d="M${x} ${y} q${f(6 * s)} ${f(-6 * s)} ${f(12 * s)} 0 q${f(6 * s)} ${f(-6 * s)} ${f(12 * s)} 0"/>`; });

  return `<svg class="scene-back" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
  <defs>
    <radialGradient id="hz" cx="800" cy="590" r="620" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F3DFA2" stop-opacity=".22"/><stop offset=".35" stop-color="#6FA88A" stop-opacity=".1"/><stop offset="1" stop-color="#0B1F17" stop-opacity="0"/></radialGradient>
    <linearGradient id="riv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9CC9B0" stop-opacity=".55"/><stop offset=".35" stop-color="#2F6B58" stop-opacity=".6"/><stop offset="1" stop-color="#0A2219" stop-opacity=".95"/></linearGradient>
    <linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3DFA2" stop-opacity=".09"/><stop offset="1" stop-color="#F3DFA2" stop-opacity="0"/></linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#06130D" stop-opacity="0"/><stop offset="1" stop-color="#06130D" stop-opacity=".85"/></linearGradient>
    <clipPath id="rclip"><path d="${river}"/></clipPath>
  </defs>
  <rect width="1600" height="900" fill="url(#hz)"/>
  <g class="rays"><path d="M560 -20 L650 -20 L960 720 L820 720Z"/><path d="M700 -20 L740 -20 L900 640 L840 640Z"/><path d="M380 -20 L430 -20 L760 700 L690 700Z"/></g>
  <path d="${canopy(r, { y: 575, amp: 34, wMin: 40, wMax: 110 })}" fill="#14402E" opacity=".75"/>
  <g class="birds" fill="none" stroke="#0E2A1E" stroke-width="2" stroke-linecap="round">${birds}</g>
  <g fill="currentColor" style="color:#0F3223">${trees}</g>
  <path d="${canopy(r, { x0: -40, x1: 700, y: 640, amp: 40, wMin: 50, wMax: 130 })}" fill="#0E2C1F"/>
  <path d="${canopy(r, { x0: 900, x1: 1640, y: 645, amp: 40, wMin: 50, wMax: 130 })}" fill="#0E2C1F"/>
  <g style="color:#0A2418">${palms}</g>
  <path d="${river}" fill="url(#riv)"/>
  <g class="shim" clip-path="url(#rclip)" stroke="#F3DFA2" stroke-linecap="round">${shim}</g>
  <ellipse class="mist" cx="800" cy="612" rx="760" ry="46" fill="#EDE6D6" opacity=".06"/>
  <ellipse class="mist m2" cx="760" cy="700" rx="900" ry="60" fill="#EDE6D6" opacity=".04"/>
  <rect width="1600" height="900" fill="url(#fade)"/>
</svg>`;
}

/** มุมบน: ใบไม้ใหญ่ + เถาวัลย์ห้อย */
function topCorner(seed, cls) {
  const r = rng(seed);
  let vines = '';
  const xs = [70, 165, 250, 360, 470];
  xs.forEach((x, i) => {
    const len = 200 + r() * 330 - i * 30, sw = (r() - .5) * 60;
    const p0 = [x, -10], p1 = [x + sw, len * .5], p2 = [x + sw * .3, len];
    let leaves = '', c = 0;
    for (let t = .18; t <= 1; t += .085 + r() * .05) {
      const P = bez(p0, p1, p2, t), side = c++ % 2 ? 1 : -1;
      const ang = 90 + side * (35 + r() * 35), sc = .7 + r() * .6;
      leaves += `<path d="${LEAF}" transform="translate(${f(P[0])} ${f(P[1])}) rotate(${f(ang)}) scale(${f(sc)})"/>`;
    }
    vines += `<g class="vine" style="--d:${f(r() * 4)}s;--t:${f(7 + r() * 5)}s"><path d="M${p0[0]} ${p0[1]} Q${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])}" fill="none" stroke="#3A4F2A" stroke-width="2.2"/><g fill="url(#lg)" stroke="rgba(201,164,92,.35)" stroke-width=".8">${leaves}</g></g>`;
  });
  let fr = '';
  [[25, 150, 22], [52, 230, 26], [8, 120, 18]].forEach(([ang, L, leaf]) => { fr += frond([-30, -30], ang, L, leaf); });
  return `<svg class="corner ${cls}" viewBox="0 0 600 600" preserveAspectRatio="xMinYMin meet">
  <g fill="url(#lg)" stroke="rgba(201,164,92,.32)" stroke-width="1.2" transform="translate(-120 -150) rotate(28 200 200)">
    <path d="M200 380 C 90 320 40 190 120 60 C 170 120 230 200 200 380 Z"/><path d="M120 60 Q 160 220 200 380" fill="none"/>
    <path d="M210 370 C 260 260 330 200 390 190 C 380 280 300 360 210 370 Z"/><path d="M390 190 Q 300 290 210 370" fill="none"/>
  </g>
  <path class="frond" d="${fr}" fill="none" stroke="#1F5A41" stroke-width="5" stroke-linecap="round"/>
  ${vines}
</svg>`;
}

/** มุมล่าง: กออ้อย */
function caneCorner(seed, cls, n) {
  const r = rng(seed);
  let stalks = '', blades = '', dry = '';
  const blade = (P, ang, L, w, col) => {
    const a = ang * Math.PI / 180, dir = [Math.sin(a), -Math.cos(a)];
    const tip = [P[0] + dir[0] * L, P[1] + dir[1] * L * .45 + L * .55];
    const mid = [P[0] + dir[0] * L * .6, P[1] + dir[1] * L * .75];
    const nrm = unit([-(tip[1] - P[1]), tip[0] - P[0]]);
    return `<path d="M${f(P[0])} ${f(P[1])} Q${f(mid[0] + nrm[0] * w)} ${f(mid[1] + nrm[1] * w)} ${f(tip[0])} ${f(tip[1])} Q${f(mid[0] - nrm[0] * w)} ${f(mid[1] - nrm[1] * w)} ${f(P[0])} ${f(P[1])}Z" fill="${col}"/>`
      + `<path d="M${f(P[0])} ${f(P[1])} Q${f(mid[0])} ${f(mid[1])} ${f(tip[0])} ${f(tip[1])}" fill="none" stroke="rgba(243,223,162,.28)" stroke-width=".8"/>`;
  };
  const greens = ['#3F7038', '#5C8A3A', '#7A9A44', '#4C7A3C'];
  for (let k = 0; k < n; k++) {
    const bx = 40 + k * (220 / n) + r() * 30, h = 280 + r() * 180, lean = (r() - .35) * 60;
    const segs = Math.round(h / (26 + r() * 6));
    const pts = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push([bx + lean * t * t, 620 - h * t]); }
    let st = '', nodes = '', wax = '', lv = '';
    for (let i = 0; i < segs; i++) {
      const [a, b] = [pts[i], pts[i + 1]], nn = unit([-(b[1] - a[1]), b[0] - a[0]]);
      const w0 = (20 - 6 * i / segs) / 2, w1 = (20 - 6 * (i + 1) / segs) / 2;
      st += `<path d="M${f(a[0] + nn[0] * w0)} ${f(a[1] + nn[1] * w0)} L${f(b[0] + nn[0] * w1)} ${f(b[1] + nn[1] * w1)} L${f(b[0] - nn[0] * w1)} ${f(b[1] - nn[1] * w1)} L${f(a[0] - nn[0] * w0)} ${f(a[1] - nn[1] * w0)}Z"/>`;
      if (i) { nodes += `<path d="M${f(a[0] + nn[0] * (w0 + 1.4))} ${f(a[1] + nn[1] * (w0 + 1.4))} L${f(a[0] - nn[0] * (w0 + 1.4))} ${f(a[1] - nn[1] * (w0 + 1.4))}"/>`;
        wax += `<path d="M${f(a[0] + nn[0] * w0)} ${f(a[1] - 4 + nn[1] * w0)} L${f(a[0] - nn[0] * w0)} ${f(a[1] - 4 - nn[1] * w0)}"/>`; }
      if (i > 1 && i < segs * .5 && r() < .45) dry += blade(a, (i % 2 ? 1 : -1) * (100 + r() * 40), 60 + r() * 50, 3.5, '#7A6034');
      if (i > segs * .55) lv += blade(b, (i % 2 ? 1 : -1) * (35 + r() * 35), 120 + r() * 120, 6 + r() * 3, greens[(i + k) % 4]);
    }
    const top = pts[segs];
    for (let j = 0; j < 5; j++) lv += blade(top, -40 + j * 20 + (r() - .5) * 10, 110 + r() * 90, 5 + r() * 2, greens[j % 4]);
    stalks += `<g fill="url(#cane)">${st}</g><g stroke="#22120E" stroke-width="2.6" stroke-linecap="round">${nodes}</g><g stroke="rgba(237,230,214,.38)" stroke-width="2.2">${wax}</g>`;
    blades += `<g class="cane-leaf" style="--d:${f(r() * 4)}s;--t:${f(6 + r() * 4)}s">${lv}</g>`;
  }
  let grass = '';
  for (let i = 0; i < 26; i++) {
    const x = r() * 380, L = 50 + r() * 90, a = (r() - .5) * 70;
    grass += blade([x, 612], a, L, 3 + r() * 2, '#173D2B');
  }
  return `<svg class="corner ${cls}" viewBox="0 0 600 600" preserveAspectRatio="xMinYMax meet">${stalks}${dry}${blades}${grass}</svg>`;
}

export function mountJungle(el) {
  if (!el) return;
  el.innerHTML = `<svg width="0" height="0" style="position:absolute">
    <defs>
      <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A6A4F"/><stop offset="1" stop-color="#0E2A1E"/></linearGradient>
      <linearGradient id="cane" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2E1414"/><stop offset=".4" stop-color="#7A3E36"/><stop offset=".62" stop-color="#B98A55"/><stop offset="1" stop-color="#3A1C16"/></linearGradient>
    </defs></svg>`
    + backScene()
    + topCorner(11, 'tl') + topCorner(29, 'tr')
    + caneCorner(7, 'bl', 5) + caneCorner(41, 'br', 3)
    + '<div class="fog"></div>';
}
