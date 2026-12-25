/**
 * Admin.js — งานของผู้ดูแลระบบและครูประจำรายการ
 */
function teamsWithMembers_(filterFn) {
  const members = readAll_('Members');
  const scores = {};
  readAll_('Scores').forEach(s => { scores[s.team_id] = s; });
  const byTeam = {};
  members.forEach(m => { (byTeam[m.team_id] = byTeam[m.team_id] || []).push(m); });
  const pick = m => ({ prefix: m.prefix, first_name: m.first_name, last_name: m.last_name, grade: m.grade });
  return readAll_('Teams').filter(filterFn || (() => true)).map(t => {
    const ms = (byTeam[t.id] || []).sort((a, b) => num_(a.seq) - num_(b.seq));
    return {
      id: t.id, comp_id: t.comp_id, school_id: t.school_id, school: t.school_name, team_no: num_(t.team_no, 1),
      coord_name: t.coord_name, coord_phone: t.coord_phone, status: t.status, created_at: t.created_at, updated_at: t.updated_at,
      total: t.total === '' ? null : num_(t.total), percent: t.percent === '' ? null : num_(t.percent),
      rank: num_(t.rank, 0) || null, rank_manual: num_(t.rank_manual, 0) || null, medal: t.medal, medal_manual: t.medal_manual || '',
      verified: bool_(t.verified), scores: scores[t.id] ? parseJson_(scores[t.id].scores, []) : [],
      scored_by: scores[t.id] ? scores[t.id].updated_by : '', scored_at: scores[t.id] ? scores[t.id].updated_at : '',
      students: ms.filter(m => m.role === 'student').map(pick),
      teachers: ms.filter(m => m.role === 'teacher').map(pick),
    };
  });
}

function compAdmin_(c) {
  const o = compPublic_(c);
  o.active = bool_(c.active);
  o.updated_at = c.updated_at;
  return o;
}

function adminData_(me) {
  return {
    me,
    config: config_(),
    competitions: readAll_('Competitions').map(compAdmin_).sort((a, b) => a.sort - b.sort),
    teams: teamsWithMembers_(),
    schools: readAll_('Schools').map(s => ({ id: s.id, name: s.name, district: s.district })),
    users: readAll_('Users').map(u => ({ username: u.username, display_name: u.display_name, role: u.role, comp_ids: u.comp_ids, active: bool_(u.active) })),
    cert_summary: certSummary_(),
  };
}

function staffData_(me) {
  const all = me.role === 'admin';
  const comps = readAll_('Competitions').filter(c => all || me.comp_ids.indexOf(c.id) >= 0).map(compAdmin_);
  const ids = comps.map(c => c.id);
  const cfg = config_();
  return {
    me, competitions: comps, teams: teamsWithMembers_(t => ids.indexOf(t.comp_id) >= 0 && t.status !== 'cancelled'),
    cancelled: teamsWithMembers_(t => ids.indexOf(t.comp_id) >= 0 && t.status === 'cancelled'),
    schools: readAll_('Schools').map(s => s.name).sort((a, b) => a.localeCompare(b, 'th')),
    event: { name: cfg.EVENT_NAME, host: cfg.HOST_SCHOOL, date: cfg.EVENT_DATE },
    medal: { gold: num_(cfg.MEDAL_GOLD, 80), silver: num_(cfg.MEDAL_SILVER, 70), bronze: num_(cfg.MEDAL_BRONZE, 60) },
  };
}

function saveCompetition_(me, d) {
  const name = str_(d.name, 120);
  if (!name) throw userErr_('กรุณาระบุชื่อรายการ');
  const criteria = (Array.isArray(d.criteria) ? d.criteria : [])
    .map(c => ({ name: str_(c.name, 120), max: num_(c.max, 0) })).filter(c => c.name && c.max > 0);
  const levels = (Array.isArray(d.levels) ? d.levels : String(d.levels || '').split(',')).map(s => str_(s, 10)).filter(String);
  const minM = Math.max(1, num_(d.min_members, 1));
  const maxM = Math.max(minM, num_(d.max_members, minM));
  const rec = {
    name, department: str_(d.department, 120), levels: levels.join(','), type: maxM > 1 ? 'ทีม' : 'เดี่ยว',
    min_members: minM, max_members: maxM, max_teachers: Math.max(1, num_(d.max_teachers, 1)),
    quota_per_school: Math.max(0, num_(d.quota_per_school, 1)), max_teams_total: Math.max(0, num_(d.max_teams_total, 0)),
    time_start: str_(d.time_start, 10), time_end: str_(d.time_end, 10), report_time: str_(d.report_time, 10),
    venue: str_(d.venue, 200), description: text_(d.description, 3000), rules: text_(d.rules, 5000),
    equipment_self: text_(d.equipment_self, 2000), equipment_provided: text_(d.equipment_provided, 2000),
    criteria: JSON.stringify(criteria), prizes: text_(d.prizes, 1000), contact_name: str_(d.contact_name, 100),
    contact_phone: str_(d.contact_phone, 30), active: d.active === false ? 'FALSE' : 'TRUE',
    sort: num_(d.sort, 99), updated_at: nowIso_(), medal_by: d.medal_by === 'rank' ? 'rank' : 'score',
  };
  return withLock_(() => {
    const cur = d.id ? readAll_('Competitions').find(c => c.id === d.id) : null;
    if (me.role !== 'admin') {
      // ครูประจำรายการ: แก้ได้เฉพาะรายการที่ได้รับมอบหมาย ไม่เปลี่ยนสถานะเปิด/ปิด ลำดับ และกลุ่มสาระ
      if (!cur) throw userErr_('ครูประจำรายการเพิ่มรายการใหม่ไม่ได้ — ติดต่อผู้ดูแลระบบ', 'FORBIDDEN');
      compOrThrow_(me, cur.id);
      rec.active = bool_(cur.active) ? 'TRUE' : 'FALSE';
      rec.sort = cur.sort;
      rec.department = cur.department;
    }
    if (cur) {
      update_('Competitions', cur._row, rec);
      rec.id = cur.id;
    } else {
      rec.results_published = 'FALSE';
      rec.id = 'C' + String(nextSeq_('COMP_SEQ')).padStart(2, '0');
      append_('Competitions', rec);
    }
    log_(me.username, cur ? 'updateCompetition' : 'createCompetition', { id: rec.id, name });
    if (cur) recompute_(rec.id); // เกณฑ์/วิธีให้เหรียญอาจเปลี่ยน
    clearPublicCache_();
    return compAdmin_(readAll_('Competitions').find(c => c.id === rec.id));
  });
}

function deleteCompetition_(me, d) {
  return withLock_(() => {
    const c = readAll_('Competitions').find(x => x.id === d.id);
    if (!c) throw userErr_('ไม่พบรายการ');
    const used = readAll_('Teams').some(t => t.comp_id === c.id && t.status !== 'cancelled');
    if (used) throw userErr_('รายการนี้มีผู้สมัครแล้ว ลบไม่ได้ — ให้ปิดการใช้งานแทน');
    deleteRows_('Competitions', [c._row]);
    log_(me.username, 'deleteCompetition', c.id);
    clearPublicCache_();
    return { ok: true };
  });
}

function saveSchool_(me, d) {
  const name = normSchool_(d.name);
  if (name.length < 2) throw userErr_('กรุณาระบุชื่อโรงเรียน');
  return withLock_(() => {
    const dup = readAll_('Schools').find(s => s.name.replace(/\s/g, '') === name.replace(/\s/g, '') && s.id !== d.id);
    if (dup) throw userErr_('มีโรงเรียนชื่อนี้แล้ว');
    const cur = d.id ? readAll_('Schools').find(s => s.id === d.id) : null;
    if (cur) {
      update_('Schools', cur._row, { name, district: str_(d.district, 100) });
      readAll_('Teams').filter(t => t.school_id === cur.id).forEach(t => update_('Teams', t._row, { school_name: name }));
    } else {
      append_('Schools', { id: nextSchoolId_(), name, district: str_(d.district, 100), created_at: nowIso_() });
    }
    log_(me.username, 'saveSchool', name);
    clearPublicCache_();
    return { ok: true };
  });
}

function deleteSchool_(me, d) {
  return withLock_(() => {
    const s = readAll_('Schools').find(x => x.id === d.id);
    if (!s) throw userErr_('ไม่พบโรงเรียน');
    if (readAll_('Teams').some(t => t.school_id === s.id)) throw userErr_('โรงเรียนนี้มีทีมสมัครแล้ว ลบไม่ได้');
    deleteRows_('Schools', [s._row]);
    log_(me.username, 'deleteSchool', s.name);
    clearPublicCache_();
    return { ok: true };
  });
}

function saveUser_(me, d) {
  const username = str_(d.username, 40).toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw userErr_('ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - อย่างน้อย 3 ตัว');
  const role = d.role === 'admin' ? 'admin' : 'staff';
  const comp_ids = (Array.isArray(d.comp_ids) ? d.comp_ids : []).map(s => str_(s, 20)).filter(String).join(',');
  return withLock_(() => {
    const cur = readAll_('Users').find(u => u.username === username);
    const rec = { username, display_name: str_(d.display_name, 100) || username, role, comp_ids, active: d.active === false ? 'FALSE' : 'TRUE', updated_at: nowIso_() };
    if (d.password) {
      if (String(d.password).length < 8) throw userErr_('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร');
      rec.salt = Utilities.getUuid();
      rec.hash = hashPw_(String(d.password), rec.salt);
    } else if (!cur) {
      throw userErr_('กรุณากำหนดรหัสผ่านสำหรับผู้ใช้ใหม่');
    }
    if (cur) {
      if (cur.username === me.username && (role !== 'admin' || rec.active === 'FALSE')) throw userErr_('ไม่สามารถลดสิทธิ์หรือปิดบัญชีของตัวเองได้');
      update_('Users', cur._row, rec);
    } else {
      append_('Users', rec);
    }
    log_(me.username, 'saveUser', username);
    return { ok: true };
  });
}

function deleteUser_(me, d) {
  return withLock_(() => {
    const u = readAll_('Users').find(x => x.username === d.username);
    if (!u) throw userErr_('ไม่พบผู้ใช้');
    if (u.username === me.username) throw userErr_('ลบบัญชีของตัวเองไม่ได้');
    deleteRows_('Users', [u._row]);
    log_(me.username, 'deleteUser', u.username);
    return { ok: true };
  });
}

function saveConfig_(me, d) {
  const allowed = CONFIG_DEFAULTS.map(r => r[0]);
  return withLock_(() => {
    Object.keys(d || {}).filter(k => allowed.indexOf(k) >= 0).forEach(k => {
      const val = text_(d[k], k === 'CERT_SIGNATURE' ? 45000 : 500);
      if ((k === 'REG_OPEN' || k === 'REG_CLOSE') && isNaN(new Date(val).getTime())) throw userErr_('รูปแบบวันเวลาไม่ถูกต้อง: ' + k);
      if (k === 'CERT_SIGNATURE' && val && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) throw userErr_('ไฟล์ลายเซ็นไม่ถูกต้อง หรือใหญ่เกินไป');
      const cur = readAll_('Config').find(r => r.key === k);
      if (cur) update_('Config', cur._row, { value: val });
      else append_('Config', { key: k, value: val, note: (CONFIG_DEFAULTS.find(r => r[0] === k) || [])[2] || '' });
    });
    delete _db._cfg;
    log_(me.username, 'saveConfig', Object.keys(d || {}).join(','));
    clearPublicCache_();
    return config_();
  });
}

/** รายการของทีม + ตรวจสิทธิ์: ครูจัดการได้เฉพาะรายการของตน และต้องยังไม่ยืนยันผล */
function teamComp_(me, compId) {
  const comp = compOrThrow_(me, compId);
  if (me.role !== 'admin' && compVerified_(comp.id)) throw userErr_('รายการนี้ยืนยันผลแล้ว แก้รายชื่อไม่ได้ — ติดต่อผู้ดูแลระบบเพื่อปลดล็อก');
  return comp;
}

function compVerified_(compId) {
  return readAll_('Teams').some(t => t.comp_id === compId && t.status !== 'cancelled' && bool_(t.verified));
}

/** ครูประจำรายการ/admin เพิ่มทีมให้โรงเรียน (ไม่ติดช่วงเวลารับสมัคร แต่ยังตรวจโควตาและจำนวนรับ) */
function addTeam_(me, d) {
  return withLock_(() => {
    invalidate_('Teams'); invalidate_('Members');
    const comp = teamComp_(me, d.comp_id);
    if (compVerified_(comp.id)) throw userErr_('รายการนี้ยืนยันผลแล้ว ต้องปลดล็อกผลก่อนจึงเพิ่มทีมได้');
    return createTeam_(comp, d, me.username, 'addTeam');
  });
}

/** admin และครูประจำรายการแก้ข้อมูลทีมได้ ไม่ติดช่วงเวลารับสมัคร */
function adminSaveTeam_(me, d) {
  return withLock_(() => {
    invalidate_('Teams'); invalidate_('Members');
    const t = readAll_('Teams').find(x => x.id === d.id);
    if (!t) throw userErr_('ไม่พบทีม');
    const comp = teamComp_(me, t.comp_id);
    const p = teamPayload_(d, comp, t.id);
    const patch = { coord_name: p.coord_name, coord_phone: p.coord_phone, updated_at: nowIso_() };
    if (d.school && normSchool_(d.school) !== t.school_name) {
      const s = findOrCreateSchool_(d.school);
      if (s.id !== t.school_id) {
        if (me.role !== 'admin' && t.status !== 'cancelled') checkQuota_(comp, s.id, t.id);
        patch.school_id = s.id;
        patch.school_name = s.name;
        patch.team_no = nextTeamNo_(comp.id, s.id);
      }
    }
    replaceMembers_(t.id, comp.id, p);
    update_('Teams', t._row, patch);
    log_(me.username, 'adminSaveTeam', t.id);
    clearPublicCache_();
    return { ok: true };
  });
}

function setTeamStatus_(me, d) {
  const status = d.status === 'cancelled' ? 'cancelled' : 'active';
  return withLock_(() => {
    const t = readAll_('Teams').find(x => x.id === d.id);
    if (!t) throw userErr_('ไม่พบทีม');
    const comp = teamComp_(me, t.comp_id);
    if (status === 'active') {
      checkQuota_(comp, t.school_id, t.id);
      const names = {};
      readAll_('Members').forEach(m => { if (m.team_id === t.id && m.role === 'student') names[normPerson_(m.first_name, m.last_name)] = 1; });
      checkDupStudents_(comp, names, t.id);
    }
    update_('Teams', t._row, { status, updated_at: nowIso_() });
    recompute_(comp.id); // จำนวนทีมเปลี่ยน อันดับอาจเลื่อน
    log_(me.username, 'setTeamStatus', t.id + ' → ' + status);
    clearPublicCache_();
    return { ok: true };
  });
}
