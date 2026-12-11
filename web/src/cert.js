/**
 * cert.js — วาดเกียรติบัตร A4 แนวนอนบน canvas แล้วรวมเป็น PDF (ไม่ต้องใช้ไลบรารี PDF)
 * แบบ: winner (ได้รับรางวัล) · participant (เข้าร่วม) · coach (ครูผู้ฝึกสอน)
 */
import qrcode from 'qrcode-generator';

const W = 2480, H = 1754; // พิกัดออกแบบ (A4 แนวนอน 300 dpi × 0.71)
const SANS = '"Noto Sans Thai", Tahoma, sans-serif';
const SERIF = '"Noto Serif Thai", "Noto Sans Thai", serif';
const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

export const CERT_TYPE_LABEL = { winner: 'ผู้ได้รับรางวัล', participant: 'ผู้เข้าร่วมการแข่งขัน', coach: 'ครูผู้ฝึกสอน' };

export function thaiFormalDate(ymd) {
  const [y, m, d] = String(ymd || '').slice(0, 10).split('-').map(Number);
  if (!y) return '';
  return `${d} ${TH_MONTHS[m - 1]} พ.ศ. ${y + 543}`;
}

export function certName(c) { return `${c.prefix || ''}${c.first_name} ${c.last_name}`.trim(); }

export function verifyUrl(c) {
  return `${location.origin}${location.pathname}#/verify/${encodeURIComponent(c.no + '.' + c.code)}`;
}

/** ข้อความหลักของเกียรติบัตร (ใช้ร่วมกับหน้าตรวจสอบ) */
export function certLines(c) {
  const comp = /^การแข่งขัน/.test(c.comp) ? c.comp : 'การแข่งขัน' + c.comp;
  const school = /^โรงเรียน/.test(c.school) ? c.school : 'โรงเรียน' + c.school;
  if (c.type === 'coach') {
    return { school, main: c.award ? 'ครูผู้ฝึกสอนนักเรียนที่ได้รับ' + c.award : 'ครูผู้ฝึกสอนนักเรียนเข้าร่วมการแข่งขัน', comp };
  }
  return { school, main: c.award ? 'ได้รับ' + c.award : 'ได้เข้าร่วมการแข่งขัน', comp };
}

// ---------- ทรัพยากร ----------
const imgCache = new Map();
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (!imgCache.has(src)) {
    imgCache.set(src, new Promise(res => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    }));
  }
  return imgCache.get(src);
}

let fontsReady = null;
function loadFonts() {
  if (!fontsReady) {
    if (!document.querySelector('link[data-cert-font]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.dataset.certFont = '1';
      l.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+Thai:wght@500;700&display=swap';
      document.head.append(l);
    }
    const want = ['400 40px "Noto Sans Thai"', '600 40px "Noto Sans Thai"', '700 40px "Noto Sans Thai"', '500 40px "Noto Serif Thai"', '700 40px "Noto Serif Thai"'];
    fontsReady = new Promise(r => setTimeout(r, 60))
      .then(() => Promise.all(want.map(f => document.fonts.load(f, 'เกียรติบัตร').catch(() => null))))
      .then(() => document.fonts.ready);
  }
  return fontsReady;
}

// ---------- วาด (ธีมหรู มรกตเข้ม + ทอง · ภาพประกอบเป็นเลเยอร์จาก web/public/cert/) ----------
const ART = {
  bg: './cert/bg.jpg', corner: './cert/corner.webp', band: './cert/band.webp', divider: './cert/divider.webp',
  'ทอง': './cert/medal-gold.webp', 'เงิน': './cert/medal-silver.webp', 'ทองแดง': './cert/medal-bronze.webp',
  participant: './cert/emblem-join.webp', coach: './cert/emblem-coach.webp',
};
const L = { cream: '#EDE6D6', creamDim: '#C9BFA8', goldL: '#F3DFA2', gold: '#C9A45C', goldD: '#8C6A2F', deep: '#0B1F17' };

function fitText(ctx, text, x, y, size, maxW, font, weight = 400) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${font}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 20);
  ctx.fillText(text, x, y);
}

function goldGrad(ctx, x0, x1) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, L.goldD); g.addColorStop(0.25, L.goldL); g.addColorStop(0.5, L.gold);
  g.addColorStop(0.75, L.goldL); g.addColorStop(1, L.goldD);
  return g;
}

function shadow(ctx, blur = 18, color = 'rgba(0,0,0,.55)', dy = 6) {
  ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = dy;
}
const noShadow = ctx => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };

/** วาดภาพแบบ cover เต็มพื้นที่ */
function cover(ctx, im, w, h) {
  const k = Math.max(w / im.width, h / im.height);
  const dw = im.width * k, dh = im.height * k;
  ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

function frame(ctx) {
  const g = goldGrad(ctx, 0, W);
  ctx.strokeStyle = g;
  ctx.lineWidth = 7; ctx.strokeRect(64, 64, W - 128, H - 128);
  ctx.lineWidth = 2; ctx.strokeRect(86, 86, W - 172, H - 172);
  // มุมเพชร
  ctx.fillStyle = g;
  [[64, 64], [W - 64, 64], [64, H - 64], [W - 64, H - 64]].forEach(([x, y]) => {
    ctx.beginPath(); ctx.moveTo(x, y - 22); ctx.lineTo(x + 22, y); ctx.lineTo(x, y + 22); ctx.lineTo(x - 22, y); ctx.closePath(); ctx.fill();
  });
}

/** ลายเซ็น (หมึกเข้มบนพื้นใส/ขาว) → เปลี่ยนเป็นสีครีมทองให้เห็นบนพื้นเข้ม */
function tintSignature(sig, color) {
  const c = document.createElement('canvas');
  c.width = sig.width; c.height = sig.height;
  const x = c.getContext('2d');
  x.drawImage(sig, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  const [r, g, b] = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
  for (let i = 0; i < d.data.length; i += 4) {
    const lum = (d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114) / 255;
    const a = (d.data[i + 3] / 255) * Math.max(0, Math.min(1, (0.85 - lum) / 0.6)); // พื้นขาว → โปร่งใส
    d.data[i] = r; d.data[i + 1] = g; d.data[i + 2] = b; d.data[i + 3] = Math.round(a * 255);
  }
  x.putImageData(d, 0, 0);
  return c;
}

function drawQr(ctx, text, x, y, size) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), q = 2, cell = size / (n + q * 2);
  ctx.fillStyle = '#FBF7EC';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = L.deep;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) ctx.fillRect(Math.floor(x + (c + q) * cell), Math.floor(y + (r + q) * cell), Math.ceil(cell), Math.ceil(cell));
  }
}

/** วาดเกียรติบัตรหนึ่งใบ คืน canvas (scale = สัดส่วนความละเอียด) */
export async function renderCert(c, ev, scale = 0.75) {
  await loadFonts();
  const emblemKey = c.type === 'winner' ? c.medal : c.type === 'coach' ? 'coach' : 'participant';
  const [bg, corner, band, divider, emblem, logo, sigRaw] = await Promise.all([
    loadImg(ART.bg), loadImg(ART.corner), loadImg(ART.band), loadImg(ART.divider), loadImg(ART[emblemKey]),
    loadImg('./school-logo.webp'), loadImg(ev.signature),
  ]);
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = 'high';

  // 1) พื้น
  ctx.fillStyle = L.deep; ctx.fillRect(0, 0, W, H);
  if (bg) cover(ctx, bg, W, H);
  // แสงนวลกลางภาพให้ตัวอักษรอ่านง่าย
  const glow = ctx.createRadialGradient(W / 2, H * 0.52, 100, W / 2, H * 0.52, W * 0.55);
  glow.addColorStop(0, 'rgba(30,77,58,.35)'); glow.addColorStop(1, 'rgba(11,31,23,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  // 2) กรอบทอง
  frame(ctx);

  // 3) ใบไม้มุมบน (ซ้าย + กลับด้านขวา) และแถบป่าด้านล่าง — มีเงาให้ดูลอยเป็นชั้น
  shadow(ctx, 30, 'rgba(0,0,0,.6)', 10);
  if (corner) {
    const cw = 760, ch = corner.height * cw / corner.width;
    ctx.drawImage(corner, 0, 0, cw, ch);
    ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(corner, 0, 0, cw, ch); ctx.restore();
  }
  if (band) {
    // ย่อแถบป่าลง แล้ววางซ้าย/ขวาชิดมุม + ช่วงกลางทับรอยต่อ (ไม่ให้ต้นอ้อยสูงเกินครึ่งหน้า)
    const k = 0.7, bw = band.width, bhh = band.height, dh = bhh * W / bw * k, y = H - dh + 8;
    const seg = (s0, s1, dx) => ctx.drawImage(band, bw * s0, 0, bw * (s1 - s0), bhh, dx, y, W * (s1 - s0) * k, dh);
    seg(0.25, 0.75, W / 2 - W * 0.25 * k);
    seg(0, 0.5, 0);
    seg(0.5, 1, W - W * 0.5 * k);
  }
  noShadow(ctx);

  // 4) หัวเกียรติบัตร
  const cx = W / 2;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (logo) {
    shadow(ctx, 24, 'rgba(201,164,92,.45)', 0);
    ctx.fillStyle = '#FBF7EC';
    ctx.beginPath(); ctx.arc(cx, 232, 112, 0, Math.PI * 2); ctx.fill();
    noShadow(ctx);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, 232, 104, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, cx - 104, 128, 208, 208); ctx.restore();
    ctx.strokeStyle = goldGrad(ctx, cx - 120, cx + 120); ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx, 232, 114, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = L.cream;
  ctx.font = `600 48px ${SANS}`;
  ctx.fillText(ev.host || 'โรงเรียนบ่อสุพรรณวิทยา', cx, 414);

  shadow(ctx, 20, 'rgba(0,0,0,.6)', 6);
  ctx.fillStyle = goldGrad(ctx, cx - 420, cx + 420);
  ctx.font = `700 158px ${SERIF}`;
  ctx.fillText('เกียรติบัตร', cx, 584);
  noShadow(ctx);
  if (divider) {
    const dw = 800, dh = divider.height * dw / divider.width;
    ctx.drawImage(divider, cx - dw / 2, 638 - dh / 2, dw, dh);
  }

  // 5) เนื้อความ
  const Lx = certLines(c);
  ctx.fillStyle = L.creamDim;
  ctx.font = `400 46px ${SANS}`;
  ctx.fillText('ขอมอบเกียรติบัตรฉบับนี้ไว้เพื่อแสดงว่า', cx, 752);

  shadow(ctx, 16, 'rgba(0,0,0,.6)', 4);
  ctx.fillStyle = L.goldL;
  fitText(ctx, certName(c), cx, 858, 112, 1600, SERIF, 700);
  noShadow(ctx);

  ctx.fillStyle = L.cream;
  fitText(ctx, Lx.school, cx, 948, 52, 1600, SANS, 400);

  shadow(ctx, 12, 'rgba(0,0,0,.5)', 3);
  ctx.fillStyle = c.award ? goldGrad(ctx, cx - 700, cx + 700) : L.goldL;
  fitText(ctx, Lx.main, cx, 1052, 68, 1500, SANS, 700);
  noShadow(ctx);

  ctx.fillStyle = L.cream;
  fitText(ctx, Lx.comp + ' ระดับชั้นประถมศึกษา', cx, 1136, 50, 1500, SANS, 400);
  ctx.fillStyle = L.creamDim;
  fitText(ctx, `ในกิจกรรม “${ev.name}” ${ev.subtitle || ''} ${ev.host || ''}`.replace(/\s+/g, ' '), cx, 1206, 40, 1480, SANS, 400);
  fitText(ctx, 'ขอให้มีความสุข ความเจริญ และประสบความสำเร็จยิ่งขึ้นไป', cx, 1262, 40, 1400, SANS, 400);
  ctx.fillStyle = L.cream;
  ctx.font = `400 42px ${SANS}`;
  ctx.fillText('ให้ไว้ ณ วันที่ ' + thaiFormalDate(ev.date), cx, 1330);

  // 6) ลายเซ็น
  if (sigRaw) {
    const sig = tintSignature(sigRaw, '#F3DFA2');
    const h = 128, w = Math.min(500, sig.width * h / sig.height);
    ctx.drawImage(sig, cx - w / 2, 1360, w, h);
  }
  ctx.fillStyle = L.cream;
  ctx.font = `400 42px ${SANS}`;
  ctx.fillText(ev.signer_name ? `(${ev.signer_name})` : '(..................................................)', cx, 1534);
  ctx.fillStyle = L.creamDim;
  fitText(ctx, ev.signer_title || '', cx, 1590, 40, 1000, SANS, 400);

  // 7) ตราประจำประเภท (ซ้ายล่าง) — ลอยเหนือแถบป่า
  if (emblem) {
    const eh = c.type === 'winner' ? 480 : 330, ew = Math.min(c.type === 'winner' ? 380 : 300, emblem.width * eh / emblem.height);
    const ehh = emblem.height * ew / emblem.width;
    shadow(ctx, 34, 'rgba(0,0,0,.65)', 14);
    ctx.drawImage(emblem, 310 - ew / 2, 1240 - ehh / 2, ew, ehh);
    noShadow(ctx);
  }

  // 8) QR + เลขที่ (ขวาล่าง) บนการ์ดครีมขอบทอง
  const qs = 220, qx = W - 330 - qs / 2, qy = 1110;
  shadow(ctx, 28, 'rgba(0,0,0,.6)', 10);
  ctx.fillStyle = '#FBF7EC';
  ctx.fillRect(qx - 18, qy - 18, qs + 36, qs + 120);
  noShadow(ctx);
  ctx.strokeStyle = goldGrad(ctx, qx - 18, qx + qs + 18); ctx.lineWidth = 5;
  ctx.strokeRect(qx - 18, qy - 18, qs + 36, qs + 120);
  if (c.no && c.code) {
    drawQr(ctx, verifyUrl(c), qx, qy, qs);
    ctx.fillStyle = '#4A4436';
    ctx.font = `400 24px ${SANS}`;
    ctx.fillText('สแกนเพื่อตรวจสอบ', qx + qs / 2, qy + qs + 34);
    ctx.fillStyle = L.deep;
    ctx.font = `700 28px ${SANS}`;
    ctx.fillText('เลขที่ ' + c.no, qx + qs / 2, qy + qs + 74);
  } else {
    ctx.fillStyle = L.goldD;
    ctx.font = `700 40px ${SANS}`;
    ctx.fillText('ตัวอย่าง', qx + qs / 2, qy + qs / 2 + 40);
  }
  return cv;
}

// ---------- PDF ----------
const toJpeg = cv => new Promise(r => cv.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/jpeg', 0.8));

/** รวมภาพ JPEG เป็น PDF หน้า A4 แนวนอนหน้าละใบ */
function buildPdf(pages) {
  const enc = new TextEncoder();
  const chunks = [];
  let len = 0;
  const offsets = [];
  const push = d => { const b = typeof d === 'string' ? enc.encode(d) : d; chunks.push(b); len += b.length; };
  const obj = (n, body, stream) => {
    offsets[n] = len;
    push(`${n} 0 obj\n${body}\n`);
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };
  const PW = 841.89, PH = 595.28;
  const n = pages.length;
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  pages.forEach((p, i) => {
    const pg = 3 + i * 3, im = pg + 1, ct = pg + 2;
    const content = enc.encode(`q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`);
    obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
    obj(im, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.data.length} >>`, p.data);
    obj(ct, `<< /Length ${content.length} >>`, content);
  });
  const total = 3 + n * 3;
  const xref = len;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

/** สร้าง PDF จากรายการเกียรติบัตร onProgress(i, n) */
export async function certsPdf(certs, ev, onProgress) {
  const pages = [];
  for (let i = 0; i < certs.length; i++) {
    onProgress?.(i, certs.length);
    const cv = await renderCert(certs[i], ev, 0.75);
    pages.push({ w: cv.width, h: cv.height, data: await toJpeg(cv) });
    await new Promise(r => setTimeout(r, 0)); // ให้หน้าเว็บอัปเดตความคืบหน้า
  }
  onProgress?.(certs.length, certs.length);
  return buildPdf(pages);
}

export function saveBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** ดาวน์โหลด PDF พร้อมแสดงความคืบหน้าบนปุ่ม */
export async function downloadCertsPdf(certs, ev, filename, btn) {
  const label = btn?.innerHTML;
  if (btn) btn.disabled = true;
  try {
    const blob = await certsPdf(certs, ev, (i, n) => { if (btn) btn.textContent = `กำลังสร้าง ${i}/${n}…`; });
    saveBlob(blob, filename);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = label; }
  }
}

/** ชื่อไฟล์ที่ปลอดภัย */
export const safeName = s => String(s).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80);
