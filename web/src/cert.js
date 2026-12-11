/**
 * cert.js — วาดเกียรติบัตร A4 แนวนอนบน canvas แล้วรวมเป็น PDF (ไม่ต้องใช้ไลบรารี PDF)
 * แบบ: winner (ได้รับรางวัล) · participant (เข้าร่วม) · coach (ครูผู้ฝึกสอน)
 */
import qrcode from 'qrcode-generator';

const W = 2480, H = 1754; // พิกัดออกแบบ (A4 แนวนอน 300 dpi × 0.71)
const C = { bg: '#FBF7EC', em: '#1E4D3A', deep: '#0B1F17', gold: '#C9A45C', goldDk: '#8A6A1F', ink: '#2B2B2B', muted: '#5E5A50' };
const MEDAL_COL = { 'ทอง': ['#F3D27A', '#B8892B'], 'เงิน': ['#E9ECEF', '#9AA3AD'], 'ทองแดง': ['#E7A77A', '#9C5B2E'] };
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

// ---------- วาด ----------
function fitText(ctx, text, x, y, size, maxW, font, weight = 400) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${font}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 20);
  ctx.fillText(text, x, y);
}

function leaf(ctx, len, wid, fill, vein) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(wid, -len * 0.25, wid * 0.9, -len * 0.8, 0, -len);
  ctx.bezierCurveTo(-wid * 0.9, -len * 0.8, -wid, -len * 0.25, 0, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = vein;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.quadraticCurveTo(wid * 0.1, -len * 0.5, 0, -len * 0.92);
  ctx.stroke();
}

/** กอใบไม้ที่มุม (sx, sy = ทิศของมุม) */
function cornerFoliage(ctx, x, y, sx, sy) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  const set = [
    [20, 330, 70, '#1E4D3A'], [45, 290, 62, '#2F6B4F'], [70, 250, 58, '#1E4D3A'], [-5, 230, 50, '#3E7D5C'],
    [95, 200, 48, '#2F6B4F'], [32, 180, 40, '#C9A45C'], [60, 150, 34, '#B8933F'],
  ];
  set.forEach(([deg, len, wid, col]) => {
    ctx.save();
    ctx.rotate((deg + 90) * Math.PI / 180); // ใบชี้ไปทางมุม deg (0 = ตามขอบบน, 90 = ตามขอบข้าง)
    leaf(ctx, len, wid, col, col === '#C9A45C' || col === '#B8933F' ? 'rgba(255,255,255,.45)' : 'rgba(201,164,92,.55)');
    ctx.restore();
  });
  ctx.restore();
}

function frame(ctx) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  // ลายน้ำโทนอ่อน
  const g = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(201,164,92,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // กรอบเขียว + ทอง
  ctx.strokeStyle = C.em; ctx.lineWidth = 34;
  ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.strokeStyle = C.gold; ctx.lineWidth = 6;
  ctx.strokeRect(86, 86, W - 172, H - 172);
  ctx.lineWidth = 2;
  ctx.strokeRect(100, 100, W - 200, H - 200);
  cornerFoliage(ctx, 70, 70, 1, 1);
  cornerFoliage(ctx, W - 70, 70, -1, 1);
  cornerFoliage(ctx, 70, H - 70, 1, -1);
  cornerFoliage(ctx, W - 70, H - 70, -1, -1);
}

function ornament(ctx, cx, y, half) {
  ctx.strokeStyle = C.gold; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx - 26, y); ctx.moveTo(cx + 26, y); ctx.lineTo(cx + half, y); ctx.stroke();
  ctx.fillStyle = C.gold;
  ctx.beginPath(); ctx.moveTo(cx, y - 14); ctx.lineTo(cx + 14, y); ctx.lineTo(cx, y + 14); ctx.lineTo(cx - 14, y); ctx.closePath(); ctx.fill();
}

function rosette(ctx, cx, cy, r, medal) {
  const [lt, dk] = MEDAL_COL[medal] || [C.gold, C.goldDk];
  // ริบบิ้น
  [[-1, C.em], [1, '#2F6B4F']].forEach(([s, col]) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.15, cy + r * 0.5);
    ctx.lineTo(cx + s * r * 0.75, cy + r * 1.9);
    ctx.lineTo(cx + s * r * 0.45, cy + r * 1.7);
    ctx.lineTo(cx + s * r * 0.3, cy + r * 2.0);
    ctx.lineTo(cx - s * r * 0.25, cy + r * 0.6);
    ctx.closePath(); ctx.fill();
  });
  // หยัก
  ctx.fillStyle = dk;
  ctx.beginPath();
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2, rr = i % 2 ? r : r * 1.1;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 0.9);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, lt); g.addColorStop(1, dk);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = medal === 'เงิน' ? '#3B434B' : '#4A2E0B';
  ctx.textAlign = 'center';
  ctx.font = `700 ${r * 0.3}px ${SANS}`;
  ctx.fillText('เหรียญ', cx, cy - r * 0.02);
  ctx.font = `700 ${r * 0.36}px ${SANS}`;
  ctx.fillText(medal, cx, cy + r * 0.38);
}

function drawQr(ctx, text, x, y, size) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), q = 2, cell = size / (n + q * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = C.deep;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) ctx.fillRect(Math.floor(x + (c + q) * cell), Math.floor(y + (r + q) * cell), Math.ceil(cell), Math.ceil(cell));
  }
}

/** วาดเกียรติบัตรหนึ่งใบ คืน canvas (scale = สัดส่วนความละเอียด) */
export async function renderCert(c, ev, scale = 0.75) {
  await loadFonts();
  const [logo, sig] = await Promise.all([loadImg('./school-logo.webp'), loadImg(ev.signature)]);
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);
  frame(ctx);
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  if (logo) ctx.drawImage(logo, cx - 105, 140, 210, 210);
  ctx.fillStyle = C.em;
  ctx.font = `600 50px ${SANS}`;
  ctx.fillText(ev.host || 'โรงเรียนบ่อสุพรรณวิทยา', cx, 412);

  const tg = ctx.createLinearGradient(cx - 400, 0, cx + 400, 0);
  tg.addColorStop(0, C.goldDk); tg.addColorStop(0.5, '#D9B865'); tg.addColorStop(1, C.goldDk);
  ctx.fillStyle = tg;
  ctx.font = `700 150px ${SERIF}`;
  ctx.fillText('เกียรติบัตร', cx, 580);
  ornament(ctx, cx, 628, 330);

  const L = certLines(c);
  ctx.fillStyle = C.ink;
  ctx.font = `400 50px ${SANS}`;
  ctx.fillText('ขอมอบเกียรติบัตรฉบับนี้ไว้เพื่อแสดงว่า', cx, 712);

  ctx.fillStyle = C.em;
  fitText(ctx, certName(c), cx, 850, 112, 1700, SERIF, 700);

  ctx.fillStyle = C.ink;
  fitText(ctx, L.school, cx, 942, 54, 1700, SANS, 400);

  ctx.fillStyle = c.award ? C.goldDk : C.em;
  fitText(ctx, L.main, cx, 1048, 70, 1760, SANS, 700);

  ctx.fillStyle = C.ink;
  fitText(ctx, L.comp + ' ระดับชั้นประถมศึกษา', cx, 1136, 52, 1760, SANS, 400);
  ctx.fillStyle = C.muted;
  fitText(ctx, `ในกิจกรรม “${ev.name}” ${ev.subtitle || ''} ${ev.host || ''}`.replace(/\s+/g, ' '), cx, 1212, 44, 1760, SANS, 400);
  fitText(ctx, 'ขอให้มีความสุข ความเจริญ และประสบความสำเร็จยิ่งขึ้นไป', cx, 1274, 42, 1760, SANS, 400);
  ctx.fillStyle = C.ink;
  ctx.font = `400 44px ${SANS}`;
  ctx.fillText('ให้ไว้ ณ วันที่ ' + thaiFormalDate(ev.date), cx, 1346);

  // ลายเซ็น
  if (sig) {
    const h = 130, w = Math.min(520, sig.width * h / sig.height);
    ctx.drawImage(sig, cx - w / 2, 1376, w, h);
  }
  ctx.fillStyle = C.ink;
  ctx.font = `400 44px ${SANS}`;
  ctx.fillText(ev.signer_name ? `(${ev.signer_name})` : '(..................................................)', cx, 1556);
  fitText(ctx, ev.signer_title || '', cx, 1616, 44, 1100, SANS, 400);

  // เหรียญ (ผู้ได้รับรางวัลและครูของทีมที่ได้รางวัล)
  if (c.medal) rosette(ctx, 330, 1350, 125, c.medal);

  // QR + เลขที่
  const qs = 230, qx = W - 230 - qs - 110, qy = H - 520; // หลบกอใบไม้มุมขวาล่าง
  if (c.no && c.code) {
    drawQr(ctx, verifyUrl(c), qx, qy, qs);
    ctx.fillStyle = C.muted;
    ctx.font = `400 26px ${SANS}`;
    ctx.fillText('สแกนเพื่อตรวจสอบ', qx + qs / 2, qy + qs + 34);
    ctx.font = `600 30px ${SANS}`;
    ctx.fillText('เลขที่ ' + c.no, qx + qs / 2, qy + qs + 72);
  } else {
    ctx.fillStyle = 'rgba(138,106,31,.5)';
    ctx.font = `600 40px ${SANS}`;
    ctx.fillText('ตัวอย่าง', qx + qs / 2, qy + qs / 2);
  }
  return cv;
}

// ---------- PDF ----------
const toJpeg = cv => new Promise(r => cv.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/jpeg', 0.9));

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
