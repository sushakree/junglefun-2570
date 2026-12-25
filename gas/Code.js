/**
 * Code.js — จุดรับคำขอ (API) และฟังก์ชันติดตั้ง
 * หน้าเว็บอยู่บน GitHub Pages และเรียก API นี้ด้วย fetch (POST, text/plain, JSON)
 */
const ROUTES = {
  // สาธารณะ
  ping: () => ({ pong: true, time: nowIso_() }),
  getPublic: () => getPublic_(),
  register: d => register_(d),
  getMyTeam: d => getMyTeam_(d),
  updateMyTeam: d => updateMyTeam_(d),
  cancelMyTeam: d => cancelMyTeam_(d),
  verifyCert: d => verifyCert_(d),
  myCerts: d => myCerts_(d),
  // เจ้าหน้าที่
  login: d => login_(d),
  logout: (d, t) => logout_(t),
  me: (d, t) => auth_(t),
  changePassword: (d, t) => changePassword_(auth_(t), d),
  staffData: (d, t) => staffData_(auth_(t, ['admin', 'staff'])),
  saveScores: (d, t) => saveScores_(auth_(t, ['admin', 'staff']), d),
  verifyResults: (d, t) => verifyResults_(auth_(t, ['admin', 'staff']), d),
  certData: (d, t) => certData_(auth_(t, ['admin', 'staff']), d),
  issueCerts: (d, t) => issueCertsAdmin_(auth_(t, ['admin']), d),
  // ครูประจำรายการ: แก้รายละเอียด/แนบไฟล์ของรายการตัวเอง
  saveMyCompetition: (d, t) => saveCompetition_(auth_(t, ['admin', 'staff']), d),
  uploadCompFile: (d, t) => uploadCompFile_(auth_(t, ['admin', 'staff']), d),
  deleteCompFile: (d, t) => deleteCompFile_(auth_(t, ['admin', 'staff']), d),
  // ครูประจำรายการ: จัดการทีมในรายการตัวเอง (ตรวจสิทธิ์รายรายการใน teamComp_)
  addTeam: (d, t) => addTeam_(auth_(t, ['admin', 'staff']), d),
  adminSaveTeam: (d, t) => adminSaveTeam_(auth_(t, ['admin', 'staff']), d),
  setTeamStatus: (d, t) => setTeamStatus_(auth_(t, ['admin', 'staff']), d),
  // ผู้ดูแลระบบ: ประกาศผล
  publishResults: (d, t) => publishResults_(auth_(t, ['admin']), d),
  // ผู้ดูแลระบบ
  adminData: (d, t) => adminData_(auth_(t, ['admin'])),
  saveCompetition: (d, t) => saveCompetition_(auth_(t, ['admin']), d),
  deleteCompetition: (d, t) => deleteCompetition_(auth_(t, ['admin']), d),
  saveSchool: (d, t) => saveSchool_(auth_(t, ['admin']), d),
  deleteSchool: (d, t) => deleteSchool_(auth_(t, ['admin']), d),
  saveUser: (d, t) => saveUser_(auth_(t, ['admin']), d),
  deleteUser: (d, t) => deleteUser_(auth_(t, ['admin']), d),
  saveConfig: (d, t) => saveConfig_(auth_(t, ['admin']), d),
};

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.q) {
    try { return handle_(JSON.parse(p.q)); } catch (err) { return json_({ ok: false, error: 'รูปแบบคำขอไม่ถูกต้อง' }); }
  }
  return handle_({ action: 'ping' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'รูปแบบคำขอไม่ถูกต้อง' }); }
  return handle_(req);
}

function handle_(req) {
  try {
    const fn = ROUTES[req && req.action];
    if (!fn) throw userErr_('ไม่รู้จักคำสั่งนี้');
    return json_({ ok: true, data: fn(req.data || {}, req.token || '') });
  } catch (err) {
    if (!err.userFacing) console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: err.userFacing ? err.message : 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่อีกครั้ง', code: err.code || '' });
  }
}

/**
 * รันครั้งเดียวจากหน้า Apps Script: สร้างชีต หัวตาราง ค่าเริ่มต้น และบัญชี admin
 * รหัสผ่าน admin ที่สุ่มได้จะแสดงใน "บันทึกการดำเนินการ" (Execution log)
 */
function setup() {
  const ss = ss_();
  Object.keys(SCHEMA).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const cols = SCHEMA[name];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1E4D3A').setFontColor('#EDE6D6');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
  });
  const blank = ss.getSheetByName('ชีต1') || ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);

  // ค่าตั้งต้น
  const have = readAll_('Config').map(r => r.key);
  CONFIG_DEFAULTS.filter(([k]) => have.indexOf(k) < 0).forEach(([k, v, n]) => append_('Config', { key: k, value: v, note: n }));

  // โรงเรียนจากปีที่แล้ว
  if (!readAll_('Schools').length) {
    ['บ้านหนองกระดี่', 'วัดเขาพนมนาง', 'วัดเวฬุวัน', 'วัดหนองพันเทา', 'บ้านโป่ง', 'บ้านหนองเขมร', 'วัดหัวกลับ',
      'บ้านหัววัง', 'บ้านหนองซ่อนผึ้งผดุงวิทย์', 'วัดทับกระดาน', 'บ้านหนองเฝ้า']
      .forEach((n, i) => append_('Schools', { id: 'S' + String(i + 1).padStart(3, '0'), name: n, district: '', created_at: nowIso_() }));
    PropertiesService.getScriptProperties().setProperty('SCHOOL_SEQ', '11');
  }

  // รายการตัวอย่าง (ลบ/แก้ได้จากหน้า Admin)
  if (!readAll_('Competitions').length) {
    const crit = JSON.stringify([
      { name: 'ความถูกต้อง', max: 40 }, { name: 'ความรวดเร็ว', max: 30 },
      { name: 'ความคิดสร้างสรรค์', max: 20 }, { name: 'การทำงานเป็นทีม', max: 10 }]);
    [
      { name: '(ตัวอย่าง) คณิตคิดเร็ว', department: 'คณิตศาสตร์', levels: 'ป.4,ป.5,ป.6', type: 'เดี่ยว', min_members: 1, max_members: 1 },
      { name: '(ตัวอย่าง) จรวดขวดน้ำ', department: 'วิทยาศาสตร์และเทคโนโลยี', levels: 'ป.4,ป.5,ป.6', type: 'ทีม', min_members: 3, max_members: 3 },
      { name: '(ตัวอย่าง) ฟุตบอล', department: 'สุขศึกษาและพลศึกษา', levels: 'ป.4,ป.5,ป.6', type: 'ทีม', min_members: 7, max_members: 15 },
    ].forEach((c, i) => append_('Competitions', Object.assign({
      id: 'C' + String(i + 1).padStart(2, '0'), max_teachers: 2, quota_per_school: 1, max_teams_total: 0,
      time_start: '09:00', time_end: '12:00', report_time: '08:30', venue: 'จะแจ้งภายหลัง',
      description: 'รายละเอียดจะประกาศเพิ่มเติม', rules: '', equipment_self: '', equipment_provided: '',
      criteria: crit, prizes: 'เหรียญทอง / เงิน / ทองแดง และเกียรติบัตร', contact_name: '', contact_phone: '',
      active: 'TRUE', results_published: 'FALSE', sort: i + 1, updated_at: nowIso_(),
    }, c)));
    PropertiesService.getScriptProperties().setProperty('COMP_SEQ', '3');
  }

  // บัญชี admin
  if (!readAll_('Users').some(u => u.role === 'admin')) {
    const pw = randCode_(10);
    const salt = Utilities.getUuid();
    append_('Users', { username: 'admin', display_name: 'ผู้ดูแลระบบ', role: 'admin', comp_ids: '', salt, hash: hashPw_(pw, salt), active: 'TRUE', updated_at: nowIso_() });
    console.log('สร้างบัญชี admin แล้ว  ชื่อผู้ใช้: admin  รหัสผ่าน: ' + pw + '  (เปลี่ยนรหัสได้หลังเข้าสู่ระบบ)');
  } else {
    console.log('มีบัญชี admin อยู่แล้ว');
  }
  clearPublicCache_();
  console.log('ติดตั้งเสร็จเรียบร้อย');
}

/** ใช้กรณีลืมรหัส admin: รันแล้วดูรหัสใหม่ใน Execution log */
function resetAdminPassword() {
  const u = readAll_('Users').find(x => x.username === 'admin');
  if (!u) return console.log('ไม่พบบัญชี admin — รัน setup ก่อน');
  const pw = randCode_(10);
  const salt = Utilities.getUuid();
  update_('Users', u._row, { salt, hash: hashPw_(pw, salt), active: 'TRUE', updated_at: nowIso_() });
  console.log('รหัสผ่านใหม่ของ admin: ' + pw);
}
