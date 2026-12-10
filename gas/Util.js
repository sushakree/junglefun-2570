/**
 * Util.js — ตัวช่วยทั่วไป
 */
function userErr_(msg, code) {
  const e = new Error(msg);
  e.userFacing = true;
  e.code = code || '';
  return e;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function nowIso_() { return new Date().toISOString(); }

function bool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function num_(v, d) { const n = Number(v); return isNaN(n) || v === '' ? (d === undefined ? 0 : d) : n; }

function str_(v, max) {
  let s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

function text_(v, max) {
  let s = String(v === undefined || v === null ? '' : v).replace(/\r/g, '').trim();
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

/** ตัดคำนำหน้า "โรงเรียน"/"รร." และช่องว่างซ้ำ เพื่อใช้เทียบชื่อโรงเรียน */
function normSchool_(name) {
  return str_(name, 120).replace(/^(โรงเรียน|รร\.?)\s*/, '').trim();
}

function normPerson_(first, last) {
  return (str_(first) + ' ' + str_(last)).replace(/\s+/g, '').toLowerCase();
}

function sha256_(s) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return b.map(x => ((x + 256) % 256).toString(16).padStart(2, '0')).join('');
}

function hashPw_(pw, salt) {
  let h = salt + '|' + pw;
  for (let i = 0; i < 300; i++) h = sha256_(h + salt);
  return h;
}

function randCode_(len) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

function nextSeq_(key) {
  const p = PropertiesService.getScriptProperties();
  const n = num_(p.getProperty(key), 0) + 1;
  p.setProperty(key, String(n));
  return n;
}

function parseJson_(s, d) {
  try { return s ? JSON.parse(s) : d; } catch (e) { return d; }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw userErr_('ระบบมีผู้ใช้งานพร้อมกันจำนวนมาก กรุณาลองใหม่อีกครั้ง');
  try { return fn(); } finally { lock.releaseLock(); }
}
