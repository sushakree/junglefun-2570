import { api, invalidatePublic } from '../api.js';
import { esc, toast, busy, fullName, downloadCsv, thDate, modal, confirmBox, medalTally, ABSENT } from '../util.js';
import { GRADES } from '../config.js';
import { requireLogin, staffBar, bindStaffBar, teamsCsvRows, resultSheets, openCertsDialog } from './staff.js';
import { teamForm } from './register.js';
import { renderCert, CERT_TYPE_LABEL } from '../cert.js';

const TABS = [['teams', 'ทีมที่สมัคร'], ['comps', 'รายการแข่งขัน'], ['results', 'ผลการแข่งขัน'], ['certs', 'เกียรติบัตร'], ['schools', 'โรงเรียน'], ['users', 'ผู้ใช้'], ['settings', 'ตั้งค่างาน']];

export async function pageAdmin(app) {
  const s = requireLogin(app, ['admin']);
  if (!s) return;
  let d = await api('adminData');
  let tab = sessionStorage.getItem('jf_tab') || 'teams';
  const filt = { comp: '', status: 'active', q: '' };

  const reload = async () => { d = await api('adminData'); invalidatePublic(); draw(); };
  const run = async (btn, fn, okMsg) => {
    busy(btn, true);
    try { await fn(); if (okMsg) toast(okMsg); await reload(); return true; }
    catch (err) { toast(err.message, 'err'); return false; }
    finally { busy(btn, false); }
  };
  const compName = id => d.competitions.find(c => c.id === id)?.name || id;

  function draw() {
    app.innerHTML = `<section class="wrap section">
      ${staffBar(s, 'จัดการระบบ')}
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="pane"></div></section>`;
    bindStaffBar(app);
    app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; sessionStorage.setItem('jf_tab', tab); draw(); });
    ({ teams: paneTeams, comps: paneComps, results: paneResults, certs: paneCerts, schools: paneSchools, users: paneUsers, settings: paneSettings })[tab](app.querySelector('#pane'));
  }

  // ---------- ทีม ----------
  function paneTeams(p) {
    const list = d.teams.filter(t => (!filt.comp || t.comp_id === filt.comp) && (!filt.status || t.status === filt.status)
      && (!filt.q || [t.id, t.school, t.coord_name, ...t.students.map(fullName), ...t.teachers.map(fullName)].join(' ').includes(filt.q)))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    p.innerHTML = `<div class="toolbar">
        <input id="q" placeholder="ค้นหา รหัส/โรงเรียน/ชื่อ…" value="${esc(filt.q)}">
        <select id="fc"><option value="">ทุกรายการ</option>${d.competitions.map(c => `<option value="${esc(c.id)}" ${c.id === filt.comp ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select id="fs"><option value="active" ${filt.status === 'active' ? 'selected' : ''}>สมัครแล้ว</option><option value="cancelled" ${filt.status === 'cancelled' ? 'selected' : ''}>ยกเลิก</option><option value="" ${!filt.status ? 'selected' : ''}>ทั้งหมด</option></select>
        <button class="btn subtle sm" id="csv">CSV (${list.length} ทีม)</button>
        <button class="btn subtle sm" id="rf">รีเฟรช</button>
      </div>
      <div class="table-wrap"><table><thead><tr><th>รหัส</th><th>รายการ</th><th>โรงเรียน</th><th>นักเรียน</th><th>ครู</th><th>ผู้ประสานงาน</th><th>สมัครเมื่อ</th><th></th></tr></thead><tbody>
      ${list.map(t => `<tr>
        <td>${esc(t.id)}${t.status === 'cancelled' ? '<br><span class="chip bad">ยกเลิก</span>' : ''}</td>
        <td>${esc(compName(t.comp_id))}</td>
        <td>${esc(t.school)}${t.team_no > 1 ? ` (${t.team_no})` : ''}</td>
        <td class="small">${t.students.map(x => esc(fullName(x)) + ' ' + esc(x.grade)).join('<br>')}</td>
        <td class="small">${t.teachers.map(x => esc(fullName(x))).join('<br>')}</td>
        <td class="small">${esc(t.coord_name)}<br>${esc(t.coord_phone)}</td>
        <td class="small">${esc(thDate(t.created_at, { dateStyle: 'short', timeStyle: 'short' }))}</td>
        <td><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-edit="${esc(t.id)}">แก้ไข</button>
          ${t.status === 'cancelled' ? `<button class="btn ghost sm" data-restore="${esc(t.id)}">คืนสถานะ</button>` : `<button class="btn danger sm" data-cancel="${esc(t.id)}">ยกเลิก</button>`}</div></td>
      </tr>`).join('') || '<tr><td colspan="8" class="muted center">ไม่มีข้อมูล</td></tr>'}
      </tbody></table></div>`;
    const q = p.querySelector('#q');
    q.oninput = () => { filt.q = q.value.trim(); const pos = q.selectionStart; paneTeams(p); const nq = p.querySelector('#q'); nq.focus(); nq.setSelectionRange(pos, pos); };
    p.querySelector('#fc').onchange = e => { filt.comp = e.target.value; paneTeams(p); };
    p.querySelector('#fs').onchange = e => { filt.status = e.target.value; paneTeams(p); };
    p.querySelector('#rf').onclick = e => run(e.target, async () => {}, 'อัปเดตข้อมูลแล้ว');
    p.querySelector('#csv').onclick = () => downloadCsv(`ผู้สมัคร_${new Date().toISOString().slice(0, 10)}.csv`, teamsCsvRows(list, d.competitions));
    p.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
      if (await confirmBox('ยกเลิกทีม', `ยกเลิกทีม ${b.dataset.cancel}?`, 'ยกเลิกทีม', true)) run(b, () => api('setTeamStatus', { id: b.dataset.cancel, status: 'cancelled' }), 'ยกเลิกแล้ว');
    });
    p.querySelectorAll('[data-restore]').forEach(b => b.onclick = () => run(b, () => api('setTeamStatus', { id: b.dataset.restore, status: 'active' }), 'คืนสถานะแล้ว'));
    p.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editTeam(d.teams.find(t => t.id === b.dataset.edit)));
  }

  function editTeam(t) {
    const comp = d.competitions.find(c => c.id === t.comp_id);
    const dl = modal(`แก้ไขทีม ${t.id} · ${comp.name}`, `<form novalidate><div id="tf"></div><div id="msg"></div><button class="btn block" style="margin-top:12px">บันทึก</button></form>`, { wide: true });
    const read = teamForm(dl.querySelector('#tf'), comp, t, d.schools.map(x => x.name));
    dl.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const { errors, data } = read();
      if (errors.length) { dl.querySelector('#msg').innerHTML = `<div class="form-msg err">${errors.map(esc).join('<br>')}</div>`; return; }
      if (await run(e.submitter, () => api('adminSaveTeam', { id: t.id, ...data }), 'บันทึกแล้ว')) dl.close();
    };
  }

  // ---------- รายการแข่งขัน ----------
  function paneComps(p) {
    p.innerHTML = `<div class="toolbar"><button class="btn sm" id="add">+ เพิ่มรายการ</button>
      <span class="small muted">ลบได้เฉพาะรายการที่ยังไม่มีผู้สมัคร · ถ้าไม่ต้องการแสดงให้ปิดการใช้งาน</span></div>
      <div class="table-wrap"><table><thead><tr><th>ลำดับ</th><th>รายการ</th><th>กลุ่มสาระ</th><th>ระดับ</th><th>คน/ทีม</th><th>โควตา/รร.</th><th>สมัคร</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${d.competitions.map(c => {
        const n = d.teams.filter(t => t.comp_id === c.id && t.status !== 'cancelled').length;
        return `<tr><td>${c.sort}</td><td><b>${esc(c.name)}</b></td><td>${esc(c.department)}</td><td class="small">${esc(c.levels.join(', '))}</td>
          <td>${c.min_members === c.max_members ? c.max_members : c.min_members + '–' + c.max_members}</td><td>${c.quota_per_school || '∞'}</td>
          <td>${n}${c.max_teams_total ? '/' + c.max_teams_total : ''}</td>
          <td>${c.active ? '<span class="chip ok">เปิด</span>' : '<span class="chip">ปิด</span>'}</td>
          <td><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-edit="${esc(c.id)}">แก้ไข</button>${n ? '' : `<button class="btn danger sm" data-del="${esc(c.id)}">ลบ</button>`}</div></td></tr>`;
      }).join('') || '<tr><td colspan="9" class="muted center">ยังไม่มีรายการ</td></tr>'}</tbody></table></div>`;
    p.querySelector('#add').onclick = () => editComp({});
    p.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editComp(d.competitions.find(c => c.id === b.dataset.edit)));
    p.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (await confirmBox('ลบรายการ', `ลบ "${compName(b.dataset.del)}"? การลบย้อนกลับไม่ได้`, 'ลบ', true)) run(b, () => api('deleteCompetition', { id: b.dataset.del }), 'ลบแล้ว');
    });
  }

  function editComp(c) {
    const v = k => esc(c[k] ?? '');
    const crit = c.criteria?.length ? c.criteria : [{ name: '', max: '' }];
    const users = d.users.filter(u => c.id && u.comp_ids.split(',').includes(c.id)).map(u => u.display_name).join(', ');
    const dl = modal(c.id ? 'แก้ไขรายการ' : 'เพิ่มรายการแข่งขัน', `<form novalidate>
      <div class="row"><div class="field" style="grid-column:span 2"><label class="req">ชื่อรายการ</label><input name="name" value="${v('name')}"></div>
        <div class="field"><label>กลุ่มสาระ/งาน</label><input name="department" value="${v('department')}"></div>
        <div class="field"><label>ลำดับการแสดง</label><input name="sort" type="number" value="${v('sort') || d.competitions.length + 1}"></div></div>
      <div class="field"><span class="label">ระดับชั้นที่สมัครได้</span><div class="checks">${GRADES.map(g => `<label><input type="checkbox" name="lv" value="${g}" ${(c.levels || []).includes(g) ? 'checked' : ''}> ${g}</label>`).join('')}</div></div>
      <div class="row">
        <div class="field"><label>นักเรียนต่อทีม (ต่ำสุด)</label><input name="min_members" type="number" min="1" value="${v('min_members') || 1}"></div>
        <div class="field"><label>นักเรียนต่อทีม (สูงสุด)</label><input name="max_members" type="number" min="1" value="${v('max_members') || 1}"></div>
        <div class="field"><label>ครูต่อทีม (สูงสุด)</label><input name="max_teachers" type="number" min="1" value="${v('max_teachers') || 1}"></div>
        <div class="field"><label>โควตาต่อโรงเรียน (0=ไม่จำกัด)</label><input name="quota_per_school" type="number" min="0" value="${v('quota_per_school') || (c.id ? 0 : 1)}"></div>
        <div class="field"><label>รับทั้งหมด (0=ไม่จำกัด)</label><input name="max_teams_total" type="number" min="0" value="${v('max_teams_total') || 0}"></div>
      </div>
      <div class="row">
        <div class="field"><label>เวลาเริ่ม</label><input name="time_start" type="time" value="${v('time_start')}"></div>
        <div class="field"><label>เวลาสิ้นสุด</label><input name="time_end" type="time" value="${v('time_end')}"></div>
        <div class="field"><label>รายงานตัว</label><input name="report_time" type="time" value="${v('report_time')}"></div>
        <div class="field" style="grid-column:span 2"><label>สถานที่</label><input name="venue" value="${v('venue')}"></div>
      </div>
      <div class="field"><label>รูปแบบและวิธีการแข่งขัน</label><textarea name="description">${v('description')}</textarea></div>
      <div class="field"><label>กติกาการแข่งขัน</label><textarea name="rules">${v('rules')}</textarea></div>
      <div class="row"><div class="field"><label>อุปกรณ์ที่ผู้แข่งขันเตรียมมาเอง</label><textarea name="equipment_self">${v('equipment_self')}</textarea></div>
        <div class="field"><label>อุปกรณ์ที่โรงเรียนจัดให้</label><textarea name="equipment_provided">${v('equipment_provided')}</textarea></div></div>
      <div class="field"><span class="label">เกณฑ์การให้คะแนน <b id="sum" class="gold"></b></span><div id="crit"></div>
        <button type="button" class="btn subtle sm" id="addc" style="margin-top:6px">+ เพิ่มเกณฑ์</button></div>
      <div class="field"><label>วิธีให้เหรียญ</label><select name="medal_by">
        <option value="score" ${c.medal_by !== 'rank' ? 'selected' : ''}>ตามเกณฑ์คะแนน (ร้อยละของคะแนนเต็ม ทอง/เงิน/ทองแดง/เข้าร่วม)</option>
        <option value="rank" ${c.medal_by === 'rank' ? 'selected' : ''}>ตามอันดับ (ที่ 1 ทอง · ที่ 2 เงิน · ที่ 3 ทองแดง · ที่เหลือเข้าร่วม) เหมาะกับกีฬา/แข่งแพ้คัดออก</option></select></div>
      <div class="field"><label>รางวัล</label><textarea name="prizes">${v('prizes')}</textarea></div>
      <div class="row"><div class="field"><label>ครูผู้รับผิดชอบ</label><input name="contact_name" value="${v('contact_name')}"></div>
        <div class="field"><label>เบอร์ติดต่อ</label><input name="contact_phone" value="${v('contact_phone')}"></div></div>
      <div class="checks"><label><input type="checkbox" name="active" ${c.active === false ? '' : 'checked'}> เปิดใช้งาน (แสดงบนเว็บและรับสมัคร)</label>
</div>
      ${users ? `<p class="small muted">ครูที่ดูแล: ${esc(users)}</p>` : ''}
      <button class="btn block" style="margin-top:16px">บันทึกรายการ</button></form>`, { wide: true });
    const f = dl.querySelector('form');
    const critBox = dl.querySelector('#crit');
    const critRow = x => `<div class="row crit" style="grid-template-columns:1fr 110px 40px;margin-bottom:6px"><input placeholder="รายการประเมิน" value="${esc(x.name)}" data-k="name"><input type="number" placeholder="คะแนน" value="${esc(x.max)}" data-k="max"><button type="button" class="icon-btn" data-delc>×</button></div>`;
    const sum = () => { dl.querySelector('#sum').textContent = 'รวม ' + [...critBox.querySelectorAll('[data-k=max]')].reduce((s2, i) => s2 + (Number(i.value) || 0), 0) + ' คะแนน'; };
    critBox.innerHTML = crit.map(critRow).join('');
    critBox.oninput = sum;
    critBox.onclick = e => { if (e.target.matches('[data-delc]')) { e.target.closest('.crit').remove(); sum(); } };
    dl.querySelector('#addc').onclick = () => { critBox.insertAdjacentHTML('beforeend', critRow({ name: '', max: '' })); };
    sum();
    f.onsubmit = async e => {
      e.preventDefault();
      const data = { id: c.id };
      ['name', 'department', 'sort', 'min_members', 'max_members', 'max_teachers', 'quota_per_school', 'max_teams_total', 'time_start', 'time_end', 'report_time', 'venue', 'description', 'rules', 'equipment_self', 'equipment_provided', 'prizes', 'contact_name', 'contact_phone']
        .forEach(k => { data[k] = f[k].value; });
      data.levels = [...f.querySelectorAll('[name=lv]:checked')].map(i => i.value);
      data.active = f.active.checked;
      data.medal_by = f.medal_by.value;
      data.criteria = [...critBox.querySelectorAll('.crit')].map(r => ({ name: r.querySelector('[data-k=name]').value, max: r.querySelector('[data-k=max]').value }));
      if (!data.levels.length) return toast('กรุณาเลือกระดับชั้นอย่างน้อย 1 ชั้น', 'err');
      if (await run(e.submitter, () => api('saveCompetition', data), 'บันทึกรายการแล้ว')) dl.close();
    };
  }

  // ---------- ผลการแข่งขัน ----------
  function paneResults(p) {
    const on = d.config.RESULTS_PUBLIC === 'TRUE';
    const info = d.competitions.map(c => {
      const ts = d.teams.filter(t => t.comp_id === c.id && t.status !== 'cancelled');
      const done = ts.filter(t => t.total !== null || t.rank_manual || t.medal_manual).length;
      const verified = ts.length > 0 && ts.every(t => t.verified);
      const m = k => ts.filter(t => t.medal === k).length;
      return { c, ts, done, verified, medals: [m('ทอง'), m('เงิน'), m('ทองแดง'), m('เข้าร่วม')] };
    });
    const ready = info.filter(x => x.verified && !x.c.results_published);
    const tallyIn = {};
    info.filter(x => x.c.results_published).forEach(x => { tallyIn[x.c.id] = x.ts.filter(t => t.medal && t.medal !== ABSENT).map(t => ({ school: t.school, medal: t.medal })); });
    const tally = medalTally(tallyIn);
    p.innerHTML = `<div class="card" style="margin-bottom:16px"><div class="toolbar" style="justify-content:space-between;margin:0">
        <div><b>หน้าประกาศผลสาธารณะ:</b> ${on ? '<span class="chip ok">เปิดอยู่</span>' : '<span class="chip">ปิดอยู่</span>'}
          <div class="small muted">เปิดแล้วผู้เข้าชมเห็นผลเฉพาะรายการที่กด "ประกาศผล" · หน้าเว็บอัปเดตเองทุก 30 วินาที</div></div>
        <div class="btn-row"><button class="btn ${on ? 'ghost' : ''} sm" id="master">${on ? 'ปิดหน้าประกาศผล' : 'เปิดหน้าประกาศผล'}</button>
          ${ready.length ? `<button class="btn sm" id="pubAll">ประกาศทุกรายการที่ยืนยันแล้ว (${ready.length})</button>` : ''}
          <button class="btn subtle sm" id="xlsx">⬇ Excel ผลทั้งหมด</button><button class="btn subtle sm" id="rf">รีเฟรช</button></div></div></div>
      <div class="table-wrap"><table><thead><tr><th>รายการ</th><th>กรอกผลแล้ว</th><th>🥇</th><th>🥈</th><th>🥉</th><th>เข้าร่วม</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${info.map(x => `<tr><td><b>${esc(x.c.name)}</b><div class="small muted">${x.c.medal_by === 'rank' ? 'เหรียญตามอันดับ' : 'เหรียญตามคะแนน'}</div></td>
        <td>${x.done}/${x.ts.length}</td>${x.medals.map(n => `<td>${n || ''}</td>`).join('')}
        <td>${x.c.results_published ? '<span class="chip ok">ประกาศแล้ว</span>' : x.verified ? '<span class="chip gold">ยืนยันแล้ว</span>' : x.ts.length ? '<span class="chip">รอผล</span>' : '<span class="chip">ไม่มีผู้สมัคร</span>'}</td>
        <td><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-score="${esc(x.c.id)}">ดู/แก้คะแนน</button>
          ${x.c.results_published ? `<button class="btn danger sm" data-unpub="${esc(x.c.id)}">ยกเลิกประกาศ</button>` : x.verified ? `<button class="btn sm" data-pub="${esc(x.c.id)}">ประกาศผล</button>` : ''}</div></td></tr>`).join('') || '<tr><td colspan="8" class="muted center">ยังไม่มีรายการ</td></tr>'}
      </tbody></table></div>
      <div class="card" style="margin-top:16px"><h3 class="gold">สรุปเหรียญรายโรงเรียน <span class="small muted">(เฉพาะรายการที่ประกาศแล้ว)</span></h3>
        ${tally.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>โรงเรียน</th><th>ทอง</th><th>เงิน</th><th>ทองแดง</th><th>เข้าร่วม</th></tr></thead><tbody>
        ${tally.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.school)}</td><td>${x.gold}</td><td>${x.silver}</td><td>${x.bronze}</td><td>${x.join}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">ยังไม่มีรายการที่ประกาศผล</p>'}</div>`;
    p.querySelector('#master').onclick = e => run(e.currentTarget, () => api('saveConfig', { RESULTS_PUBLIC: on ? 'FALSE' : 'TRUE' }), on ? 'ปิดหน้าประกาศผลแล้ว' : 'เปิดหน้าประกาศผลแล้ว');
    p.querySelector('#pubAll')?.addEventListener('click', async e => {
      const btn = e.currentTarget;
      if (await confirmBox('ประกาศผล', `ประกาศผล ${ready.length} รายการ: ${ready.map(x => x.c.name).join(', ')}`, 'ประกาศผล')) run(btn, () => api('publishResults', { comp_ids: ready.map(x => x.c.id), published: true }), 'ประกาศผลแล้ว');
    });
    p.querySelector('#rf').onclick = e => run(e.currentTarget, async () => {}, 'อัปเดตข้อมูลแล้ว');
    p.querySelector('#xlsx').onclick = () => import('../xlsx.js').then(m => m.downloadXlsx(`ผลการแข่งขัน_${new Date().toISOString().slice(0, 10)}.xlsx`, resultSheets(d.competitions, d.teams)));
    p.querySelectorAll('[data-pub]').forEach(b => b.onclick = () => run(b, () => api('publishResults', { comp_id: b.dataset.pub, published: true }), 'ประกาศผลแล้ว'));
    p.querySelectorAll('[data-unpub]').forEach(b => b.onclick = async () => {
      if (await confirmBox('ยกเลิกประกาศผล', `ซ่อนผล "${compName(b.dataset.unpub)}" จากหน้าประกาศผล?`, 'ยกเลิกประกาศ', true)) run(b, () => api('publishResults', { comp_id: b.dataset.unpub, published: false }), 'ยกเลิกประกาศแล้ว');
    });
    p.querySelectorAll('[data-score]').forEach(b => b.onclick = () => {
      sessionStorage.setItem('jf_staff_comp', b.dataset.score); sessionStorage.setItem('jf_staff_view', 'score'); location.hash = '#/staff';
    });
  }

  // ---------- เกียรติบัตร ----------
  function paneCerts(p) {
    const c = d.config;
    const sum = d.cert_summary || {};
    const pub = c.CERT_PUBLIC === 'TRUE';
    const rows = d.competitions.filter(x => x.results_published || sum[x.id]);
    const pending = Object.values(sum).reduce((n, x) => n + x.pending, 0);
    let sig = c.CERT_SIGNATURE || '';
    p.innerHTML = `<div class="card" style="margin-bottom:16px"><div class="toolbar" style="justify-content:space-between;margin:0">
        <div><b>ดาวน์โหลดเกียรติบัตรสาธารณะ:</b> ${pub ? '<span class="chip ok">เปิดอยู่</span>' : '<span class="chip">ปิดอยู่</span>'}
          <div class="small muted">เปิดแล้วผู้ประสานงานโรงเรียนดาวน์โหลดได้ที่เมนู "เกียรติบัตร" (ยืนยันด้วยชื่อโรงเรียน + เบอร์โทร หรือรหัสทีม) · การสแกน QR ตรวจสอบใช้ได้ตลอด</div></div>
        <div class="btn-row"><button class="btn ${pub ? 'ghost' : ''} sm" id="pub">${pub ? 'ปิดการดาวน์โหลด' : 'เปิดให้ดาวน์โหลด'}</button>
          ${pending ? `<button class="btn sm" id="issue">ออกเลขที่ค้าง (${pending})</button>` : ''}</div></div></div>

      <form class="card" id="sf" novalidate style="margin-bottom:16px"><h3 class="gold" style="margin-top:0">ผู้ลงนามและวันที่</h3>
        <div class="row"><div class="field"><label>ชื่อผู้ลงนาม (ไม่ต้องใส่วงเล็บ)</label><input name="CERT_SIGNER_NAME" value="${esc(c.CERT_SIGNER_NAME || '')}" placeholder="เช่น นายสมชาย ใจดี"></div>
          <div class="field"><label>ตำแหน่ง</label><input name="CERT_SIGNER_TITLE" value="${esc(c.CERT_SIGNER_TITLE || '')}"></div>
          <div class="field"><label>วันที่ในเกียรติบัตร</label><input name="CERT_DATE" type="date" value="${esc(c.CERT_DATE || c.EVENT_DATE || '')}"></div></div>
        <div class="field"><label>ลายเซ็น (ภาพ PNG พื้นใส หรือพื้นขาว)</label>
          <div class="sig-box"><span id="sigPrev">${sig ? `<img src="${esc(sig)}" alt="ลายเซ็น">` : '<span class="muted small">ยังไม่มีลายเซ็น — จะเว้นที่ว่างไว้ให้เซ็นสด</span>'}</span>
            <input type="file" id="sigFile" accept="image/png,image/jpeg,image/webp"><button type="button" class="btn subtle sm" id="sigDel" ${sig ? '' : 'style="display:none"'}>ลบลายเซ็น</button></div></div>
        <div class="btn-row"><button class="btn">บันทึก</button><button type="button" class="btn subtle" id="sample">👁 ดูตัวอย่าง 3 แบบ</button></div>
        <div id="samples"></div></form>

      <div class="table-wrap"><table><thead><tr><th>รายการ</th><th>ผู้ได้รับรางวัล</th><th>เข้าร่วม</th><th>ครูผู้ฝึกสอน</th><th>รอออกเลข</th><th></th></tr></thead><tbody>
      ${rows.map(x => { const s = sum[x.id] || { winner: 0, participant: 0, coach: 0, pending: 0 };
    return `<tr><td><b>${esc(x.name)}</b>${x.results_published ? '' : '<div class="small muted">ยกเลิกประกาศผลแล้ว (เกียรติบัตรถูกระงับ)</div>'}</td><td>${s.winner}</td><td>${s.participant}</td><td>${s.coach}</td><td>${s.pending || ''}</td>
        <td>${x.results_published ? `<button class="btn subtle sm" data-cert="${esc(x.id)}">🎓 ดู/ดาวน์โหลด</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted center">ยังไม่มีรายการที่ประกาศผล — เกียรติบัตรออกให้อัตโนมัติเมื่อกด "ประกาศผล"</td></tr>'}
      </tbody></table></div>`;

    p.querySelector('#pub').onclick = e => run(e.currentTarget, () => api('saveConfig', { CERT_PUBLIC: pub ? 'FALSE' : 'TRUE' }), pub ? 'ปิดการดาวน์โหลดแล้ว' : 'เปิดให้ดาวน์โหลดเกียรติบัตรแล้ว');
    p.querySelector('#issue')?.addEventListener('click', e => run(e.currentTarget, () => api('issueCerts', {}), 'ออกเลขที่เกียรติบัตรแล้ว'));
    p.querySelectorAll('[data-cert]').forEach(b => b.onclick = () => openCertsDialog(d.competitions.find(x => x.id === b.dataset.cert), b, { admin: true }));

    const f = p.querySelector('#sf');
    const showSig = () => {
      p.querySelector('#sigPrev').innerHTML = sig ? `<img src="${esc(sig)}" alt="ลายเซ็น">` : '<span class="muted small">ยังไม่มีลายเซ็น — จะเว้นที่ว่างไว้ให้เซ็นสด</span>';
      p.querySelector('#sigDel').style.display = sig ? '' : 'none';
    };
    p.querySelector('#sigFile').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try { sig = await shrinkSignature(file); showSig(); toast('เลือกลายเซ็นแล้ว กด "บันทึก" เพื่อใช้งาน'); }
      catch (err) { toast(err.message, 'err'); }
    };
    p.querySelector('#sigDel').onclick = () => { sig = ''; p.querySelector('#sigFile').value = ''; showSig(); };
    const formEvent = () => ({
      name: c.EVENT_NAME, subtitle: c.EVENT_SUBTITLE, host: c.HOST_SCHOOL, date: f.CERT_DATE.value || c.EVENT_DATE,
      signer_name: f.CERT_SIGNER_NAME.value.trim(), signer_title: f.CERT_SIGNER_TITLE.value.trim(), signature: sig,
    });
    p.querySelector('#sample').onclick = async e => {
      const btn = e.currentTarget;
      busy(btn, true, 'กำลังวาด…');
      try {
        const comp = d.competitions[0]?.name || 'คณิตคิดเร็ว';
        const base = { no: '', code: '', school: 'บ้านหนองกระดี่', comp };
        const samples = [
          { ...base, type: 'winner', prefix: 'เด็กหญิง', first_name: 'ใบเตย', last_name: 'รักเรียน', medal: 'ทอง', award: 'รางวัลเหรียญทอง ชนะเลิศ' },
          { ...base, type: 'participant', prefix: 'เด็กชาย', first_name: 'ต้นกล้า', last_name: 'ใฝ่รู้', medal: '', award: '' },
          { ...base, type: 'coach', prefix: 'นาง', first_name: 'มาลี', last_name: 'สอนดี', medal: 'เงิน', award: 'รางวัลเหรียญเงิน รองชนะเลิศอันดับ 1' },
        ];
        const ev = formEvent();
        const box = p.querySelector('#samples');
        box.className = 'cert-samples';
        box.innerHTML = '';
        for (const s of samples) {
          const cv = await renderCert(s, ev, 0.4);
          cv.className = 'cert-canvas';
          const fig = document.createElement('figure');
          fig.append(cv);
          fig.insertAdjacentHTML('beforeend', `<figcaption>${esc(CERT_TYPE_LABEL[s.type])}</figcaption>`);
          box.append(fig);
        }
      } catch (err) { console.error(err); toast('วาดตัวอย่างไม่สำเร็จ', 'err'); } finally { busy(btn, false); }
    };
    f.onsubmit = e => {
      e.preventDefault();
      run(e.submitter, () => api('saveConfig', {
        CERT_SIGNER_NAME: f.CERT_SIGNER_NAME.value, CERT_SIGNER_TITLE: f.CERT_SIGNER_TITLE.value,
        CERT_DATE: f.CERT_DATE.value, CERT_SIGNATURE: sig,
      }), 'บันทึกการตั้งค่าเกียรติบัตรแล้ว');
    };
  }

  // ---------- โรงเรียน ----------
  function paneSchools(p) {
    const count = id => d.teams.filter(t => t.school_id === id && t.status !== 'cancelled').length;
    p.innerHTML = `<form class="toolbar" id="addf" novalidate><input name="name" placeholder="ชื่อโรงเรียน (ไม่ต้องใส่คำว่าโรงเรียน)"><button class="btn sm">+ เพิ่มโรงเรียน</button></form>
      <div class="table-wrap"><table><thead><tr><th>รหัส</th><th>ชื่อโรงเรียน</th><th>ทีมที่สมัคร</th><th></th></tr></thead><tbody>
      ${d.schools.slice().sort((a, b) => a.name.localeCompare(b.name, 'th')).map(x => `<tr><td>${esc(x.id)}</td><td>${esc(x.name)}</td><td>${count(x.id)}</td>
        <td><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-ren="${esc(x.id)}">เปลี่ยนชื่อ</button>${count(x.id) ? '' : `<button class="btn danger sm" data-del="${esc(x.id)}">ลบ</button>`}</div></td></tr>`).join('')}
      </tbody></table></div>`;
    p.querySelector('#addf').onsubmit = e => { e.preventDefault(); run(e.submitter, () => api('saveSchool', { name: e.target.name.value }), 'เพิ่มแล้ว'); };
    p.querySelectorAll('[data-ren]').forEach(b => b.onclick = () => {
      const x = d.schools.find(s2 => s2.id === b.dataset.ren);
      const dl = modal('เปลี่ยนชื่อโรงเรียน', `<form novalidate><div class="field"><input name="n" value="${esc(x.name)}"></div><p class="small muted">ชื่อในทีมที่สมัครแล้วจะเปลี่ยนตาม</p><button class="btn block">บันทึก</button></form>`);
      dl.querySelector('form').onsubmit = async e => { e.preventDefault(); if (await run(e.submitter, () => api('saveSchool', { id: x.id, name: e.target.n.value }), 'บันทึกแล้ว')) dl.close(); };
    });
    p.querySelectorAll('[data-del]').forEach(b => b.onclick = () => run(b, () => api('deleteSchool', { id: b.dataset.del }), 'ลบแล้ว'));
  }

  // ---------- ผู้ใช้ ----------
  function paneUsers(p) {
    p.innerHTML = `<div class="toolbar"><button class="btn sm" id="add">+ เพิ่มผู้ใช้</button><span class="small muted">ครูประจำรายการเห็นเฉพาะรายการที่ได้รับมอบหมาย</span></div>
      <div class="table-wrap"><table><thead><tr><th>ชื่อผู้ใช้</th><th>ชื่อที่แสดง</th><th>สิทธิ์</th><th>รายการที่ดูแล</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${d.users.map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.display_name)}</td><td>${u.role === 'admin' ? 'ผู้ดูแลระบบ' : 'ครูประจำรายการ'}</td>
        <td class="small">${u.comp_ids.split(',').filter(Boolean).map(id => esc(compName(id))).join('<br>') || '-'}</td>
        <td>${u.active ? '<span class="chip ok">ใช้งาน</span>' : '<span class="chip">ปิด</span>'}</td>
        <td><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-edit="${esc(u.username)}">แก้ไข</button>${u.username === s.user.username ? '' : `<button class="btn danger sm" data-del="${esc(u.username)}">ลบ</button>`}</div></td></tr>`).join('')}
      </tbody></table></div>`;
    p.querySelector('#add').onclick = () => editUser({ role: 'staff', comp_ids: '', active: true });
    p.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editUser(d.users.find(u => u.username === b.dataset.edit)));
    p.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (await confirmBox('ลบผู้ใช้', `ลบบัญชี ${b.dataset.del}?`, 'ลบ', true)) run(b, () => api('deleteUser', { username: b.dataset.del }), 'ลบแล้ว');
    });
  }

  function editUser(u) {
    const isNew = !u.username;
    const ids = (u.comp_ids || '').split(',');
    const dl = modal(isNew ? 'เพิ่มผู้ใช้' : 'แก้ไขผู้ใช้ ' + u.username, `<form novalidate>
      <div class="row"><div class="field"><label class="req">ชื่อผู้ใช้ (a-z, 0-9)</label><input name="username" value="${esc(u.username || '')}" ${isNew ? '' : 'readonly'} autocapitalize="none"></div>
        <div class="field"><label>ชื่อที่แสดง</label><input name="display_name" value="${esc(u.display_name || '')}"></div></div>
      <div class="row"><div class="field"><label>สิทธิ์</label><select name="role"><option value="staff" ${u.role === 'staff' ? 'selected' : ''}>ครูประจำรายการ</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>ผู้ดูแลระบบ</option></select></div>
        <div class="field"><label>${isNew ? 'รหัสผ่าน (อย่างน้อย 8 ตัว)' : 'ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)'}</label><input name="password" type="text" autocomplete="new-password"></div></div>
      <div class="field"><span class="label">รายการที่ดูแล</span><div class="checks">${d.competitions.map(c => `<label><input type="checkbox" name="c" value="${esc(c.id)}" ${ids.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div></div>
      <div class="checks"><label><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> เปิดใช้งาน</label></div>
      <button class="btn block" style="margin-top:14px">บันทึก</button></form>`);
    const f = dl.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      const data = { username: f.username.value, display_name: f.display_name.value, role: f.role.value, password: f.password.value,
        comp_ids: [...f.querySelectorAll('[name=c]:checked')].map(i => i.value), active: f.active.checked };
      if (await run(e.submitter, () => api('saveUser', data), 'บันทึกผู้ใช้แล้ว')) dl.close();
    };
  }

  // ---------- ตั้งค่า ----------
  function paneSettings(p) {
    const c = d.config;
    const toLocal = iso => { const t = new Date(iso); if (isNaN(t)) return ''; return new Date(t.getTime() + 7 * 3600e3).toISOString().slice(0, 16); };
    p.innerHTML = `<form class="card" novalidate style="max-width:820px">
      <div class="row"><div class="field" style="grid-column:span 2"><label>ชื่องาน</label><input name="EVENT_NAME" value="${esc(c.EVENT_NAME)}"></div></div>
      <div class="row"><div class="field"><label>คำโปรย</label><input name="EVENT_SUBTITLE" value="${esc(c.EVENT_SUBTITLE)}"></div>
        <div class="field"><label>โรงเรียนเจ้าภาพ</label><input name="HOST_SCHOOL" value="${esc(c.HOST_SCHOOL)}"></div></div>
      <div class="row"><div class="field"><label>วันจัดงาน</label><input name="EVENT_DATE" type="date" value="${esc(c.EVENT_DATE)}"></div>
        <div class="field"><label>เปิดรับสมัคร</label><input name="REG_OPEN" type="datetime-local" value="${toLocal(c.REG_OPEN)}"></div>
        <div class="field"><label>ปิดรับสมัคร</label><input name="REG_CLOSE" type="datetime-local" value="${toLocal(c.REG_CLOSE)}"></div></div>
      <div class="row"><div class="field"><label>เหรียญทอง ≥</label><input name="MEDAL_GOLD" type="number" value="${esc(c.MEDAL_GOLD)}"></div>
        <div class="field"><label>เหรียญเงิน ≥</label><input name="MEDAL_SILVER" type="number" value="${esc(c.MEDAL_SILVER)}"></div>
        <div class="field"><label>เหรียญทองแดง ≥</label><input name="MEDAL_BRONZE" type="number" value="${esc(c.MEDAL_BRONZE)}"></div></div>
      <div class="field"><label>ช่องทางติดต่อผู้จัด (แสดงท้ายเว็บ)</label><input name="CONTACT" value="${esc(c.CONTACT)}" placeholder="เช่น ครูสตางค์ 08x-xxx-xxxx"></div>
      <div class="checks"><label><input type="checkbox" name="RESULTS_PUBLIC" ${c.RESULTS_PUBLIC === 'TRUE' ? 'checked' : ''}> เปิดหน้าประกาศผล</label>
        <label><input type="checkbox" name="CERT_PUBLIC" ${c.CERT_PUBLIC === 'TRUE' ? 'checked' : ''}> เปิดให้ดาวน์โหลดเกียรติบัตร</label></div>
      <button class="btn" style="margin-top:16px">บันทึกการตั้งค่า</button>
      <p class="small muted" style="margin-top:12px">ข้อมูลทั้งหมดเก็บใน Google Sheet "เปิดบ้าน 70" · แก้ใน Sheet โดยตรงได้ แต่ระวังอย่าเปลี่ยนหัวคอลัมน์</p></form>`;
    p.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const f = e.target;
      const data = {};
      ['EVENT_NAME', 'EVENT_SUBTITLE', 'HOST_SCHOOL', 'EVENT_DATE', 'MEDAL_GOLD', 'MEDAL_SILVER', 'MEDAL_BRONZE', 'CONTACT'].forEach(k => { data[k] = f[k].value; });
      data.REG_OPEN = f.REG_OPEN.value + ':00+07:00';
      data.REG_CLOSE = f.REG_CLOSE.value + ':59+07:00';
      data.RESULTS_PUBLIC = f.RESULTS_PUBLIC.checked ? 'TRUE' : 'FALSE';
      data.CERT_PUBLIC = f.CERT_PUBLIC.checked ? 'TRUE' : 'FALSE';
      run(e.submitter, () => api('saveConfig', data), 'บันทึกการตั้งค่าแล้ว');
    };
  }

  draw();
}

/** ย่อภาพลายเซ็นให้กว้างไม่เกิน 600px แล้วแปลงเป็น PNG data URL (เก็บในชีตได้) */
function shrinkSignature(file) {
  return new Promise((resolve, reject) => {
    if (file.size > 8e6) return reject(new Error('ไฟล์ใหญ่เกินไป (เกิน 8 MB)'));
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      for (const w of [600, 480, 360, 280]) {
        const k = Math.min(1, w / im.width);
        const cv = document.createElement('canvas');
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        const out = cv.toDataURL('image/png');
        if (out.length < 44000) return resolve(out);
      }
      reject(new Error('ภาพลายเซ็นละเอียดเกินไป กรุณาครอปให้เหลือเฉพาะลายเซ็น'));
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('อ่านไฟล์ภาพไม่ได้')); };
    im.src = url;
  });
}
