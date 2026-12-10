import { API_URL } from './config.js';

const SKEY = 'jf_session';

export const session = {
  get() { try { return JSON.parse(sessionStorage.getItem(SKEY)) || null; } catch { return null; } },
  set(s) { sessionStorage.setItem(SKEY, JSON.stringify(s)); },
  clear() { sessionStorage.removeItem(SKEY); },
};

/** เรียก API บน GAS — ใช้ text/plain เพื่อไม่ให้เกิด CORS preflight */
export async function api(action, data = {}) {
  const s = session.get();
  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, data, token: s?.token || '' }),
      redirect: 'follow',
    });
  } catch {
    throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
  }
  let j;
  try { j = await res.json(); } catch { throw new Error('เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง กรุณาลองใหม่'); }
  if (!j.ok) {
    if (j.code === 'AUTH') { session.clear(); }
    const e = new Error(j.error || 'เกิดข้อผิดพลาด');
    e.code = j.code;
    throw e;
  }
  return j.data;
}

const LKEY = 'jf_public_v1';
let pub = null, pubAt = 0, pending = null;

function fetchPublic() {
  if (!pending) {
    pending = api('getPublic').then(d => {
      pub = d; pubAt = Date.now();
      try { localStorage.setItem(LKEY, JSON.stringify({ at: pubAt, d })); } catch { /* storage เต็ม/ปิดอยู่ */ }
      return d;
    }).finally(() => { pending = null; });
  }
  return pending;
}

/**
 * ข้อมูลสาธารณะ: cache 30 วินาทีในหน่วยความจำ
 * เปิดเว็บครั้งแรก ใช้ข้อมูลที่เคยโหลดไว้ (ไม่เกิน 1 ชั่วโมง) แสดงทันที แล้วดึงใหม่เบื้องหลัง เพราะ GAS ตอบช้าตอนเริ่ม
 */
export async function getPublic(force = false) {
  if (!force && pub && Date.now() - pubAt < 30000) return pub;
  if (!force && !pub) {
    try {
      const c = JSON.parse(localStorage.getItem(LKEY));
      if (c && Date.now() - c.at < 3600e3) { pub = c.d; pubAt = 0; fetchPublic().catch(() => {}); return pub; }
    } catch { /* ignore */ }
  }
  return fetchPublic();
}
export function invalidatePublic() { pubAt = 0; }
