// ฟอร์มแก้ไขรายการแข่งขัน + ไฟล์แนบ — ใช้ร่วมกันระหว่าง admin และครูประจำรายการ
import { api, invalidatePublic } from '../api.js';
import { esc, toast, busy, modal, confirmBox, thDate } from '../util.js';
import { GRADES } from '../config.js';

const KINDS = {
  pdf: { accept: 'application/pdf,.pdf', mimes: ['application/pdf'], max: 15, label: 'ไฟล์ PDF รายละเอียด', icon: '📄' },
  image: { accept: 'image/jpeg,image/png,image/webp', mimes: ['image/jpeg', 'image/png', 'image/webp'], max: 8, label: 'ภาพอินโฟกราฟิก', icon: '🖼️' },
};

const fileSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

function readBase64(file) {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => fail(new Error('อ่านไฟล์ไม่ได้'));
    r.readAsDataURL(file);
  });
}

/**
 * แผงไฟล์แนบของรายการ: แสดง/อัปโหลด/ลบ
 * onChange(files) ถูกเรียกหลังไฟล์เปลี่ยน
 */
export function filesPanel(el, comp, onChange) {
  const draw = () => {
    const files = comp.files || [];
    el.innerHTML = Object.entries(KINDS).map(([kind, k]) => {
      const list = files.filter(f => f.kind === kind);
      return `<div class="files-kind">
        <div class="toolbar" style="justify-content:space-between;margin-bottom:8px"><b>${k.icon} ${k.label}</b>
          <label class="btn subtle sm upl">+ อัปโหลด<input type="file" accept="${k.accept}" data-kind="${kind}" ${kind === 'image' ? 'multiple' : ''} hidden></label></div>
        ${list.length ? `<div class="${kind === 'image' ? 'thumb-grid' : 'file-list'}">${list.map(f => kind === 'image'
          ? `<figure class="thumb"><a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.thumb)}" alt="${esc(f.name)}" loading="lazy"></a>
              <figcaption><span class="small">${esc(f.name)}</span><button type="button" class="icon-btn" data-del="${esc(f.id)}" title="ลบ" aria-label="ลบ ${esc(f.name)}">×</button></figcaption></figure>`
          : `<div class="file-row"><a href="${esc(f.url)}" target="_blank" rel="noopener">📄 ${esc(f.name)}</a>
              <span class="small muted">${fileSize(f.size || 0)} · ${esc(thDate(f.uploaded_at, { dateStyle: 'medium' }))}</span>
              <button type="button" class="icon-btn" data-del="${esc(f.id)}" title="ลบ" aria-label="ลบ ${esc(f.name)}">×</button></div>`).join('')}</div>`
          : `<p class="small muted" style="margin:0">ยังไม่มี${k.label} (${kind === 'pdf' ? 'PDF' : 'JPG / PNG / WebP'} ไม่เกิน ${k.max} MB)</p>`}
      </div>`;
    }).join('') + '<p class="small muted" style="margin:10px 0 0">ไฟล์จะแสดงในหน้ารายละเอียดรายการบนเว็บ ทุกคนเปิดดูและดาวน์โหลดได้ — ห้ามใส่ข้อมูลส่วนตัวของนักเรียน</p>';

    el.querySelectorAll('input[type=file]').forEach(inp => inp.onchange = async () => {
      const kind = inp.dataset.kind, k = KINDS[kind];
      const picked = [...inp.files];
      inp.value = '';
      const label = inp.closest('label');
      for (const file of picked) {
        if (!k.mimes.includes(file.type)) { toast(`"${file.name}" ไม่ใช่${kind === 'pdf' ? 'ไฟล์ PDF' : 'ภาพ JPG/PNG/WebP'}`, 'err'); continue; }
        if (file.size > k.max * 1048576) { toast(`"${file.name}" ใหญ่เกิน ${k.max} MB`, 'err'); continue; }
        busy(label, true, `กำลังอัปโหลด ${file.name}…`);
        try {
          comp.files = await api('uploadCompFile', { comp_id: comp.id, kind, name: file.name, mime: file.type, data: await readBase64(file) });
          invalidatePublic();
          toast('อัปโหลดแล้ว: ' + file.name);
        } catch (err) { toast(err.message, 'err'); }
        finally { busy(label, false); }
      }
      draw(); onChange?.(comp.files);
    });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const f = (comp.files || []).find(x => x.id === b.dataset.del);
      if (!f || !await confirmBox('ลบไฟล์', `ลบ "${f.name}" ออกจากรายการ? (ไฟล์จะย้ายไปถังขยะใน Google Drive)`, 'ลบ', true)) return;
      busy(b, true, '…');
      try { comp.files = await api('deleteCompFile', { comp_id: comp.id, file_id: f.id }); invalidatePublic(); toast('ลบแล้ว'); draw(); onChange?.(comp.files); }
      catch (err) { toast(err.message, 'err'); busy(b, false); }
    });
  };
  draw();
}

/**
 * เปิดหน้าต่างแก้ไขรายการ
 * opts: { admin: bool, nextSort, users: [display_name], onSaved(comp) }
 * ครูประจำรายการ: ไม่เห็นช่องลำดับ/กลุ่มสาระ/เปิดใช้งาน (เซิร์ฟเวอร์ล็อกค่าเหล่านี้ไว้ด้วย)
 */
export function openCompEditor(c, { admin = false, nextSort = 1, users = '', onSaved } = {}) {
  const v = k => esc(c[k] ?? '');
  const crit = c.criteria?.length ? c.criteria : [{ name: '', max: '' }];
  const dl = modal(c.id ? 'แก้ไขรายละเอียดรายการ' : 'เพิ่มรายการแข่งขัน', `<form novalidate>
    <div class="row">${admin
      ? `<div class="field" style="grid-column:span 2"><label class="req">ชื่อรายการ</label><input name="name" value="${v('name')}"></div>
        <div class="field"><label>กลุ่มสาระ/งาน</label><input name="department" value="${v('department')}"></div>
        <div class="field"><label>ลำดับการแสดง</label><input name="sort" type="number" value="${v('sort') || nextSort}"></div>`
      : `<div class="field" style="grid-column:span 3"><label class="req">ชื่อรายการ</label><input name="name" value="${v('name')}"></div>
        <div class="field"><label>กลุ่มสาระ/งาน</label><input value="${v('department')}" disabled></div>`}</div>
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
    ${admin ? `<div class="checks"><label><input type="checkbox" name="active" ${c.active === false ? '' : 'checked'}> เปิดใช้งาน (แสดงบนเว็บและรับสมัคร)</label></div>` : ''}
    ${users ? `<p class="small muted">ครูที่ดูแล: ${esc(users)}</p>` : ''}
    ${c.id ? '<div class="field"><span class="label">ไฟล์แนบ (บันทึกทันทีเมื่ออัปโหลด)</span><div class="card files-box" id="files"></div></div>'
      : '<p class="small muted">แนบไฟล์ PDF / อินโฟกราฟิกได้หลังบันทึกรายการแล้ว</p>'}
    <button class="btn block" style="margin-top:16px">บันทึกรายละเอียด</button></form>`, { wide: true });
  const f = dl.querySelector('form');
  const critBox = dl.querySelector('#crit');
  const critRow = x => `<div class="row crit" style="grid-template-columns:1fr 110px 40px;margin-bottom:6px"><input placeholder="รายการประเมิน" value="${esc(x.name)}" data-k="name" aria-label="รายการประเมิน"><input type="number" placeholder="คะแนน" value="${esc(x.max)}" data-k="max" aria-label="คะแนนเต็ม"><button type="button" class="icon-btn" data-delc aria-label="ลบเกณฑ์">×</button></div>`;
  const sum = () => { dl.querySelector('#sum').textContent = 'รวม ' + [...critBox.querySelectorAll('[data-k=max]')].reduce((s, i) => s + (Number(i.value) || 0), 0) + ' คะแนน'; };
  critBox.innerHTML = crit.map(critRow).join('');
  critBox.oninput = sum;
  critBox.onclick = e => { if (e.target.matches('[data-delc]')) { e.target.closest('.crit').remove(); sum(); } };
  dl.querySelector('#addc').onclick = () => { critBox.insertAdjacentHTML('beforeend', critRow({ name: '', max: '' })); };
  sum();
  if (c.id) filesPanel(dl.querySelector('#files'), c, () => onSaved?.(c, { filesOnly: true }));

  f.onsubmit = async e => {
    e.preventDefault();
    const data = { id: c.id };
    ['name', 'min_members', 'max_members', 'max_teachers', 'quota_per_school', 'max_teams_total', 'time_start', 'time_end', 'report_time', 'venue', 'description', 'rules', 'equipment_self', 'equipment_provided', 'prizes', 'contact_name', 'contact_phone']
      .forEach(k => { data[k] = f[k].value; });
    if (admin) { data.department = f.department.value; data.sort = f.sort.value; data.active = f.active.checked; }
    data.levels = [...f.querySelectorAll('[name=lv]:checked')].map(i => i.value);
    data.medal_by = f.medal_by.value;
    data.criteria = [...critBox.querySelectorAll('.crit')].map(r => ({ name: r.querySelector('[data-k=name]').value, max: r.querySelector('[data-k=max]').value }));
    if (!data.name.trim()) return toast('กรุณาระบุชื่อรายการ', 'err');
    if (!data.levels.length) return toast('กรุณาเลือกระดับชั้นอย่างน้อย 1 ชั้น', 'err');
    const btn = e.submitter;
    busy(btn, true);
    try {
      const saved = await api(admin ? 'saveCompetition' : 'saveMyCompetition', data);
      invalidatePublic();
      toast('บันทึกรายละเอียดแล้ว');
      dl.close();
      onSaved?.(saved, {});
    } catch (err) { toast(err.message, 'err'); } finally { busy(btn, false); }
  };
  return dl;
}
