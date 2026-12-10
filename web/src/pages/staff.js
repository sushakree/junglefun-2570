import { api, session } from '../api.js';
import { esc, toast, busy, fullName, downloadCsv, thDate, modal } from '../util.js';

export async function pageLogin(app) {
  const s = session.get();
  if (s?.token) { location.hash = s.user.role === 'admin' ? '#/admin' : '#/staff'; return; }
  app.innerHTML = `<section class="wrap section" style="max-width:440px">
    <div class="card lux" data-reveal>
      <div class="center"><img src="./logo.svg" alt="" style="width:84px"><h2 style="margin-top:8px">สำหรับเจ้าหน้าที่</h2></div>
      <form id="lf" novalidate>
        <div class="field"><label for="u">ชื่อผู้ใช้</label><input id="u" autocomplete="username" autocapitalize="none" /></div>
        <div class="field"><label for="p">รหัสผ่าน</label><input id="p" type="password" autocomplete="current-password" /></div>
        <div id="msg"></div>
        <button class="btn block" id="go">เข้าสู่ระบบ</button>
      </form>
    </div></section>`;
  app.querySelector('#lf').onsubmit = async e => {
    e.preventDefault();
    const btn = app.querySelector('#go');
    busy(btn, true, 'กำลังตรวจสอบ…');
    try {
      const r = await api('login', { username: app.querySelector('#u').value, password: app.querySelector('#p').value });
      session.set(r);
      location.hash = r.user.role === 'admin' ? '#/admin' : '#/staff';
    } catch (err) {
      app.querySelector('#msg').innerHTML = `<div class="form-msg err">${esc(err.message)}</div>`;
    } finally { busy(btn, false); }
  };
}

export function requireLogin(app, roles) {
  const s = session.get();
  if (!s?.token || (roles && !roles.includes(s.user.role))) {
    location.hash = '#/login';
    return null;
  }
  return s;
}

export function staffBar(s, title) {
  return `<div class="toolbar no-print" style="justify-content:space-between">
    <div><div class="eyebrow">${esc(s.user.role === 'admin' ? 'ผู้ดูแลระบบ' : 'ครูประจำรายการ')}</div><h2 style="margin:0">${esc(title)}</h2></div>
    <div class="btn-row">
      <span class="chip">👤 ${esc(s.user.display_name)}</span>
      ${s.user.role === 'admin' ? '<a class="btn subtle sm" href="#/admin">Admin</a><a class="btn subtle sm" href="#/staff">มุมมองครู</a>' : ''}
      <button class="btn subtle sm" data-act="pw">เปลี่ยนรหัสผ่าน</button>
      <button class="btn ghost sm" data-act="logout">ออกจากระบบ</button>
    </div></div>`;
}

export function bindStaffBar(app) {
  app.querySelector('[data-act=logout]').onclick = async () => {
    try { await api('logout'); } catch { /* ignore */ }
    session.clear();
    location.hash = '#/login';
  };
  app.querySelector('[data-act=pw]').onclick = () => {
    const d = modal('เปลี่ยนรหัสผ่าน', `<form novalidate>
      <div class="field"><label>รหัสผ่านเดิม</label><input name="o" type="password" autocomplete="current-password"></div>
      <div class="field"><label>รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)</label><input name="n" type="password" autocomplete="new-password"></div>
      <div class="field"><label>ยืนยันรหัสผ่านใหม่</label><input name="n2" type="password" autocomplete="new-password"></div>
      <button class="btn block">บันทึก</button></form>`);
    const f = d.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      if (f.n.value !== f.n2.value) return toast('รหัสผ่านใหม่ไม่ตรงกัน', 'err');
      try { await api('changePassword', { old_password: f.o.value, new_password: f.n.value }); toast('เปลี่ยนรหัสผ่านแล้ว'); d.close(); }
      catch (err) { toast(err.message, 'err'); }
    };
  };
}

export function teamsCsvRows(teams, comps) {
  const cname = id => comps.find(c => c.id === id)?.name || id;
  const rows = [['รหัสทีม', 'รายการ', 'โรงเรียน', 'ทีมที่', 'สถานะ', 'บทบาท', 'ลำดับ', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'ชั้น', 'ผู้ประสานงาน', 'เบอร์โทร', 'วันที่สมัคร']];
  teams.forEach(t => {
    const add = (p, role, i) => rows.push([t.id, cname(t.comp_id), t.school, t.team_no, t.status === 'cancelled' ? 'ยกเลิก' : 'สมัครแล้ว', role, i + 1,
      p.prefix, p.first_name, p.last_name, p.grade || '', t.coord_name, t.coord_phone, thDate(t.created_at, { dateStyle: 'short', timeStyle: 'short' })]);
    t.students.forEach((p, i) => add(p, 'นักเรียน', i));
    t.teachers.forEach((p, i) => add(p, 'ครู', i));
  });
  return rows;
}

export async function pageStaff(app) {
  const s = requireLogin(app, ['admin', 'staff']);
  if (!s) return;
  const d = await api('staffData');
  let cur = d.competitions[0]?.id || '';
  const draw = () => {
    const comp = d.competitions.find(c => c.id === cur);
    const teams = d.teams.filter(t => t.comp_id === cur).sort((a, b) => a.school.localeCompare(b.school, 'th') || a.team_no - b.team_no);
    app.innerHTML = `<section class="wrap section">
      ${staffBar(s, 'รายชื่อผู้สมัคร')}
      ${!d.competitions.length ? '<div class="card">ยังไม่ได้รับมอบหมายรายการ กรุณาติดต่อผู้ดูแลระบบ</div>' : `
      <div class="toolbar no-print">
        <select id="comp" aria-label="รายการ">${d.competitions.map(c => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <button class="btn subtle sm" id="csv">ดาวน์โหลด CSV</button>
        <button class="btn subtle sm" onclick="print()">พิมพ์รายชื่อ</button>
      </div>
      <div class="card">
        <h3 class="gold">${esc(comp?.name || '')} <span class="small muted">· ${teams.length} ${comp?.max_members > 1 ? 'ทีม' : 'คน'} · ${teams.reduce((n, t) => n + t.students.length, 0)} นักเรียน</span></h3>
        <div class="table-wrap"><table><thead><tr><th>#</th><th>รหัส</th><th>โรงเรียน</th><th>นักเรียน</th><th>ครูผู้ฝึกสอน</th><th>ผู้ประสานงาน</th></tr></thead><tbody>
        ${teams.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.id)}</td><td>${esc(t.school)}${t.team_no > 1 ? ` (ทีม ${t.team_no})` : ''}</td>
          <td>${t.students.map(p => `${esc(fullName(p))} <span class="muted small">${esc(p.grade)}</span>`).join('<br>')}</td>
          <td>${t.teachers.map(p => esc(fullName(p))).join('<br>')}</td>
          <td>${esc(t.coord_name)}<br><a href="tel:${esc(t.coord_phone)}">${esc(t.coord_phone)}</a></td></tr>`).join('') || '<tr><td colspan="6" class="muted center">ยังไม่มีผู้สมัคร</td></tr>'}
        </tbody></table></div>
        <p class="small muted" style="margin-top:12px">การบันทึกคะแนนตามเกณฑ์จะเปิดใช้ก่อนวันแข่งขัน</p>
      </div>`}
    </section>`;
    bindStaffBar(app);
    const sel = app.querySelector('#comp');
    if (sel) sel.onchange = () => { cur = sel.value; draw(); };
    const csv = app.querySelector('#csv');
    if (csv) csv.onclick = () => downloadCsv(`รายชื่อ_${comp.name}.csv`, teamsCsvRows(teams, d.competitions));
  };
  draw();
}
