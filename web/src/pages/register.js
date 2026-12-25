import { api, getPublic, invalidatePublic } from '../api.js';
import { esc, thDate, regState, toast, busy, confirmBox, fullName, modal } from '../util.js';
import { STUDENT_PREFIX, TEACHER_PREFIX, GRADES } from '../config.js';

const opt = (list, v) => list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');

function personRow(role, i, p, comp) {
  const levels = comp.levels.length ? comp.levels : GRADES;
  if (role === 'student') {
    return `<div class="person" data-role="student">
      <span class="n">${i + 1}</span>
      <select name="prefix" aria-label="คำนำหน้า"><option value="">คำนำหน้า</option>${opt(STUDENT_PREFIX, p.prefix)}</select>
      <input name="first_name" placeholder="ชื่อ" value="${esc(p.first_name)}" aria-label="ชื่อ" required />
      <input name="last_name" placeholder="นามสกุล" value="${esc(p.last_name)}" aria-label="นามสกุล" required />
      <select name="grade" aria-label="ชั้น"><option value="">ชั้น</option>${opt(levels, p.grade)}</select>
      <button type="button" class="icon-btn" data-del aria-label="ลบแถว">×</button>
    </div>`;
  }
  return `<div class="person teacher" data-role="teacher">
    <span class="n">${i + 1}</span>
    <input name="prefix" list="tprefix" placeholder="คำนำหน้า" value="${esc(p.prefix)}" aria-label="คำนำหน้า" />
    <input name="first_name" placeholder="ชื่อ" value="${esc(p.first_name)}" aria-label="ชื่อ" required />
    <input name="last_name" placeholder="นามสกุล" value="${esc(p.last_name)}" aria-label="นามสกุล" required />
    <button type="button" class="icon-btn" data-del aria-label="ลบแถว">×</button>
  </div>`;
}

/**
 * ฟอร์มข้อมูลทีม ใช้ร่วมกันทั้งสมัครใหม่ / แก้ไขเอง / admin แก้ไข
 * draftKey: เก็บสิ่งที่กรอกไว้ในแท็บนี้ (sessionStorage) กลับมาแล้วกรอกต่อได้ — ล้างด้วย clearDraft เมื่อส่งสำเร็จ
 * คืน function อ่านค่าจากฟอร์ม
 */
const DRAFT = 'jf_draft_';
export function clearDraft(key) { try { sessionStorage.removeItem(DRAFT + key); } catch { /* ignore */ } }
function loadDraft(key) { try { return JSON.parse(sessionStorage.getItem(DRAFT + key)); } catch { return null; } }

export function teamForm(root, comp, init, schools, { showSchool = true, draftKey = '' } = {}) {
  const draft = draftKey ? loadDraft(draftKey) : null;
  if (draft) init = draft;
  const st = init.students?.length ? init.students : Array.from({ length: comp.min_members }, () => ({}));
  const te = init.teachers?.length ? init.teachers : [{}];
  root.innerHTML = `${draft ? '<div class="form-msg ok small" id="draftMsg">กู้คืนข้อมูลที่กรอกค้างไว้แล้ว <button type="button" class="btn subtle sm" id="draftClear">ล้างแล้วเริ่มใหม่</button></div>' : ''}
    <datalist id="tprefix">${TEACHER_PREFIX.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <datalist id="schoolList">${(schools || []).map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    ${showSchool ? `<div class="field"><label class="req" for="f-school">โรงเรียน</label>
      <input id="f-school" name="school" list="schoolList" placeholder="พิมพ์หรือเลือกชื่อโรงเรียน (ไม่ต้องพิมพ์คำว่าโรงเรียน)" value="${esc(init.school || '')}" autocomplete="off" />
      <span class="small muted">ถ้าไม่พบในรายการ พิมพ์ชื่อโรงเรียนได้เลย ระบบจะเพิ่มให้</span></div>` : ''}
    <div class="row">
      <div class="field"><label class="req" for="f-cname">ชื่อผู้ประสานงาน</label><input id="f-cname" name="coord_name" value="${esc(init.coord_name || '')}" autocomplete="name" /></div>
      <div class="field"><label class="req" for="f-cphone">เบอร์โทรศัพท์</label><input id="f-cphone" name="coord_phone" inputmode="tel" placeholder="0xxxxxxxxx" value="${esc(init.coord_phone || '')}" autocomplete="tel" /></div>
    </div>
    <h3 class="gold" style="margin-top:10px">นักเรียน <span class="small muted">(${comp.min_members === comp.max_members ? comp.max_members : comp.min_members + '–' + comp.max_members} คน · ${esc(comp.levels.join(', '))})</span></h3>
    <div id="students">${st.map((p, i) => personRow('student', i, p, comp)).join('')}</div>
    <button type="button" class="btn subtle sm" id="addStudent">+ เพิ่มนักเรียน</button>
    <h3 class="gold" style="margin-top:22px">ครูผู้ฝึกสอน <span class="small muted">(1–${comp.max_teachers} คน)</span></h3>
    <div id="teachers">${te.map((p, i) => personRow('teacher', i, p, comp)).join('')}</div>
    <button type="button" class="btn subtle sm" id="addTeacher">+ เพิ่มครู</button>
    <p class="small muted" style="margin-top:14px">ชื่อ–นามสกุลจะถูกพิมพ์ลงเกียรติบัตรตามที่กรอก กรุณาตรวจสอบให้ถูกต้อง · ถ้าไม่มีนามสกุลให้ใส่ -</p>`;

  const renumber = () => {
    ['students', 'teachers'].forEach(id => root.querySelectorAll(`#${id} .person`).forEach((el, i) => { el.querySelector('.n').textContent = i + 1; }));
    const ns = root.querySelectorAll('#students .person').length;
    const nt = root.querySelectorAll('#teachers .person').length;
    root.querySelector('#addStudent').classList.toggle('hidden', ns >= comp.max_members);
    root.querySelector('#addTeacher').classList.toggle('hidden', nt >= comp.max_teachers);
    root.querySelectorAll('#students [data-del]').forEach(b => { b.style.visibility = ns > comp.min_members ? 'visible' : 'hidden'; });
    root.querySelectorAll('#teachers [data-del]').forEach(b => { b.style.visibility = nt > 1 ? 'visible' : 'hidden'; });
  };
  root.querySelector('#addStudent').onclick = () => {
    root.querySelector('#students').insertAdjacentHTML('beforeend', personRow('student', 0, {}, comp)); renumber();
  };
  root.querySelector('#addTeacher').onclick = () => {
    root.querySelector('#teachers').insertAdjacentHTML('beforeend', personRow('teacher', 0, {}, comp)); renumber();
  };
  root.addEventListener('click', e => { if (e.target.matches('[data-del]')) { e.target.closest('.person').remove(); renumber(); } });
  renumber();

  const rows = id => [...root.querySelectorAll(`#${id} .person`)].map(el => {
    const o = {};
    el.querySelectorAll('[name]').forEach(f => { o[f.name] = f.value; });
    return o;
  });
  const val = n => root.querySelector(`[name=${n}]`)?.value || '';
  let dirty = false;
  const changed = () => {
    dirty = true;
    if (!draftKey) return;
    try {
      sessionStorage.setItem(DRAFT + draftKey, JSON.stringify({
        school: val('school'), coord_name: val('coord_name'), coord_phone: val('coord_phone'), students: rows('students'), teachers: rows('teachers'),
      }));
    } catch { /* storage เต็ม/ปิดอยู่ */ }
  };
  root.addEventListener('input', changed);
  root.addEventListener('change', changed);
  root.addEventListener('click', e => { if (e.target.matches('[data-del], #addStudent, #addTeacher')) changed(); });
  root.querySelector('#draftClear')?.addEventListener('click', () => {
    clearDraft(draftKey);
    dirty = false;
    root.querySelectorAll('input, select').forEach(f => { f.value = ''; });
    root.querySelector('#draftMsg').remove();
  });
  // ฟอร์มที่ไม่มีร่าง (แก้ไขทีมเดิม): เตือนก่อนปิด/รีเฟรชหน้า
  const guard = e => {
    if (!root.isConnected) { removeEventListener('beforeunload', guard); return; }
    if (dirty && !draftKey) e.preventDefault();
  };
  addEventListener('beforeunload', guard);

  return () => {
    const people = id => [...root.querySelectorAll(`#${id} .person`)].map(el => {
      const o = {};
      el.querySelectorAll('[name]').forEach(f => { o[f.name] = f.value.trim(); });
      return o;
    }).filter(p => p.first_name || p.last_name);
    // ตรวจเบื้องต้นฝั่งเบราว์เซอร์ (ฝั่งเซิร์ฟเวอร์ตรวจซ้ำทั้งหมด)
    const students = people('students');
    const teachers = people('teachers');
    const errs = [];
    if (showSchool && !root.querySelector('[name=school]').value.trim()) errs.push('กรุณาระบุโรงเรียน');
    students.forEach((p, i) => {
      if (!p.prefix || !p.first_name || !p.last_name || !p.grade) errs.push(`กรอกข้อมูลนักเรียนคนที่ ${i + 1} ให้ครบ (คำนำหน้า ชื่อ นามสกุล ชั้น)`);
    });
    teachers.forEach((p, i) => { if (!p.prefix || !p.first_name || !p.last_name) errs.push(`กรอกข้อมูลครูคนที่ ${i + 1} ให้ครบ`); });
    if (students.length < comp.min_members) errs.push(`ต้องมีนักเรียนอย่างน้อย ${comp.min_members} คน`);
    if (!teachers.length) errs.push('ต้องมีครูผู้ฝึกสอนอย่างน้อย 1 คน');
    return {
      errors: errs,
      data: {
        school: showSchool ? root.querySelector('[name=school]').value.trim() : undefined,
        coord_name: root.querySelector('[name=coord_name]').value.trim(),
        coord_phone: root.querySelector('[name=coord_phone]').value.trim(),
        students, teachers,
      },
    };
  };
}

function showErr(box, msg) {
  box.innerHTML = msg ? `<div class="form-msg err">${Array.isArray(msg) ? msg.map(esc).join('<br>') : esc(msg)}</div>` : '';
  if (msg) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export async function pageRegister(app, compId) {
  const d = await getPublic();
  const st = regState(d.event);
  if (st.key !== 'open') {
    app.innerHTML = `<section class="wrap section center"><div class="card lux" style="max-width:600px;margin:auto" data-reveal>
      <h2>${st.key === 'before' ? 'ยังไม่เปิดรับสมัคร' : 'ปิดรับสมัครแล้ว'}</h2>
      <p class="muted">ช่วงรับสมัคร ${esc(thDate(d.event.reg_open))} – ${esc(thDate(d.event.reg_close))}</p>
      <a class="btn ghost" href="#/competitions">ดูรายการแข่งขัน</a></div></section>`;
    return;
  }
  const comp = d.competitions.find(c => c.id === compId);
  if (!comp) {
    app.innerHTML = `<section class="wrap section">
      <div class="steps"><span class="on">1 เลือกรายการ</span><span>2 กรอกข้อมูล</span><span>3 รับรหัสทีม</span></div>
      <h2>เลือกรายการที่ต้องการสมัคร</h2>
      <p class="muted">สมัครได้ถึง ${esc(thDate(d.event.reg_close, { dateStyle: 'long', timeStyle: 'short' }))} น. · สมัครหลายรายการ ให้สมัครทีละรายการ</p>
      <div class="grid c3">${d.competitions.map(c => {
        const full = c.stats.remaining === 0;
        return `<a class="card comp-card" style="text-decoration:none;color:inherit;${full ? 'opacity:.5;pointer-events:none' : ''}" href="#/register/${esc(c.id)}" data-reveal>
          <div class="meta"><span class="chip gold">${esc(c.department)}</span>${full ? '<span class="chip bad">เต็มแล้ว</span>' : ''}</div>
          <h3>${esc(c.name)}</h3>
          <div class="meta">${c.levels.map(l => `<span class="chip">${esc(l)}</span>`).join('')}<span class="chip">${esc(c.type)}${c.max_members > 1 ? ' ' + (c.min_members === c.max_members ? c.max_members : c.min_members + '–' + c.max_members) + ' คน' : ''}</span></div>
        </a>`;
      }).join('')}</div></section>`;
    return;
  }

  app.innerHTML = `<section class="wrap section" style="max-width:920px">
    <div class="steps"><span>1 เลือกรายการ</span><span class="on">2 กรอกข้อมูล</span><span>3 รับรหัสทีม</span></div>
    <a href="#/register" class="small">← เปลี่ยนรายการ</a>
    <div class="card lux" style="margin-top:12px" data-reveal>
      <div class="eyebrow">สมัครแข่งขัน</div>
      <h2 style="color:var(--gold-l)">${esc(comp.name)}</h2>
      <p class="small muted">${esc(comp.levels.join(', '))} · ${esc(comp.type)} · ${comp.quota_per_school ? `โรงเรียนละไม่เกิน ${comp.quota_per_school} ${comp.max_members > 1 ? 'ทีม' : 'คน'}` : 'ไม่จำกัดจำนวนต่อโรงเรียน'} · <a href="#/comp/${esc(comp.id)}" target="_blank">อ่านกติกา</a></p>
      <form id="regForm" novalidate>
        <div class="hp" aria-hidden="true"><label>เว็บไซต์<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div id="tf"></div>
        <div class="checks" style="margin-top:16px"><label><input type="checkbox" id="agree"> ข้าพเจ้ายืนยันว่าข้อมูลถูกต้อง และยินยอมให้โรงเรียนใช้ข้อมูลนี้เพื่อการจัดการแข่งขันและออกเกียรติบัตร</label></div>
        <div id="msg"></div>
        <button class="btn block" style="margin-top:12px" id="submit">ยืนยันการสมัคร</button>
      </form>
    </div></section>`;

  const read = teamForm(app.querySelector('#tf'), comp, {}, d.schools, { draftKey: 'reg_' + comp.id });
  const form = app.querySelector('#regForm');
  const msg = app.querySelector('#msg');
  form.onsubmit = async e => {
    e.preventDefault();
    const { errors, data } = read();
    if (!app.querySelector('#agree').checked) errors.push('กรุณาติ๊กยืนยันความถูกต้องของข้อมูล');
    if (errors.length) return showErr(msg, errors);
    showErr(msg, '');
    const btn = app.querySelector('#submit');
    busy(btn, true, 'กำลังส่งข้อมูล…');
    try {
      const r = await api('register', { ...data, comp_id: comp.id, website: form.website.value });
      invalidatePublic();
      clearDraft('reg_' + comp.id);
      // เปลี่ยนหน้าไประหว่างส่ง: ต้องแสดงรหัสให้เห็น เพราะรหัสแก้ไขแสดงครั้งเดียว
      showSuccess(app.isConnected ? app : modal('สมัครเรียบร้อยแล้ว', '').querySelector('.dlg-body'), r);
    } catch (err) {
      showErr(msg, err.message);
    } finally { busy(btn, false); }
  };
}

function showSuccess(app, r) {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  app.innerHTML = `<section class="wrap section" style="max-width:720px">
    <div class="steps"><span>1 เลือกรายการ</span><span>2 กรอกข้อมูล</span><span class="on">3 รับรหัสทีม</span></div>
    <div class="card lux center" data-reveal>
      <div style="font-size:3rem">🌿</div>
      <h2>สมัครเรียบร้อยแล้ว</h2>
      <p>${esc(r.comp_name)}<br><span class="muted">โรงเรียน${esc(r.school)}${r.team_no > 1 ? ` · ทีมที่ ${r.team_no}` : ''}</span></p>
      <div class="grid c2" style="margin:20px 0">
        <div class="ticket"><div class="small muted">รหัสทีม</div><div class="code">${esc(r.team_id)}</div></div>
        <div class="ticket"><div class="small muted">รหัสแก้ไข</div><div class="code">${esc(r.edit_code)}</div></div>
      </div>
      <div class="form-msg ok small" style="text-align:left">⚠️ <b>กรุณาบันทึกภาพหน้าจอนี้ไว้</b> ใช้รหัสทั้งสองเพื่อตรวจสอบ แก้ไข หรือยกเลิกการสมัครได้จนถึงวันปิดรับสมัคร ระบบจะไม่แสดงรหัสแก้ไขอีก</div>
      <div class="btn-row" style="justify-content:center;margin-top:16px">
        <button class="btn subtle" id="copy">คัดลอกรหัส</button>
        <a class="btn ghost" href="#/register">สมัครรายการอื่น</a>
        <a class="btn" href="#/dashboard">ดูยอดสมัคร</a>
      </div>
    </div></section>`;
  app.querySelector('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(`รหัสทีม ${r.team_id} รหัสแก้ไข ${r.edit_code}`); toast('คัดลอกแล้ว'); }
    catch { toast('คัดลอกไม่ได้ กรุณาจดรหัสไว้', 'err'); }
  };
}

export async function pageManage(app) {
  app.innerHTML = `<section class="wrap section" style="max-width:560px">
    <div class="card lux" data-reveal>
      <div class="eyebrow">My Registration</div>
      <h2>ตรวจสอบ / แก้ไขการสมัคร</h2>
      <form id="lk" novalidate>
        <div class="field"><label for="tid">รหัสทีม</label><input id="tid" placeholder="เช่น JF0001" autocapitalize="characters" /></div>
        <div class="field"><label for="ecode">รหัสแก้ไข</label><input id="ecode" placeholder="6 ตัวอักษร" autocapitalize="characters" /></div>
        <div id="msg"></div>
        <button class="btn block" id="go">ตรวจสอบ</button>
      </form>
      <p class="small muted" style="margin-top:12px">ลืมรหัส? ติดต่อครูผู้รับผิดชอบรายการ</p>
    </div></section>`;
  app.querySelector('#lk').onsubmit = async e => {
    e.preventDefault();
    const cred = { team_id: app.querySelector('#tid').value.trim().toUpperCase(), edit_code: app.querySelector('#ecode').value.trim().toUpperCase() };
    const btn = app.querySelector('#go');
    busy(btn, true, 'กำลังค้นหา…');
    try {
      const [t, d] = await Promise.all([api('getMyTeam', cred), getPublic()]);
      renderMyTeam(app, t, d, cred);
    } catch (err) { showErr(app.querySelector('#msg'), err.message); }
    finally { busy(btn, false); }
  };
}

function renderMyTeam(app, t, d, cred) {
  const comp = d.competitions.find(c => c.id === t.comp_id);
  const cancelled = t.status === 'cancelled';
  app.innerHTML = `<section class="wrap section" style="max-width:920px">
    <div class="card lux" data-reveal>
      <div class="eyebrow">ทีม ${esc(t.id)}</div>
      <h2 style="color:var(--gold-l)">${esc(t.comp_name)}</h2>
      <p>โรงเรียน${esc(t.school)}${t.team_no > 1 ? ` · ทีมที่ ${t.team_no}` : ''}
        ${cancelled ? '<span class="chip bad">ยกเลิกแล้ว</span>' : '<span class="chip ok">สมัครแล้ว</span>'}</p>
      <p class="small muted">สมัครเมื่อ ${esc(thDate(t.created_at, { dateStyle: 'medium', timeStyle: 'short' }))} น.${t.updated_at !== t.created_at ? ` · แก้ไขล่าสุด ${esc(thDate(t.updated_at, { dateStyle: 'medium', timeStyle: 'short' }))} น.` : ''}</p>
      ${t.editable && comp ? `<form id="ed" novalidate><div id="tf"></div><div id="msg"></div>
        <div class="btn-row" style="margin-top:14px;justify-content:space-between">
          <button type="button" class="btn danger" id="cancel">ยกเลิกการสมัคร</button>
          <button class="btn" id="save">บันทึกการแก้ไข</button></div></form>`
        : `<h3 class="gold">นักเรียน</h3><ol>${t.students.map(p => `<li>${esc(fullName(p))} (${esc(p.grade)})</li>`).join('')}</ol>
           <h3 class="gold">ครูผู้ฝึกสอน</h3><ol>${t.teachers.map(p => `<li>${esc(fullName(p))}</li>`).join('')}</ol>
           <p class="small muted">${cancelled ? '' : 'หมดช่วงแก้ไขข้อมูลแล้ว หากต้องการแก้ไขกรุณาติดต่อครูผู้รับผิดชอบ'}</p>`}
    </div></section>`;
  if (!(t.editable && comp)) return;
  const read = teamForm(app.querySelector('#tf'), comp, t, d.schools, { showSchool: false });
  const msg = app.querySelector('#msg');
  app.querySelector('#ed').onsubmit = async e => {
    e.preventDefault();
    const { errors, data } = read();
    if (errors.length) return showErr(msg, errors);
    const btn = app.querySelector('#save');
    busy(btn, true);
    try {
      const nt = await api('updateMyTeam', { ...cred, ...data });
      invalidatePublic();
      toast('บันทึกการแก้ไขแล้ว');
      renderMyTeam(app, nt, d, cred);
    } catch (err) { showErr(msg, err.message); }
    finally { busy(btn, false); }
  };
  app.querySelector('#cancel').onclick = async () => {
    if (!await confirmBox('ยกเลิกการสมัคร', `ยืนยันยกเลิกทีม ${t.id} (${t.comp_name})? หากต้องการสมัครใหม่ต้องกรอกข้อมูลใหม่ทั้งหมด`, 'ยกเลิกการสมัคร', true)) return;
    try {
      await api('cancelMyTeam', cred);
      invalidatePublic();
      toast('ยกเลิกการสมัครแล้ว');
      renderMyTeam(app, await api('getMyTeam', cred), d, cred);
    } catch (err) { toast(err.message, 'err'); }
  };
}

