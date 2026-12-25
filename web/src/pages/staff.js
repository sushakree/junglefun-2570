import { api, session, invalidatePublic } from '../api.js';
import { certTable } from './certs.js';
import { openCompEditor, filesPanel } from './compEditor.js';
import { teamForm, clearDraft } from './register.js';
import { safeName } from '../cert.js';
import { esc, toast, busy, fullName, downloadCsv, thDate, modal, confirmBox, MEDALS, ABSENT, rankLabel, computeResults, medalHtml, medalTally, printDoc } from '../util.js';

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

const teamLabel = t => t.school + (t.team_no > 1 ? ` (ทีม ${t.team_no})` : '');
const byResult = (a, b) => (a.medal === ABSENT) - (b.medal === ABSENT) || (a.rank_final || 999) - (b.rank_final || 999)
  || (b.total ?? -1) - (a.total ?? -1) || a.school.localeCompare(b.school, 'th');

/** ชีต Excel ผลการแข่งขัน: หนึ่งชีตต่อรายการ + สรุปเหรียญรายโรงเรียน */
export function resultSheets(comps, teams) {
  const sheets = [];
  const tallyInput = {};
  comps.forEach(c => {
    const crit = c.criteria || [];
    const full = crit.reduce((s, x) => s + Number(x.max || 0), 0);
    const ts = teams.filter(t => t.comp_id === c.id && t.status !== 'cancelled')
      .map(t => ({ ...t, rank_final: t.rank_manual || t.rank })).sort(byResult);
    tallyInput[c.id] = ts.filter(t => t.medal && t.medal !== ABSENT).map(t => ({ school: t.school, medal: t.medal }));
    sheets.push({
      name: c.name,
      widths: [8, 20, 14, 10, 26, 7, 40, 34, ...crit.map(() => 12), 12, 9],
      rows: [
        ['อันดับ', 'ผลการแข่งขัน', 'เหรียญ', 'รหัสทีม', 'โรงเรียน', 'ทีมที่', 'นักเรียน', 'ครูผู้ฝึกสอน', ...crit.map(x => `${x.name} (${x.max})`), `รวม (${full})`, 'ร้อยละ'],
        ...ts.map(t => [t.rank_final || '', t.medal === ABSENT ? ABSENT : rankLabel(t.rank_final), t.medal && t.medal !== ABSENT ? t.medal : '',
          t.id, t.school, t.team_no, t.students.map(p => `${fullName(p)} (${p.grade})`).join(', '), t.teachers.map(fullName).join(', '),
          ...crit.map((_, i) => t.scores?.[i] ?? ''), t.total ?? '', t.percent ?? '']),
      ],
    });
  });
  sheets.unshift({
    name: 'สรุปเหรียญรายโรงเรียน', widths: [8, 30, 10, 10, 12, 12, 10],
    rows: [['ลำดับ', 'โรงเรียน', 'ทอง', 'เงิน', 'ทองแดง', 'เข้าร่วม', 'รวม'],
      ...medalTally(tallyInput).map((x, i) => [i + 1, x.school, x.gold, x.silver, x.bronze, x.join, x.gold + x.silver + x.bronze + x.join])],
  });
  return sheets;
}

function printScoreSheet(ev, comp, teams) {
  const crit = comp.criteria || [];
  const full = crit.reduce((s, x) => s + Number(x.max || 0), 0);
  printDoc('ใบให้คะแนน ' + comp.name, `<div class="page"><h1>แบบบันทึกคะแนน ${esc(comp.name)}</h1>
    <h2>${esc(ev.name)} · ${esc(ev.host)} · ${esc(thDate(ev.date))}</h2>
    <table><thead><tr><th style="width:34px">ที่</th><th>ทีม / ผู้เข้าแข่งขัน</th>${crit.map(x => `<th style="width:70px">${esc(x.name)}<br><span class="sm">(${x.max})</span></th>`).join('')}<th style="width:60px">รวม<br><span class="sm">(${full})</span></th><th style="width:70px">หมายเหตุ</th></tr></thead>
    <tbody>${teams.map((t, i) => `<tr style="height:44px"><td class="n">${i + 1}</td><td><b>${esc(teamLabel(t))}</b> <span class="sm">${esc(t.id)}</span><br><span class="sm">${t.students.map(p => esc(fullName(p))).join(', ')}</span></td>${crit.map(() => '<td></td>').join('')}<td></td><td></td></tr>`).join('')}</tbody></table>
    <div class="sign">${['กรรมการ', 'กรรมการ', 'ประธานกรรมการ'].map(r => `<div>ลงชื่อ ......................................................<br>(......................................................)<br>${r}</div>`).join('')}</div></div>`);
}

/** หน้าต่างรายการเกียรติบัตรของรายการแข่งขัน (ครู/admin) */
export async function openCertsDialog(comp, btn, { admin = false } = {}) {
  busy(btn, true, 'กำลังโหลด…');
  try {
    const r = await api('certData', { comp_id: comp.id });
    const dlg = modal('เกียรติบัตร · ' + comp.name, '<div id="ct"></div>', { wide: true });
    certTable(dlg.querySelector('#ct'), r.certs, r.event, `เกียรติบัตร_${safeName(comp.name)}.pdf`, admin ? { printSign: { compId: comp.id } } : {});
  } catch (err) { toast(err.message, 'err'); } finally { busy(btn, false); }
}

export async function pageStaff(app) {
  const s = requireLogin(app, ['admin', 'staff']);
  if (!s) return;
  const d = await api('staffData');
  let cur = sessionStorage.getItem('jf_staff_comp') || d.competitions[0]?.id || '';
  if (!d.competitions.some(c => c.id === cur)) cur = d.competitions[0]?.id || '';
  let view = sessionStorage.getItem('jf_staff_view') || 'info';
  let dirty = false;
  const isAdmin = s.user.role === 'admin';

  const leaveOk = async () => !dirty || await confirmBox('ยังไม่ได้บันทึก', 'มีคะแนนที่ยังไม่ได้บันทึก ต้องการออกโดยไม่บันทึกหรือไม่?', 'ออกโดยไม่บันทึก', true);
  const onUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  addEventListener('beforeunload', onUnload);

  const draw = () => {
    dirty = false;
    const comp = d.competitions.find(c => c.id === cur);
    const teams = d.teams.filter(t => t.comp_id === cur).sort((a, b) => a.school.localeCompare(b.school, 'th') || a.team_no - b.team_no);
    const verified = teams.length > 0 && teams.every(t => t.verified);
    const status = !comp ? '' : comp.results_published ? '<span class="chip ok">📣 ประกาศผลแล้ว</span>'
      : verified ? '<span class="chip gold">🔒 ยืนยันผลแล้ว · รอประกาศ</span>' : '<span class="chip">✏️ กำลังกรอกคะแนน</span>';
    app.innerHTML = `<section class="wrap section">
      ${staffBar(s, ({ score: 'บันทึกคะแนน', info: 'รายละเอียดรายการ', list: 'รายชื่อผู้สมัคร' })[view] || 'รายชื่อผู้สมัคร')}
      ${!d.competitions.length ? '<div class="card">ยังไม่ได้รับมอบหมายรายการ กรุณาติดต่อผู้ดูแลระบบ</div>' : `
      <div class="toolbar no-print">
        <select id="comp" aria-label="รายการ">${d.competitions.map(c => `<option value="${esc(c.id)}" ${c.id === cur ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <div class="seg" role="tablist">${[['info', 'รายละเอียด/ไฟล์'], ['list', 'รายชื่อผู้สมัคร'], ['score', 'กรอกคะแนน']].map(([k, l]) => `<button data-view="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${status}
      </div>
      <div id="body"></div>`}
    </section>`;
    bindStaffBar(app);
    if (!comp) return;
    app.querySelector('#comp').onchange = async e => {
      if (!await leaveOk()) { e.target.value = cur; return; }
      cur = e.target.value; sessionStorage.setItem('jf_staff_comp', cur); draw();
    };
    app.querySelectorAll('[data-view]').forEach(b => b.onclick = async () => {
      if (b.dataset.view === view || !await leaveOk()) return;
      view = b.dataset.view; sessionStorage.setItem('jf_staff_view', view); draw();
    });
    const body = app.querySelector('#body');
    if (view === 'score') drawScore(body, comp, teams, verified); else if (view === 'info') drawInfo(body, comp, teams); else drawList(body, comp, teams, verified);
  };

  function drawInfo(body, comp, teams) {
    const nStu = teams.reduce((n, t) => n + t.students.length, 0), nTea = teams.reduce((n, t) => n + t.teachers.length, 0);
    const row = (k, val) => val ? `<dt>${k}</dt><dd>${val}</dd>` : '';
    const full = (comp.criteria || []).reduce((a, x) => a + Number(x.max || 0), 0);
    body.innerHTML = `<div class="grid c2" style="align-items:start">
      <div class="card">
        <div class="toolbar" style="justify-content:space-between"><h3 class="gold" style="margin:0">${esc(comp.name)}</h3>
          <div class="btn-row"><a class="btn subtle sm" href="#/comp/${esc(comp.id)}" target="_blank" rel="noopener">ดูบนเว็บ ↗</a><button class="btn sm" id="edit">✏️ แก้ไขรายละเอียด</button></div></div>
        ${comp.active ? '' : '<div class="form-msg err">รายการนี้ปิดการใช้งานอยู่ (ไม่แสดงบนเว็บ) — ติดต่อผู้ดูแลระบบ</div>'}
        <dl class="info-dl">
          ${row('สมัครแล้ว', `<b>${teams.length}</b> ${comp.max_members > 1 ? 'ทีม' : 'คน'} · นักเรียน ${nStu} · ครู ${nTea}${comp.max_teams_total ? ` (รับ ${comp.max_teams_total})` : ''}`)}
          ${row('ระดับชั้น', esc((comp.levels || []).join(', ')))}
          ${row('ประเภท', `${esc(comp.type)} ${comp.max_members > 1 ? `ทีมละ ${comp.min_members === comp.max_members ? comp.max_members : comp.min_members + '–' + comp.max_members} คน` : ''} · ครูไม่เกิน ${comp.max_teachers}`)}
          ${row('โควตา', comp.quota_per_school ? `โรงเรียนละ ${comp.quota_per_school}` : 'ไม่จำกัด')}
          ${row('เวลา', comp.time_start ? `${esc(comp.time_start)}–${esc(comp.time_end)} น.${comp.report_time ? ` (รายงานตัว ${esc(comp.report_time)})` : ''}` : '')}
          ${row('สถานที่', esc(comp.venue))}
          ${row('เกณฑ์คะแนน', (comp.criteria || []).length ? esc(comp.criteria.map(x => `${x.name} ${x.max}`).join(' · ')) + ` (รวม ${full})` : '<span class="muted">ยังไม่กำหนด</span>')}
          ${row('รางวัล', `<span class="prose">${esc(comp.prizes)}</span>`)}
          ${row('ผู้รับผิดชอบ', esc([comp.contact_name, comp.contact_phone].filter(Boolean).join(' · ')))}
        </dl>
        ${comp.description ? `<h4>รูปแบบและวิธีการแข่งขัน</h4><p class="prose small">${esc(comp.description)}</p>` : ''}
        ${comp.rules ? `<h4>กติกา</h4><p class="prose small">${esc(comp.rules)}</p>` : ''}
      </div>
      <div class="card"><h3 class="gold" style="margin-top:0">ไฟล์แนบ / สื่อประชาสัมพันธ์</h3><div id="files"></div></div>
    </div>`;
    filesPanel(body.querySelector('#files'), comp);
    body.querySelector('#edit').onclick = () => openCompEditor(comp, {
      admin: false,
      onSaved: (saved, o) => {
        if (o.filesOnly) return;
        const i = d.competitions.findIndex(c => c.id === saved.id);
        if (i >= 0) d.competitions[i] = Object.assign(saved, { files: saved.files || comp.files });
      },
    }).addEventListener('close', () => draw());
  }

  /** โหลดข้อมูลล่าสุดแล้ววาดหน้าใหม่ หลังเพิ่ม/แก้/ยกเลิกทีม */
  const reload = async () => { Object.assign(d, await api('staffData')); invalidatePublic(); draw(); };

  /** ฟอร์มเพิ่มทีม (t = null) หรือแก้ไขทีม */
  function openTeam(comp, t) {
    const unit = comp.max_members > 1 ? 'ทีม' : 'ผู้สมัคร';
    const dl = modal(t ? `แก้ไข${unit} ${t.id}` : `เพิ่ม${unit} · ${comp.name}`, `<form novalidate><div id="tf"></div>
      <p class="small muted">จำนวนนักเรียน/ครูต่อทีม โควตา และจำนวนรับ ปรับได้ที่แท็บ "รายละเอียด/ไฟล์" → แก้ไขรายละเอียด</p>
      <div id="msg"></div><button class="btn block" style="margin-top:12px">${t ? 'บันทึก' : 'เพิ่ม' + unit}</button></form>`, { wide: true });
    const read = teamForm(dl.querySelector('#tf'), comp, t || {}, d.schools || [], { draftKey: t ? '' : 'add_' + comp.id });
    dl.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const btn = e.submitter, msg = dl.querySelector('#msg');
      const showErr = list => { msg.innerHTML = `<div class="form-msg err">${list.map(esc).join('<br>')}</div>`; };
      const { errors, data } = read();
      msg.innerHTML = '';
      if (errors.length) return showErr(errors);
      busy(btn, true);
      let r;
      try { r = await api(t ? 'adminSaveTeam' : 'addTeam', t ? { id: t.id, ...data } : { comp_id: comp.id, ...data }); }
      catch (err) { showErr([err.message]); busy(btn, false); return; }
      if (!t) clearDraft('add_' + comp.id);
      dl.close();
      toast(t ? 'บันทึกแล้ว' : `เพิ่ม${unit}แล้ว`);
      if (!t) modal(`เพิ่ม${unit}แล้ว`, `<p>โรงเรียน${esc(r.school)}${r.team_no > 1 ? ` · ทีมที่ ${r.team_no}` : ''}</p>
        <p>รหัสทีม <b class="gold">${esc(r.team_id)}</b><br>รหัสแก้ไข <b class="gold">${esc(r.edit_code)}</b></p>
        <p class="small muted">ส่งรหัสทั้งสองให้โรงเรียน ถ้าต้องการให้โรงเรียนแก้ไขข้อมูลเอง รหัสแก้ไขแสดงครั้งนี้ครั้งเดียว</p>`);
      try { await reload(); } catch (err) { toast(err.message, 'err'); }
    };
  }

  function drawList(body, comp, teams, verified) {
    const unit = comp.max_members > 1 ? 'ทีม' : 'ผู้สมัคร';
    const canEdit = !verified || isAdmin;
    const cancelled = (d.cancelled || []).filter(t => t.comp_id === comp.id);
    body.innerHTML = `<div class="card">
      <div class="toolbar" style="justify-content:space-between"><h3 class="gold" style="margin:0">${esc(comp.name)} <span class="small muted">· ${teams.length} ${comp.max_members > 1 ? 'ทีม' : 'คน'} · ${teams.reduce((n, t) => n + t.students.length, 0)} นักเรียน</span></h3>
        <div class="btn-row no-print">${verified ? '' : `<button class="btn sm" id="addTeam">+ เพิ่ม${unit}</button>`}${comp.results_published ? '<button class="btn sm" id="certs">🎓 เกียรติบัตร</button>' : ''}<button class="btn subtle sm" id="csv">ดาวน์โหลด CSV</button><button class="btn subtle sm" onclick="print()">พิมพ์รายชื่อ</button></div></div>
      ${canEdit ? '' : '<div class="form-msg ok no-print">🔒 ยืนยันผลแล้ว รายชื่อถูกล็อก หากต้องแก้ไขกรุณาติดต่อผู้ดูแลระบบ</div>'}
      <div class="table-wrap"><table><thead><tr><th>#</th><th>รหัส</th><th>โรงเรียน</th><th>นักเรียน</th><th>ครูผู้ฝึกสอน</th><th>ผู้ประสานงาน</th>${canEdit ? '<th class="no-print"></th>' : ''}</tr></thead><tbody>
      ${teams.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.id)}</td><td>${esc(teamLabel(t))}</td>
        <td>${t.students.map(p => `${esc(fullName(p))} <span class="muted small">${esc(p.grade)}</span>`).join('<br>')}</td>
        <td>${t.teachers.map(p => esc(fullName(p))).join('<br>')}</td>
        <td>${esc(t.coord_name)}<br><a href="tel:${esc(t.coord_phone)}">${esc(t.coord_phone)}</a></td>
        ${canEdit ? `<td class="no-print"><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-edit="${esc(t.id)}">แก้ไข</button><button class="btn danger sm" data-cancel="${esc(t.id)}">ยกเลิก</button></div></td>` : ''}</tr>`).join('') || '<tr><td colspan="7" class="muted center">ยังไม่มีผู้สมัคร</td></tr>'}
      </tbody></table></div>
      ${cancelled.length ? `<details class="no-print" style="margin-top:14px"><summary class="muted">${unit}ที่ยกเลิก (${cancelled.length})</summary>
        ${cancelled.map(t => `<div class="file-row" style="margin-top:6px"><span style="flex:1 1 200px">${esc(t.id)} · ${esc(teamLabel(t))} <span class="small muted">${t.students.map(p => esc(fullName(p))).join(', ')}</span></span>
          ${canEdit ? `<button class="btn ghost sm" data-restore="${esc(t.id)}">กู้คืน</button>` : ''}</div>`).join('')}</details>` : ''}</div>`;
    const setStatus = async (btn, id, status, ok) => {
      busy(btn, true);
      try { await api('setTeamStatus', { id, status }); toast(ok); await reload(); }
      catch (err) { toast(err.message, 'err'); busy(btn, false); }
    };
    body.querySelector('#addTeam')?.addEventListener('click', () => openTeam(comp, null));
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openTeam(comp, teams.find(t => t.id === b.dataset.edit)));
    body.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
      const t = teams.find(x => x.id === b.dataset.cancel);
      if (await confirmBox(`ยกเลิก${unit}`, `ยกเลิก ${t.id} โรงเรียน${teamLabel(t)}? ข้อมูลไม่ถูกลบ กู้คืนได้จากด้านล่างของหน้านี้`, `ยกเลิก${unit}`, true)) setStatus(b, t.id, 'cancelled', 'ยกเลิกแล้ว');
    });
    body.querySelectorAll('[data-restore]').forEach(b => b.onclick = () => setStatus(b, b.dataset.restore, 'active', 'กู้คืนแล้ว'));
    body.querySelector('#csv').onclick = () => downloadCsv(`รายชื่อ_${comp.name}.csv`, teamsCsvRows(teams, d.competitions));
    body.querySelector('#certs')?.addEventListener('click', e => openCertsDialog(comp, e.currentTarget));
  }

  function drawScore(body, comp, teams, verified) {
    const crit = comp.criteria || [];
    const full = crit.reduce((a, x) => a + Number(x.max || 0), 0);
    const locked = verified && !isAdmin;
    const dis = locked ? 'disabled' : '';
    const medalOpts = v => `<option value="">อัตโนมัติ</option>${[...MEDALS, ABSENT].map(m => `<option ${v === m ? 'selected' : ''}>${m}</option>`).join('')}`;
    const how = comp.medal_by === 'rank' ? 'เหรียญตามอันดับ: ที่ 1 ทอง · ที่ 2 เงิน · ที่ 3 ทองแดง · ที่เหลือเข้าร่วม'
      : full ? `เหรียญตามร้อยละของคะแนนเต็ม ${full}: ทอง ≥${d.medal.gold}% · เงิน ≥${d.medal.silver}% · ทองแดง ≥${d.medal.bronze}% · ต่ำกว่านั้นเข้าร่วม`
        : 'รายการนี้ไม่มีเกณฑ์คะแนน — กรอกอันดับและเลือกเหรียญเอง (หรือให้ admin ตั้ง "ให้เหรียญตามอันดับ")';
    body.innerHTML = `<div class="card">
      <div class="toolbar" style="justify-content:space-between"><div><h3 class="gold" style="margin:0">${esc(comp.name)}</h3><p class="small muted" style="margin:2px 0 0">${esc(how)}</p></div>
        <div class="btn-row"><button class="btn subtle sm" id="sheet">🖨 พิมพ์ใบให้คะแนน</button><button class="btn subtle sm" id="xlsx">⬇ Excel</button></div></div>
      ${locked ? '<div class="form-msg ok">🔒 ยืนยันผลแล้ว คะแนนถูกล็อก หากต้องแก้ไขกรุณาติดต่อผู้ดูแลระบบ</div>' : ''}
      ${verified && isAdmin ? '<div class="form-msg ok">🔒 รายการนี้ยืนยันผลแล้ว (ผู้ดูแลระบบยังแก้ไขได้ — ผลที่ประกาศแล้วจะเปลี่ยนตาม)</div>' : ''}
      ${teams.length ? `<div class="table-wrap score-table"><table><thead><tr><th>ทีม</th>
        ${crit.map((x, i) => `<th class="sc" title="${esc(x.name)}">${esc(x.name)}<br><span class="muted small">เต็ม ${x.max}</span></th>`).join('')}
        <th class="sc">รวม<br><span class="muted small">${full ? 'เต็ม ' + full : ''}</span></th><th>อันดับ</th><th>แก้อันดับ</th><th>เหรียญ</th></tr></thead><tbody>
        ${teams.map(t => `<tr data-id="${esc(t.id)}"><td><b>${esc(teamLabel(t))}</b><div class="muted small">${esc(t.id)} · ${t.students.map(p => esc(fullName(p))).join(', ')}</div></td>
          ${crit.map((x, i) => `<td class="sc"><input type="number" inputmode="decimal" min="0" max="${x.max}" step="any" data-c="${i}" value="${t.scores?.[i] ?? ''}" ${dis} aria-label="${esc(x.name)} ${esc(teamLabel(t))}"></td>`).join('')}
          <td class="sc num"><b data-total></b><div class="muted small" data-pct></div></td>
          <td data-rank class="small"></td>
          <td><input type="number" min="1" step="1" class="rk" data-rm value="${t.rank_manual ?? ''}" placeholder="อัตโนมัติ" ${dis} aria-label="แก้อันดับ ${esc(teamLabel(t))}"></td>
          <td><select data-mm ${dis} aria-label="เหรียญ ${esc(teamLabel(t))}">${medalOpts(t.medal_manual)}</select><div data-medal style="margin-top:4px"></div></td></tr>`).join('')}
        </tbody></table></div>
        <div class="save-bar"><span class="small muted" id="hint">${teams.some(t => t.scored_at) ? 'บันทึกล่าสุด ' + esc(thDate(teams.map(t => t.scored_at).filter(Boolean).sort().at(-1), { dateStyle: 'medium', timeStyle: 'short' })) + ' น.' : 'ยังไม่มีคะแนน'}</span>
          <div class="btn-row">${locked ? '' : '<button class="btn" id="save">💾 บันทึกคะแนน</button>'}
          ${verified ? (isAdmin ? '<button class="btn ghost" id="unlock">ปลดล็อกให้ครูแก้ไข</button>' : '') : '<button class="btn ghost" id="verify">✔ ยืนยันผล (ส่งผล)</button>'}</div></div>`
        : '<p class="muted center">ยังไม่มีผู้สมัครในรายการนี้</p>'}
    </div>`;
    body.querySelector('#sheet').onclick = () => printScoreSheet(d.event, comp, teams);
    body.querySelector('#xlsx').onclick = () => import('../xlsx.js').then(m => m.downloadXlsx(`ผล_${comp.name}.xlsx`, resultSheets([comp], teams)));
    if (!teams.length) return;
    const rowsEls = [...body.querySelectorAll('tr[data-id]')];
    const read = () => rowsEls.map(tr => ({
      id: tr.dataset.id,
      scores: [...tr.querySelectorAll('[data-c]')].map(i => i.value === '' ? null : Number(i.value)),
      rank_manual: tr.querySelector('[data-rm]').value,
      medal_manual: tr.querySelector('[data-mm]').value,
    }));
    const refresh = () => {
      const rows = read();
      const res = computeResults(comp, rows, d.medal);
      rowsEls.forEach((tr, k) => {
        const r = res[tr.dataset.id];
        const vals = rows[k].scores;
        tr.querySelectorAll('[data-c]').forEach((inp, i) => {
          const v = vals[i], bad = v !== null && (isNaN(v) || v < 0 || v > Number(crit[i].max));
          inp.classList.toggle('bad', bad);
        });
        const partial = vals.some(v => v !== null) && vals.some(v => v === null);
        tr.querySelector('[data-total]').textContent = r.total ?? (partial ? 'กรอกไม่ครบ' : '-');
        tr.querySelector('[data-pct]').textContent = r.pct !== null ? r.pct + '%' : '';
        tr.querySelector('[data-rank]').innerHTML = r.medal === ABSENT ? '-' : esc(rankLabel(r.finalRank)) + (r.rank && rows[k].rank_manual && Number(rows[k].rank_manual) !== r.rank ? `<div class="muted small">(อัตโนมัติ: ${r.rank})</div>` : '');
        tr.querySelector('[data-medal]').innerHTML = medalHtml(r.medal);
        tr.classList.toggle('absent', r.medal === ABSENT);
      });
      // อันดับซ้ำ
      const ranks = Object.values(res).map(r => r.finalRank).filter(Boolean);
      const tie = ranks.some((r, i) => ranks.indexOf(r) !== i);
      const hint = body.querySelector('#hint');
      if (dirty) hint.innerHTML = '<span class="gold">● มีการแก้ไขที่ยังไม่ได้บันทึก</span>' + (tie ? ' · มีอันดับเท่ากัน (แก้อันดับได้ถ้าต้องการตัดสินเสมอ)' : '');
    };
    body.querySelector('tbody').addEventListener('input', () => { dirty = true; refresh(); });
    body.querySelector('tbody').addEventListener('change', () => { dirty = true; refresh(); });
    // Enter = ไปช่องถัดไปด้านล่าง (กรอกเร็วเหมือน Excel)
    body.querySelector('tbody').addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.matches('[data-c],[data-rm]')) return;
      e.preventDefault();
      const tr = e.target.closest('tr'), sel = e.target.matches('[data-c]') ? `[data-c="${e.target.dataset.c}"]` : '[data-rm]';
      const next = tr.nextElementSibling?.querySelector(sel);
      if (next) { next.focus(); next.select?.(); }
    });
    refresh();

    const save = async btn => {
      const rows = read();
      const bad = rows.some(r => r.scores.some((v, i) => v !== null && (isNaN(v) || v < 0 || v > Number(crit[i].max))));
      if (bad) { toast('มีคะแนนเกินคะแนนเต็มหรือไม่ถูกต้อง (ช่องสีแดง)', 'err'); return false; }
      busy(btn, true);
      try {
        const r = await api('saveScores', { comp_id: comp.id, rows: rows.map(x => ({ team_id: x.id, scores: x.scores, rank_manual: x.rank_manual, medal_manual: x.medal_manual })) });
        d.teams = d.teams.filter(t => t.comp_id !== comp.id).concat(r.teams);
        dirty = false;
        body.querySelector('#hint').textContent = 'บันทึกแล้ว';
        toast('บันทึกคะแนนแล้ว');
        return true;
      } catch (err) { toast(err.message, 'err'); return false; } finally { busy(btn, false); }
    };
    body.querySelector('#save')?.addEventListener('click', async e => { if (await save(e.currentTarget)) draw(); });
    body.querySelector('#verify')?.addEventListener('click', async e => {
      const btn = e.currentTarget;
      // ตรวจก่อนว่ากรอกครบทุกทีม (ไม่ต้องรอเซิร์ฟเวอร์ปฏิเสธ)
      const res = computeResults(comp, read(), d.medal);
      const missing = rowsEls.filter(tr => !res[tr.dataset.id]?.medal).map(tr => tr.querySelector('td b')?.textContent || tr.dataset.id);
      if (missing.length) {
        toast(`ยังไม่ได้กรอกผล ${missing.length} ทีม: ${missing.join(', ')} — กรอกคะแนนให้ครบ หรือเลือก "ไม่มาแข่ง"`, 'err');
        return;
      }
      if (!await confirmBox('ยืนยันผลการแข่งขัน', `ยืนยันผล "${comp.name}"? หลังยืนยันแล้วคะแนนจะถูกล็อก และผู้ดูแลระบบจะประกาศผลต่อไป`, 'ยืนยันผล')) return;
      if (dirty && !await save(btn)) return;
      busy(btn, true, 'กำลังยืนยัน…');
      try {
        await api('verifyResults', { comp_id: comp.id, verified: true });
        d.teams.forEach(t => { if (t.comp_id === comp.id) t.verified = true; });
        toast('ยืนยันผลแล้ว'); draw();
      } catch (err) { toast(err.message, 'err'); draw(); }
    });
    body.querySelector('#unlock')?.addEventListener('click', async e => {
      if (!await confirmBox('ปลดล็อกผล', 'ปลดล็อกให้ครูแก้ไขคะแนน? ถ้าประกาศผลไปแล้วจะถูกยกเลิกการประกาศชั่วคราว', 'ปลดล็อก', true)) return;
      const btn = e.currentTarget;
      busy(btn, true);
      try {
        await api('verifyResults', { comp_id: comp.id, verified: false });
        d.teams.forEach(t => { if (t.comp_id === comp.id) t.verified = false; });
        comp.results_published = false;
        toast('ปลดล็อกแล้ว'); draw();
      } catch (err) { toast(err.message, 'err'); busy(btn, false); }
    });
  }

  draw();
  return () => removeEventListener('beforeunload', onUnload);
}
