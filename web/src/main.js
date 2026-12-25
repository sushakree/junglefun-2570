import './style.css';
import { $, $$, esc } from './util.js';
import { getPublic } from './api.js';
import { startFireflies, startParallax, revealPage } from './fx.js';
import { mountJungle } from './scene.js';
import { pageHome, pageCompetitions, pageComp, pageDashboard, pageResults } from './pages/public.js';
import { pageRegister, pageManage } from './pages/register.js';
import { pageLogin, pageStaff } from './pages/staff.js';
import { pageAdmin } from './pages/admin.js';
import { pageCerts, pageVerify } from './pages/certs.js';

const routes = [
  [/^$/, pageHome, 'home'],
  [/^competitions$/, pageCompetitions, 'competitions'],
  [/^comp\/([\w-]+)$/, pageComp, 'competitions'],
  [/^register(?:\/([\w-]+))?$/, pageRegister, 'register'],
  [/^manage$/, pageManage, 'manage'],
  [/^dashboard$/, pageDashboard, 'dashboard'],
  [/^results$/, pageResults, 'results'],
  [/^certs$/, pageCerts, 'certs'],
  [/^verify(?:\/([^/]+))?$/, pageVerify, 'certs'],
  [/^login$/, pageLogin, ''],
  [/^staff$/, pageStaff, ''],
  [/^admin$/, pageAdmin, ''],
];

let cleanup = null;
let navId = 0;

async function router() {
  const path = location.hash.replace(/^#\/?/, '').split('?')[0];
  const id = ++navId;
  // แต่ละหน้าได้กล่องของตัวเอง หน้าเก่าที่ยังโหลด/รีเฟรชค้างอยู่จึงเขียนทับหน้าปัจจุบันไม่ได้
  const app = document.createElement('div');
  $('#app').replaceChildren(app);
  const match = routes.map(([re, fn, nav]) => ({ m: path.match(re), fn, nav })).find(r => r.m);
  if (typeof cleanup === 'function') { cleanup(); cleanup = null; }
  $$('#navLinks a').forEach(a => a.classList.toggle('active', !!match && a.dataset.nav === match.nav));
  $('#navLinks').classList.remove('open');
  $('#menuBtn').setAttribute('aria-expanded', 'false');
  if (!match) { app.innerHTML = `<section class="wrap section center"><h2>ไม่พบหน้านี้</h2><a class="btn" href="#/">กลับหน้าแรก</a></section>`; return; }
  app.innerHTML = '<div class="loader">กำลังโหลด…</div>';
  window.scrollTo({ top: 0 });
  try {
    const done = await match.fn(app, ...match.m.slice(1));
    if (id !== navId) { if (typeof done === 'function') done(); return; } // ผู้ใช้เปลี่ยนหน้าไปแล้ว ปิดตัวจับเวลาทันที
    cleanup = done;
    revealPage(app);
  } catch (e) {
    if (id !== navId) return;
    console.error(e);
    if (e.code === 'AUTH') { location.hash = '#/login'; return; }
    app.innerHTML = `<section class="wrap section center"><div class="card" style="max-width:560px;margin:auto">
      <h3>โหลดข้อมูลไม่สำเร็จ</h3><p class="muted">${esc(e.message)}</p>
      <button class="btn" onclick="location.reload()">ลองใหม่</button></div></section>`;
  }
}

$('#menuBtn').onclick = () => {
  const open = $('#navLinks').classList.toggle('open');
  $('#menuBtn').setAttribute('aria-expanded', String(open));
};

addEventListener('hashchange', router);
mountJungle(document.getElementById('jungleBg'));
startFireflies();
startParallax();
router();
getPublic().then(d => {
  if (d.event.contact) $('#footContact').textContent = 'ติดต่อสอบถาม: ' + d.event.contact;
}).catch(() => {});
