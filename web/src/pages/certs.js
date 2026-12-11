import { api, getPublic } from '../api.js';
import { esc, busy, modal, toast } from '../util.js';
import { CERT_TYPE_LABEL, certName, certLines, renderCert, downloadCertsPdf, safeName, thaiFormalDate } from '../cert.js';

const typeChip = t => `<span class="chip ${t === 'winner' ? 'gold' : t === 'coach' ? 'ok' : ''}">${esc(CERT_TYPE_LABEL[t] || t)}</span>`;

/** ดูตัวอย่างเกียรติบัตรในหน้าต่าง */
export async function previewCert(c, ev) {
  const d = modal('เกียรติบัตร · ' + certName(c), '<div class="cert-preview"><div class="loader">กำลังวาด…</div></div>', { wide: true });
  try {
    const cv = await renderCert(c, ev, 0.5);
    cv.className = 'cert-canvas';
    const box = d.querySelector('.cert-preview');
    box.innerHTML = '';
    box.append(cv);
    const b = document.createElement('div');
    b.className = 'btn-row';
    b.style.cssText = 'justify-content:flex-end;margin-top:12px';
    b.innerHTML = '<button class="btn">⬇ ดาวน์โหลด PDF</button>';
    box.append(b);
    b.querySelector('button').onclick = e => downloadCertsPdf([c], ev, `เกียรติบัตร_${safeName(certName(c))}.pdf`, e.currentTarget);
  } catch (err) { console.error(err); toast('วาดเกียรติบัตรไม่สำเร็จ', 'err'); }
}

/** จำว่ารายการนี้ส่งออกฉบับดิจิทัลแล้ว (ต้องมีก่อนจึงออกฉบับเซ็นสดได้) */
const digitalKey = id => 'jf_cert_digital_' + id;

/** ตารางรายการเกียรติบัตร + ปุ่มดู/ดาวน์โหลด
 *  opts.printSign = { compId } → (แอดมิน) ปุ่มส่งออกฉบับไม่มีลายเซ็นสำหรับพิมพ์ให้ ผอ. เซ็นสด */
export function certTable(host, certs, ev, zipName, opts = {}) {
  const ps = opts.printSign;
  const numbered = certs.length && certs.every(c => c.no && c.code);
  host.innerHTML = certs.length ? `<div class="toolbar" style="justify-content:space-between">
      <span class="small muted">ทั้งหมด ${certs.length} ใบ · ผู้ได้รับรางวัล ${certs.filter(c => c.type === 'winner').length} · เข้าร่วม ${certs.filter(c => c.type === 'participant').length} · ครู ${certs.filter(c => c.type === 'coach').length}</span>
      <div class="btn-row"><button class="btn sm" data-all>⬇ ดาวน์โหลดทั้งหมด (PDF รวม)</button>${ps ? '<button class="btn ghost sm" data-sign>🖊 ฉบับพิมพ์ให้ ผอ. เซ็นสด</button>' : ''}</div></div>
    ${ps ? '<p class="small muted" data-sign-hint style="margin:0 0 10px"></p>' : ''}
    <div class="table-wrap"><table><thead><tr><th>เลขที่</th><th>ชื่อ</th><th>ประเภท</th><th>รายการ / รางวัล</th><th></th></tr></thead><tbody>
    ${certs.map((c, i) => `<tr><td class="small">${esc(c.no)}</td><td><b>${esc(certName(c))}</b><div class="small muted">${esc(c.school)}</div></td>
      <td>${typeChip(c.type)}</td><td>${esc(c.comp)}<div class="small ${c.award ? 'gold' : 'muted'}">${esc(c.award || 'เข้าร่วมการแข่งขัน')}</div></td>
      <td><div class="btn-row" style="flex-wrap:nowrap"><button class="btn subtle sm" data-v="${i}">ดู</button><button class="btn ghost sm" data-d="${i}">PDF</button></div></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted center">ยังไม่มีเกียรติบัตร (ออกให้เมื่อประกาศผลรายการแล้ว)</p>';
  host.querySelector('[data-all]')?.addEventListener('click', async e => {
    await downloadCertsPdf(certs, ev, zipName, e.currentTarget);
    if (ps) { localStorage.setItem(digitalKey(ps.compId), '1'); syncSign(); }
  });
  const signBtn = host.querySelector('[data-sign]'), hint = host.querySelector('[data-sign-hint]');
  function syncSign() {
    if (!signBtn) return;
    const done = numbered && localStorage.getItem(digitalKey(ps.compId));
    signBtn.disabled = !done;
    hint.textContent = !numbered ? 'ยังออกเลขที่เกียรติบัตรไม่ครบ — กด "ออกเลขที่ที่ค้าง" ก่อน'
      : done ? 'ฉบับเซ็นสดใช้เลขที่และ QR เดียวกับฉบับดิจิทัล ไม่มีภาพลายเซ็น (มีเส้นให้เซ็น)'
      : 'ต้องดาวน์โหลดฉบับดิจิทัล (PDF รวม) ก่อน จึงจะส่งออกฉบับเซ็นสดได้ — เพื่อให้ QR ตรงกันทั้งสองฉบับ';
  }
  syncSign();
  signBtn?.addEventListener('click', e => downloadCertsPdf(certs, { ...ev, signature: '' }, zipName.replace(/\.pdf$/i, '') + '_ฉบับเซ็นสด.pdf', e.currentTarget));
  host.querySelectorAll('[data-v]').forEach(b => b.onclick = () => previewCert(certs[b.dataset.v], ev));
  host.querySelectorAll('[data-d]').forEach(b => b.onclick = e => {
    const c = certs[b.dataset.d];
    downloadCertsPdf([c], ev, `เกียรติบัตร_${safeName(certName(c))}.pdf`, e.currentTarget);
  });
}

export async function pageCerts(app) {
  const pub = await getPublic();
  if (!pub.event.cert_public) {
    app.innerHTML = `<section class="wrap section" style="max-width:620px"><div class="card lux center" data-reveal>
      <div class="eyebrow">Certificates</div><h2>ดาวน์โหลดเกียรติบัตร</h2>
      <p class="muted">ยังไม่เปิดให้ดาวน์โหลด จะเปิดหลังประกาศผลการแข่งขัน</p>
      <a class="btn ghost" href="#/verify">ตรวจสอบเกียรติบัตร</a></div></section>`;
    return;
  }
  let mode = 'school';
  const draw = () => {
    app.innerHTML = `<section class="wrap section">
      <div class="card lux" data-reveal style="max-width:620px;margin:0 auto">
        <div class="eyebrow">Certificates</div><h2>ดาวน์โหลดเกียรติบัตร</h2>
        <div class="seg" role="tablist" style="margin-bottom:14px"><button data-m="school" class="${mode === 'school' ? 'on' : ''}">โรงเรียน + เบอร์โทร</button><button data-m="team" class="${mode === 'team' ? 'on' : ''}">รหัสทีม + รหัสแก้ไข</button></div>
        <form id="f" novalidate>${mode === 'school'
    ? `<div class="field"><label for="a">ชื่อโรงเรียน</label><input id="a" list="schools" placeholder="เช่น บ้านหนองกระดี่" autocomplete="off"><datalist id="schools">${pub.schools.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
           <div class="field"><label for="b">เบอร์โทรผู้ประสานงาน (ที่ใช้ตอนสมัคร)</label><input id="b" inputmode="tel" placeholder="08xxxxxxxx"></div>`
    : `<div class="field"><label for="a">รหัสทีม</label><input id="a" placeholder="เช่น JF0001" autocapitalize="characters"></div>
           <div class="field"><label for="b">รหัสแก้ไข</label><input id="b" placeholder="6 ตัวอักษร" autocapitalize="characters"></div>`}
          <div id="msg"></div><button class="btn block" id="go">ค้นหาเกียรติบัตร</button></form>
        <p class="small muted" style="margin-top:10px">เกียรติบัตรทุกใบมี QR Code สำหรับตรวจสอบความถูกต้อง</p>
      </div>
      <div class="card" id="res" style="margin-top:20px;display:none"></div></section>`;
    app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
    app.querySelector('#f').onsubmit = async e => {
      e.preventDefault();
      const a = app.querySelector('#a').value.trim(), b = app.querySelector('#b').value.trim();
      const btn = app.querySelector('#go');
      busy(btn, true, 'กำลังค้นหา…');
      try {
        const r = await api('myCerts', mode === 'school' ? { school: a, phone: b } : { team_id: a.toUpperCase(), edit_code: b.toUpperCase() });
        app.querySelector('#msg').innerHTML = '';
        const res = app.querySelector('#res');
        res.style.display = '';
        res.innerHTML = '<h3 class="gold" style="margin-top:0">เกียรติบัตรของคุณ</h3><div id="tbl"></div>';
        certTable(res.querySelector('#tbl'), r.certs, r.event, `เกียรติบัตร_${safeName(r.certs[0]?.school || a)}.pdf`);
        res.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        app.querySelector('#msg').innerHTML = `<div class="form-msg err">${esc(err.message)}</div>`;
      } finally { busy(btn, false); }
    };
  };
  draw();
}

export async function pageVerify(app, token) {
  const [no, code] = decodeURIComponent(token || '').split('.');
  const form = (msg = '') => `<section class="wrap section" style="max-width:560px"><div class="card lux" data-reveal>
    <div class="eyebrow">Verify</div><h2>ตรวจสอบเกียรติบัตร</h2>
    <p class="small muted">สแกน QR Code บนเกียรติบัตร หรือกรอกเลขที่และรหัสตรวจสอบ</p>
    <form id="f" novalidate><div class="field"><label for="no">เลขที่เกียรติบัตร</label><input id="no" placeholder="เช่น JF70-0001" value="${esc(no || '')}" autocapitalize="characters"></div>
    <div class="field"><label for="code">รหัสตรวจสอบ</label><input id="code" placeholder="6 ตัวอักษร" autocapitalize="characters"></div>
    <div id="msg">${msg}</div><button class="btn block" id="go">ตรวจสอบ</button></form></div></section>`;
  const bindForm = () => {
    app.querySelector('#f').onsubmit = e => {
      e.preventDefault();
      const n = app.querySelector('#no').value.trim().toUpperCase(), c = app.querySelector('#code').value.trim().toUpperCase();
      if (!n || !c) { app.querySelector('#msg').innerHTML = '<div class="form-msg err">กรุณากรอกให้ครบ</div>'; return; }
      location.hash = '#/verify/' + encodeURIComponent(n + '.' + c);
    };
  };
  if (!no || !code) { app.innerHTML = form(); bindForm(); return; }

  const r = await api('verifyCert', { no, code });
  if (!r.valid) {
    app.innerHTML = form(`<div class="form-msg err">✗ ${esc(r.reason)}</div>`);
    bindForm();
    return;
  }
  const c = r.cert, L = certLines(c);
  app.innerHTML = `<section class="wrap section" style="max-width:640px"><div class="card lux center" data-reveal>
    <div class="verify-ok">✓</div>
    <h2 style="margin:6px 0 2px">เกียรติบัตรถูกต้อง</h2>
    <p class="small muted">ออกโดย ${esc(r.event.host)} · ${esc(r.event.name)}</p>
    <div class="divider">✦</div>
    <table class="verify-tbl"><tbody>
      <tr><th>เลขที่</th><td>${esc(c.no)}</td></tr>
      <tr><th>ชื่อ</th><td><b>${esc(certName(c))}</b></td></tr>
      <tr><th>โรงเรียน</th><td>${esc(L.school)}</td></tr>
      <tr><th>ประเภท</th><td>${typeChip(c.type)}</td></tr>
      <tr><th>รายการ</th><td>${esc(L.comp)}</td></tr>
      <tr><th>ผล</th><td class="${c.award ? 'gold' : ''}">${esc(L.main)}</td></tr>
      <tr><th>วันที่</th><td>${esc(thaiFormalDate(r.event.date))}</td></tr>
    </tbody></table>
    <a class="btn ghost" href="#/verify" style="margin-top:16px">ตรวจสอบใบอื่น</a></div></section>`;
}
