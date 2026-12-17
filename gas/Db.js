/**
 * Db.js — ค่าคงที่, โครงสร้างชีต และตัวช่วยอ่าน/เขียน Google Sheet
 */
const SHEET_ID = '1F7hSVjmt225AJUm5Yo4V2bqg_XpzRk2fihSY2OObyiM';
const CERT_FOLDER_ID = '1Jz7MuHhXmlvfVXELCPGYwHMnmPZNx1hx';

const SCHEMA = {
  Config: ['key', 'value', 'note'],
  Competitions: ['id', 'name', 'department', 'levels', 'type', 'min_members', 'max_members', 'max_teachers',
    'quota_per_school', 'max_teams_total', 'time_start', 'time_end', 'report_time', 'venue', 'description',
    'rules', 'equipment_self', 'equipment_provided', 'criteria', 'prizes', 'contact_name', 'contact_phone',
    'active', 'results_published', 'sort', 'updated_at', 'medal_by', 'files'],
  Schools: ['id', 'name', 'district', 'created_at'],
  Teams: ['id', 'comp_id', 'school_id', 'school_name', 'team_no', 'coord_name', 'coord_phone', 'edit_hash',
    'status', 'created_at', 'updated_at', 'total', 'rank', 'rank_manual', 'medal', 'verified', 'medal_manual', 'percent'],
  Members: ['team_id', 'comp_id', 'role', 'prefix', 'first_name', 'last_name', 'grade', 'seq', 'cert_no', 'cert_file_id', 'cert_code'],
  Scores: ['team_id', 'comp_id', 'scores', 'total', 'updated_by', 'updated_at'],
  Users: ['username', 'display_name', 'role', 'comp_ids', 'salt', 'hash', 'active', 'updated_at'],
  Logs: ['time', 'user', 'action', 'detail'],
};

const CONFIG_DEFAULTS = [
  ['EVENT_NAME', 'Jungle Fun มันส์วิชาการ สานทักษะอาชีพ', 'ชื่องาน'],
  ['EVENT_SUBTITLE', 'งานเปิดบ้านวิชาการ', 'คำโปรย'],
  ['HOST_SCHOOL', 'โรงเรียนบ่อสุพรรณวิทยา', 'โรงเรียนเจ้าภาพ'],
  ['EVENT_DATE', '2027-02-09', 'วันจัดงาน (ค.ศ. YYYY-MM-DD)'],
  ['REG_OPEN', '2026-12-25T00:00:00+07:00', 'เปิดรับสมัคร (ISO)'],
  ['REG_CLOSE', '2027-01-22T23:59:59+07:00', 'ปิดรับสมัคร (ISO)'],
  ['RESULTS_PUBLIC', 'FALSE', 'เปิดหน้าประกาศผล'],
  ['CERT_PUBLIC', 'FALSE', 'เปิดให้ค้นหา/ดาวน์โหลดเกียรติบัตร'],
  ['MEDAL_GOLD', '80', 'คะแนนขั้นต่ำเหรียญทอง'],
  ['MEDAL_SILVER', '70', 'คะแนนขั้นต่ำเหรียญเงิน'],
  ['MEDAL_BRONZE', '60', 'คะแนนขั้นต่ำเหรียญทองแดง'],
  ['CONTACT', '', 'ช่องทางติดต่อผู้จัด (แสดงท้ายเว็บ)'],
  ['CERT_SIGNER_NAME', '', 'ชื่อผู้ลงนามในเกียรติบัตร'],
  ['CERT_SIGNER_TITLE', 'ผู้อำนวยการโรงเรียนบ่อสุพรรณวิทยา', 'ตำแหน่งผู้ลงนาม'],
  ['CERT_DATE', '', 'วันที่ในเกียรติบัตร (ว่าง = วันจัดงาน)'],
  ['CERT_SIGNATURE', '', 'ภาพลายเซ็น (data URL PNG)'],
];

const _db = {};

function ss_() {
  return _db.ss || (_db.ss = SpreadsheetApp.openById(SHEET_ID));
}

function sheet_(name) {
  const s = ss_().getSheetByName(name);
  if (!s) throw new Error('ไม่พบชีต ' + name + ' — ต้องรันฟังก์ชัน setup ก่อน');
  return s;
}

/** อ่านทั้งชีตเป็น array ของ object (มี _row = เลขแถวจริง) */
function readAll_(name) {
  if (_db[name]) return _db[name];
  const sh = sheet_(name);
  const v = sh.getDataRange().getValues();
  let head = v.shift() || [];
  const cols = SCHEMA[name];
  if (cols && head.length < cols.length && head.every((h, i) => h === cols[i])) {
    // ชีตจากรุ่นก่อน: เติมหัวคอลัมน์ที่เพิ่มใหม่ต่อท้าย
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1E4D3A').setFontColor('#EDE6D6');
    sh.getRange(1, head.length + 1, sh.getMaxRows(), cols.length - head.length).setNumberFormat('@');
    head = cols.slice();
  }
  const rows = v
    .map((r, i) => {
      const o = { _row: i + 2 };
      head.forEach((h, j) => { o[h] = r[j] instanceof Date ? r[j].toISOString() : r[j]; });
      return o;
    })
    .filter(o => head.some(h => o[h] !== '' && o[h] !== null));
  _db[name] = rows;
  return rows;
}

function invalidate_(name) { delete _db[name]; }

function rowOf_(name, obj) {
  return SCHEMA[name].map(c => (obj[c] === undefined || obj[c] === null ? '' : obj[c]));
}

function append_(name, obj) {
  appendMany_(name, [obj]);
}

function appendMany_(name, objs) {
  if (!objs.length) return;
  const cols = SCHEMA[name];
  const sh = sheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, objs.length, cols.length).setValues(objs.map(o => rowOf_(name, o)));
  invalidate_(name);
}

/** อัปเดตเฉพาะคอลัมน์ที่ระบุใน obj ของแถว row */
function update_(name, row, obj) {
  const cols = SCHEMA[name];
  const rng = sheet_(name).getRange(row, 1, 1, cols.length);
  const cur = rng.getValues()[0];
  cols.forEach((c, j) => { if (obj[c] !== undefined) cur[j] = obj[c] === null ? '' : obj[c]; });
  rng.setValues([cur]);
  invalidate_(name);
}

/** แก้หลายแถวในการเขียนครั้งเดียว: patches = [{ row, obj }] */
function patchRows_(name, patches) {
  if (!patches.length) return;
  const cols = SCHEMA[name];
  const sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return;
  const rng = sh.getRange(2, 1, last - 1, cols.length);
  const vals = rng.getValues();
  patches.forEach(p => {
    const r = vals[p.row - 2];
    if (r) cols.forEach((c, j) => { if (p.obj[c] !== undefined) r[j] = p.obj[c] === null ? '' : p.obj[c]; });
  });
  rng.setValues(vals);
  invalidate_(name);
}

function deleteRows_(name, rows) {
  const sh = sheet_(name);
  rows.slice().sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
  invalidate_(name);
}

function config_() {
  if (_db._cfg) return _db._cfg;
  const cfg = {};
  CONFIG_DEFAULTS.forEach(([k, v]) => { cfg[k] = v; });
  readAll_('Config').forEach(r => { if (r.key) cfg[String(r.key)] = String(r.value); });
  _db._cfg = cfg;
  return cfg;
}

function log_(user, action, detail) {
  try {
    append_('Logs', { time: nowIso_(), user: user || '-', action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });
  } catch (e) { console.error(e); }
}
