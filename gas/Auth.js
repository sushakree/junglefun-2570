/**
 * Auth.js — เข้าสู่ระบบด้วย token ที่เก็บใน CacheService (หมดอายุ 6 ชั่วโมง)
 */
const SESSION_TTL = 21600;

function login_(d) {
  const username = str_(d.username, 40).toLowerCase();
  const password = String(d.password || '');
  if (!username || !password) throw userErr_('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
  const cache = CacheService.getScriptCache();
  const failKey = 'fail:' + username;
  const fails = num_(cache.get(failKey), 0);
  if (fails >= 8) throw userErr_('ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่');

  const u = readAll_('Users').find(x => String(x.username).toLowerCase() === username && bool_(x.active));
  if (!u || hashPw_(password, u.salt) !== u.hash) {
    cache.put(failKey, String(fails + 1), 600);
    throw userErr_('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }
  cache.remove(failKey);
  const session = { username: u.username, display_name: u.display_name || u.username, role: u.role, comp_ids: String(u.comp_ids || '').split(',').map(s => s.trim()).filter(String) };
  const token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  cache.put('s:' + token, JSON.stringify(session), SESSION_TTL);
  log_(u.username, 'login', '');
  return { token, user: session };
}

function logout_(token) {
  if (token) CacheService.getScriptCache().remove('s:' + token);
  return { ok: true };
}

/** ตรวจ token และสิทธิ์ คืนข้อมูลผู้ใช้ */
function auth_(token, roles) {
  const raw = token ? CacheService.getScriptCache().get('s:' + token) : null;
  if (!raw) throw userErr_('หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่', 'AUTH');
  const s = JSON.parse(raw);
  if (roles && roles.indexOf(s.role) < 0) throw userErr_('ไม่มีสิทธิ์ใช้งานส่วนนี้', 'FORBIDDEN');
  CacheService.getScriptCache().put('s:' + token, raw, SESSION_TTL);
  return s;
}

function changePassword_(me, d) {
  const u = readAll_('Users').find(x => x.username === me.username);
  if (!u || hashPw_(String(d.old_password || ''), u.salt) !== u.hash) throw userErr_('รหัสผ่านเดิมไม่ถูกต้อง');
  const pw = String(d.new_password || '');
  if (pw.length < 8) throw userErr_('รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร');
  const salt = Utilities.getUuid();
  update_('Users', u._row, { salt, hash: hashPw_(pw, salt), updated_at: nowIso_() });
  log_(me.username, 'changePassword', '');
  return { ok: true };
}
