/** escape ข้อความก่อนแทรกลง HTML ทุกครั้ง */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const TZ = 'Asia/Bangkok';
export function thDate(iso, opts = { dateStyle: 'long' }) {
  if (!iso) return '-';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00+07:00' : iso);
  if (isNaN(d)) return iso;
  return new Intl.DateTimeFormat('th-TH-u-nu-latn', { timeZone: TZ, ...opts }).format(d);
}
export function thDateTime(iso) { return thDate(iso, { dateStyle: 'medium', timeStyle: 'short' }) + ' น.'; }
export function num(n) { return new Intl.NumberFormat('th-TH-u-nu-latn').format(n || 0); }

export function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  // dialog ที่เปิดอยู่จะอยู่ชั้นบนสุด (top layer) ต้องวาง toast ไว้ใน dialog ไม่งั้นจะถูกบัง
  const dlg = [...document.querySelectorAll('dialog[open]')].pop();
  let host = document.getElementById('toast');
  if (dlg) {
    host = dlg.querySelector(':scope > .toast-host');
    if (!host) { host = document.createElement('div'); host.className = 'toast-host'; dlg.append(host); }
  }
  host.append(el);
  setTimeout(() => el.remove(), type === 'err' ? 6000 : 3500);
}

/** เปิด dialog จาก HTML แล้วคืน element ไว้ผูก event */
export function modal(title, bodyHtml, { wide = false } = {}) {
  const d = document.createElement('dialog');
  if (wide) d.style.width = 'min(1040px, calc(100% - 24px))';
  d.innerHTML = `<div class="dlg-head"><h3>${esc(title)}</h3><button class="x" aria-label="ปิด">×</button></div><div class="dlg-body">${bodyHtml}</div>`;
  document.body.append(d);
  d.querySelector('.x').onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}

export function confirmBox(title, text, okLabel = 'ยืนยัน', danger = false) {
  return new Promise(resolve => {
    const d = modal(title, `<p>${esc(text)}</p><div class="btn-row" style="justify-content:flex-end">
      <button class="btn subtle" data-a="no">${okLabel.startsWith('ยกเลิก') ? 'ไม่ยกเลิก' : 'ยกเลิก'}</button><button class="btn ${danger ? 'danger' : ''}" data-a="yes">${esc(okLabel)}</button></div>`);
    let v = false;
    d.querySelector('[data-a=yes]').onclick = () => { v = true; d.close(); };
    d.querySelector('[data-a=no]').onclick = () => d.close();
    d.addEventListener('close', () => resolve(v));
  });
}

export function regState(ev) {
  const now = Date.now();
  const open = new Date(ev.reg_open).getTime();
  const close = new Date(ev.reg_close).getTime();
  if (now < open) return { key: 'before', label: 'เปิดรับสมัคร ' + thDate(ev.reg_open), target: ev.reg_open };
  if (now > close) return { key: 'after', label: 'ปิดรับสมัครแล้ว' };
  return { key: 'open', label: 'เปิดรับสมัครถึง ' + thDate(ev.reg_close), target: ev.reg_close };
}

export function fullName(p) { return `${p.prefix || ''}${p.first_name || ''} ${p.last_name || ''}`.trim(); }

export function downloadCsv(filename, rows) {
  // เลขที่ขึ้นต้นด้วย 0 (เบอร์โทร) เขียนเป็น ="0812..." ไม่ให้ Excel ตัดเลข 0 หน้าออก
  const cell = c => {
    const s = String(c ?? '');
    return /^0\d{5,}$/.test(s) ? `"=""${s}"""` : `"${s.replace(/"/g, '""')}"`;
  };
  const csv = rows.map(r => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function busy(btn, on, label) {
  if (!btn) return;
  if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || 'กำลังบันทึก…'; }
  else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}

export function medalHtml(m) {
  const map = { 'ทอง': 'gold', 'เงิน': 'silver', 'ทองแดง': 'bronze' };
  if (m === 'เข้าร่วม') return '<span class="medal join">เกียรติบัตรเข้าร่วม</span>';
  if (m === 'ไม่มาแข่ง') return '<span class="medal absent">ไม่มาแข่ง</span>';
  if (!m) return '';
  return `<span class="medal ${map[m] || 'join'}">${map[m] ? 'เหรียญ' + esc(m) : esc(m)}</span>`;
}

// ---------- ผลการแข่งขัน ----------
export const MEDALS = ['ทอง', 'เงิน', 'ทองแดง', 'เข้าร่วม'];
export const ABSENT = 'ไม่มาแข่ง';

export function rankLabel(r) {
  if (!r) return '-';
  return r === 1 ? 'ชนะเลิศ' : r === 2 ? 'รองชนะเลิศอันดับ 1' : r === 3 ? 'รองชนะเลิศอันดับ 2' : `อันดับ ${r}`;
}

/**
 * คำนวณผลแบบเดียวกับเซิร์ฟเวอร์ (gas/Scores.js recompute_) เพื่อแสดงตัวอย่างก่อนบันทึก
 * rows: [{ id, scores: [n|null], rank_manual, medal_manual }] → { [id]: { total, pct, rank, finalRank, medal } }
 */
export function computeResults(comp, rows, cfg) {
  const full = (comp.criteria || []).reduce((s, c) => s + Number(c.max || 0), 0);
  const out = {};
  const list = rows.map(r => {
    const absent = r.medal_manual === ABSENT;
    const vals = (r.scores || []).filter(v => v !== null && v !== '' && v !== undefined).map(Number);
    const complete = vals.length && vals.length === (comp.criteria || []).length;
    const total = !absent && complete ? Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100 : null;
    return { r, absent, total, pct: total !== null && full > 0 ? Math.round(total / full * 10000) / 100 : null };
  });
  const ranked = list.filter(x => x.total !== null).sort((a, b) => b.total - a.total);
  ranked.forEach((x, i) => { x.rank = i > 0 && x.total === ranked[i - 1].total ? ranked[i - 1].rank : i + 1; });
  list.forEach(x => {
    const manual = x.absent ? 0 : Number(x.r.rank_manual) || 0;
    const finalRank = manual || x.rank || 0;
    let medal = '';
    if (x.absent) medal = ABSENT;
    else if (MEDALS.includes(x.r.medal_manual)) medal = x.r.medal_manual;
    else if (comp.medal_by === 'rank') medal = finalRank ? (['ทอง', 'เงิน', 'ทองแดง'][finalRank - 1] || 'เข้าร่วม') : '';
    else if (x.pct !== null) medal = x.pct >= cfg.gold ? 'ทอง' : x.pct >= cfg.silver ? 'เงิน' : x.pct >= cfg.bronze ? 'ทองแดง' : 'เข้าร่วม';
    out[x.r.id] = { total: x.total, pct: x.pct, rank: x.rank || null, finalRank: finalRank || null, medal };
  });
  return out;
}

/** สรุปเหรียญรายโรงเรียน จาก results ของหน้าประกาศผล { compId: [{school, medal}] } */
export function medalTally(results) {
  const t = {};
  Object.values(results).flat().forEach(x => {
    const s = t[x.school] = t[x.school] || { school: x.school, gold: 0, silver: 0, bronze: 0, join: 0 };
    if (x.medal === 'ทอง') s.gold++; else if (x.medal === 'เงิน') s.silver++; else if (x.medal === 'ทองแดง') s.bronze++; else if (x.medal === 'เข้าร่วม') s.join++;
  });
  return Object.values(t).sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || b.join - a.join || a.school.localeCompare(b.school, 'th'));
}

/** เปิดหน้าต่างใหม่สำหรับพิมพ์ (ใบให้คะแนน/สรุปผล) */
export function printDoc(title, bodyHtml) {
  const w = window.open('', '_blank');
  if (!w) { toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตป๊อปอัป', 'err'); return; }
  w.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: 'Noto Sans Thai', Tahoma, sans-serif; font-size: 13px; color: #000; margin: 0; }
    h1 { font-size: 18px; margin: 0 0 2px; text-align: center; } h2 { font-size: 15px; margin: 0 0 10px; text-align: center; font-weight: 400; }
    table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #444; padding: 5px 6px; vertical-align: top; }
    th { background: #eee; } td.n { text-align: center; } .sm { font-size: 11px; color: #333; }
    .sign { display: flex; justify-content: space-around; margin-top: 36px; text-align: center; }
    .sign div { width: 30%; } .page { page-break-after: always; } .page:last-child { page-break-after: auto; }
  </style></head><body>${bodyHtml}<script>document.fonts.ready.then(() => setTimeout(() => print(), 300));<\/script></body></html>`);
  w.document.close();
}
