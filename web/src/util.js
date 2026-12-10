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
  document.getElementById('toast').append(el);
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
      <button class="btn subtle" data-a="no">ยกเลิก</button><button class="btn ${danger ? 'danger' : ''}" data-a="yes">${esc(okLabel)}</button></div>`);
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
  const csv = rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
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
  if (!m) return '';
  return `<span class="medal ${map[m] || 'join'}">${map[m] ? 'เหรียญ' + esc(m) : esc(m)}</span>`;
}
