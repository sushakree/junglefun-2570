/**
 * Public.js — ข้อมูลหน้าเว็บสาธารณะ และการสมัครแข่งขัน
 * หมายเหตุ PDPA: ข้อมูลสาธารณะไม่ส่งชื่อนักเรียน/ครู/เบอร์โทร ออกไป
 */
const PUBLIC_CACHE_KEY = 'public:v1';
const STUDENT_PREFIX = ['เด็กชาย', 'เด็กหญิง'];
const TEACHER_PREFIX = ['นาย', 'นาง', 'นางสาว', 'ว่าที่ร้อยตรี', 'ว่าที่ร้อยตรีหญิง', 'ดร.'];

function clearPublicCache_() { CacheService.getScriptCache().remove(PUBLIC_CACHE_KEY); }

function compPublic_(c) {
  return {
    id: c.id, name: c.name, department: c.department, levels: String(c.levels || '').split(',').map(s => s.trim()).filter(String),
    type: c.type, min_members: num_(c.min_members, 1), max_members: num_(c.max_members, 1), max_teachers: num_(c.max_teachers, 1),
    quota_per_school: num_(c.quota_per_school, 0), max_teams_total: num_(c.max_teams_total, 0),
    time_start: c.time_start, time_end: c.time_end, report_time: c.report_time, venue: c.venue,
    description: c.description, rules: c.rules, equipment_self: c.equipment_self, equipment_provided: c.equipment_provided,
    criteria: parseJson_(c.criteria, []), prizes: c.prizes, contact_name: c.contact_name, contact_phone: c.contact_phone,
    results_published: bool_(c.results_published), sort: num_(c.sort, 99), medal_by: c.medal_by === 'rank' ? 'rank' : 'score',
    files: compFiles_(c),
  };
}

function regWindow_(cfg) {
  const now = new Date();
  const open = new Date(cfg.REG_OPEN);
  const close = new Date(cfg.REG_CLOSE);
  return { open: now >= open && now <= close, before: now < open, after: now > close };
}

function getPublic_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(PUBLIC_CACHE_KEY);
  if (hit) {
    const o = JSON.parse(hit);
    o.event.now = nowIso_();
    return o;
  }
  const cfg = config_();
  const comps = readAll_('Competitions').filter(c => bool_(c.active)).map(compPublic_).sort((a, b) => a.sort - b.sort);
  const teams = readAll_('Teams').filter(t => t.status !== 'cancelled');
  const members = readAll_('Members');
  const activeTeamIds = {};
  teams.forEach(t => { activeTeamIds[t.id] = t; });

  const byComp = {}, bySchool = {}, byDay = {};
  let students = 0, teachers = 0;
  members.forEach(m => {
    const t = activeTeamIds[m.team_id];
    if (!t) return;
    if (m.role === 'student') students++; else teachers++;
    byComp[t.comp_id] = byComp[t.comp_id] || { teams: 0, students: 0, schools: {} };
    if (m.role === 'student') byComp[t.comp_id].students++;
    bySchool[t.school_name] = bySchool[t.school_name] || { teams: 0, students: 0 };
    if (m.role === 'student') bySchool[t.school_name].students++;
  });
  teams.forEach(t => {
    byComp[t.comp_id] = byComp[t.comp_id] || { teams: 0, students: 0, schools: {} };
    byComp[t.comp_id].teams++;
    byComp[t.comp_id].schools[t.school_name] = 1;
    bySchool[t.school_name] = bySchool[t.school_name] || { teams: 0, students: 0 };
    bySchool[t.school_name].teams++;
    const day = Utilities.formatDate(new Date(t.created_at), 'Asia/Bangkok', 'yyyy-MM-dd');
    byDay[day] = (byDay[day] || 0) + 1;
  });

  comps.forEach(c => {
    const s = byComp[c.id] || { teams: 0, students: 0, schools: {} };
    c.stats = { teams: s.teams, students: s.students, schools: Object.keys(s.schools).length,
      remaining: c.max_teams_total > 0 ? Math.max(0, c.max_teams_total - s.teams) : null };
  });

  // ผลการแข่งขัน (เฉพาะรายการที่ประกาศแล้ว และเมื่อเปิดหน้าประกาศผล)
  const results = bool_(cfg.RESULTS_PUBLIC) ? publicResults_(comps, teams) : {};

  const out = {
    event: {
      name: cfg.EVENT_NAME, subtitle: cfg.EVENT_SUBTITLE, host: cfg.HOST_SCHOOL, date: cfg.EVENT_DATE,
      reg_open: cfg.REG_OPEN, reg_close: cfg.REG_CLOSE, results_public: bool_(cfg.RESULTS_PUBLIC),
      cert_public: bool_(cfg.CERT_PUBLIC), contact: cfg.CONTACT, now: nowIso_(),
      medal: { gold: num_(cfg.MEDAL_GOLD, 80), silver: num_(cfg.MEDAL_SILVER, 70), bronze: num_(cfg.MEDAL_BRONZE, 60) },
    },
    competitions: comps,
    schools: readAll_('Schools').map(s => s.name).sort((a, b) => a.localeCompare(b, 'th')),
    stats: {
      teams: teams.length, students, teachers, schools: Object.keys(bySchool).length,
      by_school: Object.keys(bySchool).map(k => ({ name: k, teams: bySchool[k].teams, students: bySchool[k].students })).sort((a, b) => b.teams - a.teams),
      by_day: Object.keys(byDay).sort().map(k => ({ date: k, teams: byDay[k] })),
    },
    results,
  };
  cache.put(PUBLIC_CACHE_KEY, JSON.stringify(out), 30);
  return out;
}

/** รหัสโรงเรียนถัดไป: ไม่ซ้ำกับรหัสที่มีในชีต (รองรับกรณีเพิ่มโรงเรียนในชีตโดยตรง) */
function nextSchoolId_() {
  const p = PropertiesService.getScriptProperties();
  const maxInSheet = readAll_('Schools').reduce((m, s) => Math.max(m, num_(String(s.id).replace(/^S/, ''), 0)), 0);
  const n = Math.max(num_(p.getProperty('SCHOOL_SEQ'), 0), maxInSheet) + 1;
  p.setProperty('SCHOOL_SEQ', String(n));
  return 'S' + String(n).padStart(3, '0');
}

/** หาโรงเรียนจากชื่อ ถ้าไม่มีให้เพิ่มใหม่ */
function findOrCreateSchool_(rawName) {
  const name = normSchool_(rawName);
  if (name.length < 2) throw userErr_('กรุณาระบุชื่อโรงเรียน');
  const key = name.replace(/\s/g, '');
  const found = readAll_('Schools').find(s => String(s.name).replace(/\s/g, '') === key);
  if (found) return found;
  const id = nextSchoolId_();
  const rec = { id, name, district: '', created_at: nowIso_() };
  append_('Schools', rec);
  return rec;
}

/** ตรวจและจัดรูปข้อมูลทีมจากฟอร์ม — ใช้ทั้งสมัครใหม่และแก้ไข */
function teamPayload_(d, comp, excludeTeamId) {
  const levels = String(comp.levels || '').split(',').map(s => s.trim()).filter(String);
  const coord_name = str_(d.coord_name, 100);
  const coord_phone = str_(d.coord_phone, 20).replace(/[^0-9]/g, '');
  if (coord_name.length < 3) throw userErr_('กรุณากรอกชื่อผู้ประสานงาน');
  if (!/^0\d{8,9}$/.test(coord_phone)) throw userErr_('เบอร์โทรศัพท์ผู้ประสานงานไม่ถูกต้อง');

  const clean = (list, role) => (Array.isArray(list) ? list : []).map(p => ({
    role, prefix: str_(p.prefix, 30), first_name: str_(p.first_name, 60), last_name: str_(p.last_name, 60),
    grade: role === 'student' ? str_(p.grade, 10) : '',
  })).filter(p => p.first_name);

  const students = clean(d.students, 'student');
  const teachers = clean(d.teachers, 'teacher');
  const minM = num_(comp.min_members, 1), maxM = num_(comp.max_members, 1), maxT = num_(comp.max_teachers, 1);
  if (students.length < minM || students.length > maxM) {
    throw userErr_(minM === maxM ? `รายการนี้ต้องมีนักเรียน ${minM} คน` : `รายการนี้ต้องมีนักเรียน ${minM}–${maxM} คน`);
  }
  if (teachers.length < 1 || teachers.length > maxT) throw userErr_(`ต้องมีครูผู้ฝึกสอน 1–${maxT} คน`);
  students.forEach((s, i) => {
    if (!s.last_name) throw userErr_(`กรุณากรอกนามสกุลนักเรียนคนที่ ${i + 1} (ถ้าไม่มีให้ใส่ -)`);
    if (STUDENT_PREFIX.indexOf(s.prefix) < 0) throw userErr_(`กรุณาเลือกคำนำหน้านักเรียนคนที่ ${i + 1}`);
    if (levels.length && levels.indexOf(s.grade) < 0) throw userErr_(`นักเรียนคนที่ ${i + 1}: รายการนี้รับเฉพาะ ${levels.join(', ')}`);
  });
  teachers.forEach((t, i) => {
    if (!t.prefix) throw userErr_(`กรุณาระบุคำนำหน้าครูคนที่ ${i + 1}`);
    if (!t.last_name) throw userErr_(`กรุณากรอกนามสกุลครูคนที่ ${i + 1}`);
  });

  // ห้ามชื่อนักเรียนซ้ำในทีมเดียวกัน และซ้ำกับทีมอื่นในรายการเดียวกัน
  const seen = {};
  students.forEach(s => {
    const k = normPerson_(s.first_name, s.last_name);
    if (seen[k]) throw userErr_(`ชื่อนักเรียน "${s.first_name} ${s.last_name}" ซ้ำกันในฟอร์ม`);
    seen[k] = 1;
  });
  checkDupStudents_(comp, seen, excludeTeamId);
  return { coord_name, coord_phone, students, teachers };
}

/** ห้ามนักเรียนคนเดียวกันอยู่สองทีมในรายการเดียวกัน — names = { ชื่อที่ normalize แล้ว: 1 } */
function checkDupStudents_(comp, names, excludeTeamId) {
  const activeTeams = {};
  readAll_('Teams').forEach(t => { if (t.comp_id === comp.id && t.status !== 'cancelled' && t.id !== excludeTeamId) activeTeams[t.id] = t; });
  readAll_('Members').forEach(m => {
    if (m.role !== 'student' || !activeTeams[m.team_id]) return;
    if (names[normPerson_(m.first_name, m.last_name)]) {
      throw userErr_(`"${m.first_name} ${m.last_name}" สมัครรายการนี้ไว้แล้ว (ทีม ${m.team_id})`);
    }
  });
}

function checkQuota_(comp, schoolId, excludeTeamId) {
  const teams = readAll_('Teams').filter(t => t.comp_id === comp.id && t.status !== 'cancelled' && t.id !== excludeTeamId);
  const quota = num_(comp.quota_per_school, 0);
  if (quota > 0 && teams.filter(t => t.school_id === schoolId).length >= quota) {
    throw userErr_(`โรงเรียนนี้ส่งรายการนี้ครบโควตาแล้ว (${quota} ทีม/คน)`);
  }
  const cap = num_(comp.max_teams_total, 0);
  if (cap > 0 && teams.length >= cap) throw userErr_('รายการนี้รับสมัครเต็มแล้ว');
}

function membersRows_(teamId, compId, p) {
  return p.students.concat(p.teachers).map((m, i) => ({
    team_id: teamId, comp_id: compId, role: m.role, prefix: m.prefix, first_name: m.first_name,
    last_name: m.last_name, grade: m.grade, seq: i + 1, cert_no: '', cert_file_id: '',
  }));
}

function register_(d) {
  if (d.website) throw userErr_('ไม่สามารถบันทึกได้'); // honeypot กันบอท
  const cfg = config_();
  const w = regWindow_(cfg);
  if (w.before) throw userErr_('ยังไม่เปิดรับสมัคร');
  if (w.after) throw userErr_('ปิดรับสมัครแล้ว');

  return withLock_(() => {
    invalidate_('Teams'); invalidate_('Members');
    const comp = readAll_('Competitions').find(c => c.id === d.comp_id && bool_(c.active));
    if (!comp) throw userErr_('ไม่พบรายการแข่งขันนี้');
    return createTeam_(comp, d, 'public', 'register');
  });
}

function nextTeamNo_(compId, schoolId) {
  return readAll_('Teams').filter(t => t.comp_id === compId && t.school_id === schoolId)
    .reduce((mx, t) => Math.max(mx, num_(t.team_no, 0)), 0) + 1;
}

/** สร้างทีมใหม่ ใช้ทั้งการสมัครหน้าเว็บและครูประจำรายการเพิ่มให้ (เรียกภายใน withLock_ แล้ว) */
function createTeam_(comp, d, user, action) {
  const p = teamPayload_(d, comp, null);
  const school = findOrCreateSchool_(d.school);
  checkQuota_(comp, school.id, null);
  const teamNo = nextTeamNo_(comp.id, school.id);
  const id = 'JF' + String(nextSeq_('TEAM_SEQ')).padStart(4, '0');
  const editCode = randCode_(6);
  const now = nowIso_();
  append_('Teams', {
    id, comp_id: comp.id, school_id: school.id, school_name: school.name, team_no: teamNo,
    coord_name: p.coord_name, coord_phone: p.coord_phone, edit_hash: sha256_(id + ':' + editCode),
    status: 'active', created_at: now, updated_at: now, total: '', rank: '', rank_manual: '', medal: '', verified: 'FALSE',
  });
  appendMany_('Members', membersRows_(id, comp.id, p));
  log_(user, action, { id, comp: comp.id, school: school.name });
  clearPublicCache_();
  return { team_id: id, edit_code: editCode, team_no: teamNo, school: school.name, comp_name: comp.name };
}

function myTeam_(d) {
  const id = str_(d.team_id, 20).toUpperCase();
  const code = str_(d.edit_code, 20).toUpperCase();
  const cache = CacheService.getScriptCache();
  const failKey = 'tfail:' + id;
  if (num_(cache.get(failKey), 0) >= 10) throw userErr_('ลองผิดหลายครั้ง กรุณารอ 10 นาที');
  const t = readAll_('Teams').find(x => x.id === id);
  if (!t || t.edit_hash !== sha256_(id + ':' + code)) {
    cache.put(failKey, String(num_(cache.get(failKey), 0) + 1), 600);
    throw userErr_('รหัสทีมหรือรหัสแก้ไขไม่ถูกต้อง');
  }
  return t;
}

function teamView_(t) {
  const comp = readAll_('Competitions').find(c => c.id === t.comp_id);
  const members = readAll_('Members').filter(m => m.team_id === t.id).sort((a, b) => num_(a.seq) - num_(b.seq));
  const pick = m => ({ prefix: m.prefix, first_name: m.first_name, last_name: m.last_name, grade: m.grade });
  return {
    id: t.id, comp_id: t.comp_id, comp_name: comp ? comp.name : '', school: t.school_name, team_no: num_(t.team_no, 1),
    coord_name: t.coord_name, coord_phone: t.coord_phone, status: t.status, created_at: t.created_at, updated_at: t.updated_at,
    students: members.filter(m => m.role === 'student').map(pick),
    teachers: members.filter(m => m.role === 'teacher').map(pick),
  };
}

function getMyTeam_(d) {
  const t = myTeam_(d);
  const v = teamView_(t);
  v.editable = regWindow_(config_()).open && t.status !== 'cancelled';
  return v;
}

function replaceMembers_(teamId, compId, p) {
  const old = readAll_('Members').filter(m => m.team_id === teamId);
  // คนเดิม (บทบาท+ชื่อเดิม) คงเลขเกียรติบัตรเดิมไว้ ไม่ให้ QR ที่พิมพ์ไปแล้วใช้ไม่ได้
  const keep = {};
  old.forEach(m => { if (m.cert_no) keep[m.role + ':' + normPerson_(m.first_name, m.last_name)] = m; });
  const rows = membersRows_(teamId, compId, p).map(r => {
    const k = keep[r.role + ':' + normPerson_(r.first_name, r.last_name)];
    return k ? Object.assign(r, { cert_no: k.cert_no, cert_code: k.cert_code }) : r;
  });
  deleteRows_('Members', old.map(m => m._row));
  appendMany_('Members', rows);
}

function updateMyTeam_(d) {
  if (!regWindow_(config_()).open) throw userErr_('หมดเวลาแก้ไขข้อมูลแล้ว กรุณาติดต่อผู้จัด');
  return withLock_(() => {
    invalidate_('Teams'); invalidate_('Members');
    const t = myTeam_(d);
    if (t.status === 'cancelled') throw userErr_('ทีมนี้ถูกยกเลิกแล้ว');
    const comp = readAll_('Competitions').find(c => c.id === t.comp_id);
    const p = teamPayload_(d, comp, t.id);
    replaceMembers_(t.id, comp.id, p);
    update_('Teams', t._row, { coord_name: p.coord_name, coord_phone: p.coord_phone, updated_at: nowIso_() });
    log_('public', 'updateMyTeam', t.id);
    clearPublicCache_();
    return getMyTeam_(d);
  });
}

function cancelMyTeam_(d) {
  if (!regWindow_(config_()).open) throw userErr_('หมดเวลายกเลิกแล้ว กรุณาติดต่อผู้จัด');
  return withLock_(() => {
    const t = myTeam_(d);
    update_('Teams', t._row, { status: 'cancelled', updated_at: nowIso_() });
    log_('public', 'cancelMyTeam', t.id);
    clearPublicCache_();
    return { ok: true };
  });
}
