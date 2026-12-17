/**
 * Certs.js — เกียรติบัตร 3 แบบ (ผู้ได้รับรางวัล / ผู้เข้าร่วม / ครูผู้ฝึกสอน) และการตรวจสอบผ่าน QR
 *
 * ไฟล์เกียรติบัตรวาดในเบราว์เซอร์ (web/src/cert.js) ไม่เก็บไฟล์ใน Drive
 * เซิร์ฟเวอร์ทำหน้าที่ออกเลขที่ + รหัสตรวจสอบ และส่งข้อมูลสำหรับวาดเท่านั้น
 * - ออกเลขอัตโนมัติเมื่อ admin กด "ประกาศผล" (ทุกคนในทีมที่มาแข่ง ทั้งนักเรียนและครู)
 * - เลขที่: JF70-0001 (70 = 2 หลักท้ายของ พ.ศ. วันจัดงาน) · รหัสตรวจสอบ 6 ตัว อยู่ใน QR เท่านั้น
 *   เพื่อไม่ให้ใครไล่เลขที่แล้วดูชื่อเด็กได้
 */
const MEDAL_TIERS = ['ทอง', 'เงิน', 'ทองแดง'];

function certYear_(cfg) {
  const y = Number(String(cfg.EVENT_DATE || '').slice(0, 4));
  return y ? String(y + 543).slice(-2) : '70';
}

function certEvent_(cfg) {
  return {
    name: cfg.EVENT_NAME, subtitle: cfg.EVENT_SUBTITLE, host: cfg.HOST_SCHOOL,
    date: cfg.CERT_DATE || cfg.EVENT_DATE, signer_name: cfg.CERT_SIGNER_NAME, signer_title: cfg.CERT_SIGNER_TITLE,
    signature: cfg.CERT_SIGNATURE || '',
  };
}

/** ทีมที่มีสิทธิ์ได้เกียรติบัตร: ไม่ยกเลิก ยืนยันผลแล้ว รายการประกาศผลแล้ว และมาแข่ง */
function certTeamOk_(t, comp) {
  return comp && bool_(comp.results_published) && t.status !== 'cancelled' && bool_(t.verified)
    && t.medal && t.medal !== ABSENT;
}

/** ออกเลขที่ให้สมาชิกที่ยังไม่มี (เรียกภายใน withLock_ แล้ว) คืนจำนวนที่ออกใหม่ */
function issueCerts_(compIds) {
  invalidate_('Teams'); invalidate_('Members'); invalidate_('Competitions');
  const comps = {};
  readAll_('Competitions').forEach(c => { comps[c.id] = c; });
  const teams = {};
  readAll_('Teams').forEach(t => { if ((!compIds || compIds.indexOf(t.comp_id) >= 0) && certTeamOk_(t, comps[t.comp_id])) teams[t.id] = t; });
  const yy = certYear_(config_());
  const need = readAll_('Members').filter(m => teams[m.team_id] && !m.cert_no)
    .sort((a, b) => String(a.team_id).localeCompare(String(b.team_id)) || (a.role === b.role ? 0 : a.role === 'student' ? -1 : 1) || num_(a.seq) - num_(b.seq));
  if (!need.length) return 0;
  // เลขถัดไปนับจากเลขสูงสุดที่มีอยู่จริงในชีต (ลบข้อมูลทดสอบแล้วเลขจะเริ่มใหม่ ไม่ข้ามเลข)
  const p = PropertiesService.getScriptProperties();
  const prefix = 'JF' + yy + '-';
  let seq = readAll_('Members').reduce((mx, m) => String(m.cert_no).indexOf(prefix) === 0 ? Math.max(mx, num_(String(m.cert_no).slice(prefix.length), 0)) : mx, 0);
  const patches = need.map(m => {
    seq++;
    return { row: m._row, obj: { cert_no: 'JF' + yy + '-' + String(seq).padStart(4, '0'), cert_code: randCode_(6) } };
  });
  p.setProperty('CERT_SEQ', String(seq));
  patchRows_('Members', patches);
  return patches.length;
}

function rankText_(r) {
  return r === 1 ? 'ชนะเลิศ' : r === 2 ? 'รองชนะเลิศอันดับ 1' : r === 3 ? 'รองชนะเลิศอันดับ 2' : '';
}

/** ข้อมูลเกียรติบัตรหนึ่งใบ (ข้อความรางวัลคำนวณจากผลปัจจุบัน) */
function certRecord_(m, t, comp) {
  const win = MEDAL_TIERS.indexOf(t.medal) >= 0;
  const rank = num_(t.rank_manual || t.rank, 0);
  const award = win ? ('รางวัลเหรียญ' + t.medal + (rankText_(rank) ? ' ' + rankText_(rank) : '')) : '';
  const coach = m.role === 'teacher';
  return {
    no: m.cert_no, code: m.cert_code, team_id: t.id,
    type: coach ? 'coach' : win ? 'winner' : 'participant',
    prefix: m.prefix, first_name: m.first_name, last_name: m.last_name, grade: m.grade || '',
    school: t.school_name, comp: comp.name, medal: win ? t.medal : '', rank: rank || null, award,
  };
}

/** รายการเกียรติบัตรตามเงื่อนไขทีม */
function certsFor_(teamFilter) {
  const comps = {};
  readAll_('Competitions').forEach(c => { comps[c.id] = c; });
  const teams = {};
  readAll_('Teams').forEach(t => { if (certTeamOk_(t, comps[t.comp_id]) && teamFilter(t)) teams[t.id] = t; });
  return readAll_('Members').filter(m => teams[m.team_id] && m.cert_no)
    .sort((a, b) => String(a.cert_no).localeCompare(String(b.cert_no)))
    .map(m => certRecord_(m, teams[m.team_id], comps[teams[m.team_id].comp_id]));
}

/** สาธารณะ: ตรวจสอบเกียรติบัตรจาก QR (เลขที่ + รหัส) — ไม่ขึ้นกับสวิตช์เปิดดาวน์โหลด */
function verifyCert_(d) {
  const no = str_(d.no, 20).toUpperCase();
  const code = str_(d.code, 10).toUpperCase();
  if (!no || !code) throw userErr_('กรุณากรอกเลขที่และรหัสตรวจสอบ');
  const cache = CacheService.getScriptCache();
  const failKey = 'vfail:' + no;
  if (num_(cache.get(failKey), 0) >= 10) throw userErr_('ลองผิดหลายครั้ง กรุณารอ 10 นาที');
  const m = readAll_('Members').find(x => String(x.cert_no).toUpperCase() === no);
  if (!m || String(m.cert_code).toUpperCase() !== code) {
    cache.put(failKey, String(num_(cache.get(failKey), 0) + 1), 600);
    return { valid: false, reason: 'ไม่พบเกียรติบัตรเลขที่นี้ หรือรหัสตรวจสอบไม่ถูกต้อง' };
  }
  const t = readAll_('Teams').find(x => x.id === m.team_id);
  const comp = t && readAll_('Competitions').find(c => c.id === t.comp_id);
  if (!t || !certTeamOk_(t, comp)) return { valid: false, reason: 'เกียรติบัตรนี้ถูกระงับชั่วคราว (อยู่ระหว่างตรวจสอบผลการแข่งขัน)' };
  const r = certRecord_(m, t, comp);
  delete r.code; delete r.team_id;
  return { valid: true, cert: r, event: { name: config_().EVENT_NAME, host: config_().HOST_SCHOOL, date: certEvent_(config_()).date } };
}

/**
 * สาธารณะ: ดาวน์โหลดเกียรติบัตรของตัวเอง (เมื่อเปิด CERT_PUBLIC)
 * ยืนยันตัวตนด้วย รหัสทีม + รหัสแก้ไข  หรือ  ชื่อโรงเรียน + เบอร์โทรผู้ประสานงาน (ได้ทุกทีมที่ใช้เบอร์นั้น)
 */
function myCerts_(d) {
  const cfg = config_();
  if (!bool_(cfg.CERT_PUBLIC)) throw userErr_('ยังไม่เปิดให้ดาวน์โหลดเกียรติบัตร');
  let filter;
  if (d.team_id) {
    const t = myTeam_(d);
    filter = x => x.id === t.id;
  } else {
    const school = normSchool_(d.school).replace(/\s/g, '');
    const phone = str_(d.phone, 20).replace(/[^0-9]/g, '');
    if (school.length < 2 || phone.length < 9) throw userErr_('กรุณากรอกชื่อโรงเรียนและเบอร์โทรผู้ประสานงานให้ครบ');
    const cache = CacheService.getScriptCache();
    const failKey = 'cfail:' + school;
    if (num_(cache.get(failKey), 0) >= 10) throw userErr_('ลองผิดหลายครั้ง กรุณารอ 10 นาที');
    filter = x => String(x.school_name).replace(/\s/g, '') === school && String(x.coord_phone) === phone;
    if (!readAll_('Teams').some(filter)) {
      cache.put(failKey, String(num_(cache.get(failKey), 0) + 1), 600);
      throw userErr_('ไม่พบทีมของโรงเรียนนี้ที่ใช้เบอร์โทรนี้ — ตรวจสอบชื่อโรงเรียนและเบอร์ผู้ประสานงานที่ใช้ตอนสมัคร');
    }
  }
  const certs = certsFor_(filter);
  return { event: certEvent_(cfg), certs };
}

/** เจ้าหน้าที่: เกียรติบัตรทั้งรายการ (ครูเฉพาะรายการที่รับผิดชอบ) */
function certData_(me, d) {
  const ids = (Array.isArray(d.comp_ids) ? d.comp_ids : [d.comp_id]).filter(Boolean);
  ids.forEach(id => compOrThrow_(me, id));
  return { event: certEvent_(config_()), certs: certsFor_(t => ids.indexOf(t.comp_id) >= 0) };
}

/** admin: ออกเลขให้รายการที่ประกาศผลแล้วแต่ยังไม่มีเลข (เช่น ประกาศก่อนอัปเดตระบบ) */
function issueCertsAdmin_(me, d) {
  return withLock_(() => {
    const n = issueCerts_(Array.isArray(d.comp_ids) && d.comp_ids.length ? d.comp_ids : null);
    log_(me.username, 'issueCerts', String(n));
    return { issued: n };
  });
}

/** admin: สรุปจำนวนเกียรติบัตรรายรายการ */
function certSummary_() {
  const comps = {};
  readAll_('Competitions').forEach(c => { comps[c.id] = c; });
  const teams = {};
  readAll_('Teams').forEach(t => { if (certTeamOk_(t, comps[t.comp_id])) teams[t.id] = t; });
  const out = {};
  readAll_('Members').forEach(m => {
    const t = teams[m.team_id];
    if (!t) return;
    const s = out[t.comp_id] = out[t.comp_id] || { winner: 0, participant: 0, coach: 0, pending: 0 };
    if (!m.cert_no) { s.pending++; return; }
    s[certRecord_(m, t, comps[t.comp_id]).type]++;
  });
  return out;
}
