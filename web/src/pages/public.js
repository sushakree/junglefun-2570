import { getPublic } from '../api.js';
import { esc, thDate, num, regState, medalHtml, rankLabel, medalTally } from '../util.js';
import { animateBars } from '../fx.js';

function compCard(c, st) {
  const fill = c.max_teams_total ? `<span class="chip ${c.stats.remaining ? '' : 'bad'}">${c.stats.remaining ? 'เหลือ ' + c.stats.remaining + ' ที่' : 'เต็มแล้ว'}</span>` : '';
  const canReg = st.key === 'open' && (c.stats.remaining === null || c.stats.remaining > 0);
  return `<article class="card lux comp-card" data-reveal>
    <div class="meta"><span class="chip gold">${esc(c.department || 'ทั่วไป')}</span><span class="chip">${esc(c.type)}${c.max_members > 1 ? ` ${c.min_members === c.max_members ? c.max_members : c.min_members + '–' + c.max_members} คน` : ''}</span></div>
    <h3>${esc(c.name)}</h3>
    <div class="meta">${c.levels.map(l => `<span class="chip">${esc(l)}</span>`).join('')}</div>
    <p class="muted small" style="margin:0">${c.time_start ? `🕘 ${esc(c.time_start)}–${esc(c.time_end)} น.` : ''} ${c.venue ? '· 📍 ' + esc(c.venue) : ''}</p>
    <div class="foot">
      <span class="small muted">สมัครแล้ว <b class="gold">${num(c.stats.teams)}</b> ${c.max_members > 1 ? 'ทีม' : 'คน'} ${fill}</span>
      <span class="btn-row">
        <a class="btn ghost sm" href="#/comp/${esc(c.id)}">รายละเอียด</a>
        ${canReg ? `<a class="btn sm" href="#/register/${esc(c.id)}">สมัคร</a>` : ''}
      </span>
    </div>
  </article>`;
}

export async function pageHome(app) {
  const d = await getPublic();
  const ev = d.event;
  const st = regState(ev);
  const target = st.target || (ev.date + 'T08:00:00+07:00');
  const targetLabel = st.key === 'before' ? 'เปิดรับสมัครในอีก' : st.key === 'open' ? 'ปิดรับสมัครในอีก' : 'ถึงวันงานในอีก';

  app.innerHTML = `
  <section class="hero wrap">
    <div class="host-badge" data-hero><img src="./school-logo.webp" alt="" width="44" height="44" /><span>${esc(ev.host)}<small>ขอเชิญร่วมผจญภัยในป่าแห่งการเรียนรู้</small></span></div>
    <img class="logo" src="./logo.svg" alt="ตราสัญลักษณ์ Jungle Fun" />
    <div class="eyebrow" data-hero>${esc(ev.subtitle)} · ${esc(ev.host)}</div>
    <h1 data-hero>${esc(ev.name)}</h1>
    <p class="lead" data-hero>${esc(thDate(ev.date, { weekday: 'long' }))}ที่ ${esc(thDate(ev.date))}</p>
    <div data-hero><span class="reg-status ${st.key === 'open' ? 'open' : ''}"><span class="dot"></span>${esc(st.label)}</span></div>
    <div data-hero>
      <div class="small muted" style="margin-top:22px" id="cdLabel">${targetLabel}</div>
      <div class="countdown" id="cd"></div>
    </div>
    <div class="btn-row" style="justify-content:center" data-hero>
      ${st.key === 'open' ? '<a class="btn" href="#/register">สมัครแข่งขัน</a>' : ''}
      <a class="btn ghost" href="#/competitions">ดูรายการแข่งขัน</a>
    </div>
  </section>

  <section class="wrap">
    <div class="grid c4">
      <div class="card stat" data-reveal><b>${num(d.competitions.length)}</b><span>รายการแข่งขัน</span></div>
      <div class="card stat" data-reveal><b>${num(d.stats.schools)}</b><span>โรงเรียนที่สมัคร</span></div>
      <div class="card stat" data-reveal><b>${num(d.stats.teams)}</b><span>ทีม/คนที่สมัคร</span></div>
      <div class="card stat" data-reveal><b>${num(d.stats.students)}</b><span>นักเรียนผู้เข้าแข่งขัน</span></div>
    </div>
  </section>

  <section class="wrap section">
    <div class="center"><div class="eyebrow">Competitions</div><h2>รายการแข่งขัน</h2><div class="divider">✦</div></div>
    <div class="grid c3">${d.competitions.map(c => compCard(c, st)).join('') || '<p class="muted center">ยังไม่มีรายการ</p>'}</div>
  </section>

  <section class="wrap section">
    <div class="center"><div class="eyebrow">How to join</div><h2>ขั้นตอนการสมัคร</h2><div class="divider">✦</div></div>
    <div class="grid c4">
      ${[
        ['1', 'เลือกรายการ', 'อ่านรายละเอียด กติกา และระดับชั้นที่รับสมัคร'],
        ['2', 'กรอกข้อมูล', 'ระบุโรงเรียน ผู้ประสานงาน นักเรียน และครูผู้ฝึกสอน'],
        ['3', 'เก็บรหัสทีม', 'บันทึกรหัสทีมและรหัสแก้ไขไว้ ใช้แก้ไขข้อมูลได้จนถึงวันปิดรับ'],
        ['4', 'มาแข่งขัน', `รายงานตัวตามเวลาของแต่ละรายการ วันที่ ${thDate(ev.date)}`],
      ].map(([n, t, s]) => `<div class="card" data-reveal><div class="gold" style="font:700 2rem var(--sans)">${n}</div><h3>${t}</h3><p class="muted small" style="margin:0">${esc(s)}</p></div>`).join('')}
    </div>
  </section>

  <section class="wrap section">
    <div class="center"><div class="eyebrow">Benefits</div><h2>สิทธิประโยชน์ผู้เข้าร่วม</h2><div class="divider">✦</div></div>
    <div class="grid c2">
      <div class="card benefit" data-reveal><div class="benefit-ic">🚌</div><div><h3>ค่าพาหนะ <span class="gold">300 บาท</span> / โรงเรียน</h3><p class="muted small" style="margin:0">ทุกโรงเรียนที่พานักเรียนเข้าร่วมกิจกรรมในวันที่ ${thDate(ev.date)} โรงเรียนบ่อสุพรรณวิทยาช่วยค่าพาหนะโรงเรียนละ 300 บาท</p></div></div>
      <div class="card benefit" data-reveal><div class="benefit-ic">🍱</div><div><h3>คูปองอาหาร <span class="gold">20 บาท</span> / คน</h3><p class="muted small" style="margin:0">นักเรียนที่เข้าร่วมกิจกรรมจะได้รับคูปองอาหารมูลค่า 20 บาท</p></div></div>
    </div>
  </section>`;

  const cd = app.querySelector('#cd');
  const tick = () => {
    let s = Math.max(0, Math.floor((new Date(target).getTime() - Date.now()) / 1000));
    const dd = Math.floor(s / 86400); s %= 86400;
    const hh = Math.floor(s / 3600); s %= 3600;
    const mm = Math.floor(s / 60); const ss = s % 60;
    cd.innerHTML = [[dd, 'วัน'], [hh, 'ชั่วโมง'], [mm, 'นาที'], [ss, 'วินาที']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
  };
  tick();
  const t = setInterval(tick, 1000);
  return () => clearInterval(t);
}

export async function pageCompetitions(app) {
  const d = await getPublic();
  const st = regState(d.event);
  const depts = [...new Set(d.competitions.map(c => c.department).filter(Boolean))];
  app.innerHTML = `<section class="wrap section">
    <div class="center"><div class="eyebrow">Competitions</div><h2>รายการแข่งขันทั้งหมด</h2><div class="divider">✦</div></div>
    <div class="toolbar">
      <input id="q" placeholder="ค้นหาชื่อรายการ…" aria-label="ค้นหา" />
      <select id="dep" aria-label="กลุ่มสาระ"><option value="">ทุกกลุ่มสาระ</option>${depts.map(x => `<option>${esc(x)}</option>`).join('')}</select>
      <select id="lv" aria-label="ระดับชั้น"><option value="">ทุกระดับชั้น</option>${['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'].map(x => `<option>${x}</option>`).join('')}</select>
    </div>
    <div class="grid c3" id="list"></div>
  </section>`;
  const draw = () => {
    const q = app.querySelector('#q').value.trim();
    const dep = app.querySelector('#dep').value;
    const lv = app.querySelector('#lv').value;
    const list = d.competitions.filter(c => (!q || c.name.includes(q)) && (!dep || c.department === dep) && (!lv || c.levels.includes(lv)));
    app.querySelector('#list').innerHTML = list.map(c => compCard(c, st)).join('') || '<p class="muted">ไม่พบรายการที่ตรงกับเงื่อนไข</p>';
  };
  app.querySelectorAll('#q,#dep,#lv').forEach(el => el.addEventListener('input', draw));
  draw();
}

export async function pageComp(app, id) {
  const d = await getPublic();
  const c = d.competitions.find(x => x.id === id);
  if (!c) { app.innerHTML = '<section class="wrap section center"><h2>ไม่พบรายการนี้</h2><a class="btn" href="#/competitions">ดูรายการทั้งหมด</a></section>'; return; }
  const st = regState(d.event);
  const total = c.criteria.reduce((s, x) => s + Number(x.max || 0), 0);
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  app.innerHTML = `<section class="wrap section">
    <a href="#/competitions" class="small">← รายการทั้งหมด</a>
    <div class="card lux detail" style="margin-top:14px" data-reveal>
      <div class="meta" style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip gold">${esc(c.department)}</span><span class="chip">${esc(c.type)}</span>${c.levels.map(l => `<span class="chip">${esc(l)}</span>`).join('')}</div>
      <h2 style="margin-top:12px;color:var(--gold-l)">${esc(c.name)}</h2>
      <dl>
        ${row('ระดับชั้น', esc(c.levels.join(', ')))}
        ${row('ประเภท', `${esc(c.type)} ${c.max_members > 1 ? `ทีมละ ${c.min_members === c.max_members ? c.max_members : c.min_members + '–' + c.max_members} คน` : ''}`)}
        ${row('ครูผู้ฝึกสอน', `ไม่เกิน ${c.max_teachers} คน`)}
        ${row('ส่งได้ต่อโรงเรียน', c.quota_per_school ? `ไม่เกิน ${c.quota_per_school} ${c.max_members > 1 ? 'ทีม' : 'คน'}` : 'ไม่จำกัด')}
        ${row('รับสมัครทั้งหมด', c.max_teams_total ? `${num(c.max_teams_total)} ${c.max_members > 1 ? 'ทีม' : 'คน'} <span class="chip ${c.stats.remaining ? '' : 'bad'}" style="margin-left:6px">${c.stats.remaining ? 'เหลือ ' + num(c.stats.remaining) + ' ที่' : 'เต็มแล้ว'}</span>` : 'ไม่จำกัด')}
        ${row('วันที่', esc(thDate(d.event.date)))}
        ${row('เวลา', c.time_start ? `${esc(c.time_start)}–${esc(c.time_end)} น. ${c.report_time ? `(รายงานตัว ${esc(c.report_time)} น.)` : ''}` : '')}
        ${row('สถานที่', esc(c.venue))}
        ${row('สมัครแล้ว', `${num(c.stats.teams)} ${c.max_members > 1 ? 'ทีม' : 'คน'} จาก ${num(c.stats.schools)} โรงเรียน`)}
      </dl>
    </div>
    ${(() => {
      const imgs = (c.files || []).filter(f => f.kind === 'image'), pdfs = (c.files || []).filter(f => f.kind === 'pdf');
      if (!imgs.length && !pdfs.length) return '';
      return `<div class="card" style="margin-top:20px" data-reveal>
        ${pdfs.length ? `<h3 class="gold" style="margin-top:0">เอกสารรายละเอียด</h3><div class="doc-links">${pdfs.map(f => `<a class="btn subtle" href="${esc(f.url)}" target="_blank" rel="noopener">📄 ${esc(f.name.replace(/\.pdf$/i, ''))}</a>`).join('')}</div>` : ''}
        ${imgs.length ? `<h3 class="gold" ${pdfs.length ? '' : 'style="margin-top:0"'}>สื่อประชาสัมพันธ์</h3><div class="promo">${imgs.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.thumb)}" alt="อินโฟกราฟิก ${esc(c.name)}" loading="lazy"></a>`).join('')}</div>` : ''}
      </div>`;
    })()}
    <div class="grid c2" style="margin-top:20px">
      ${c.description ? `<div class="card" data-reveal><h3 class="gold">รูปแบบและวิธีการแข่งขัน</h3><p class="prose">${esc(c.description)}</p></div>` : ''}
      ${c.rules ? `<div class="card" data-reveal><h3 class="gold">กติกาการแข่งขัน</h3><p class="prose">${esc(c.rules)}</p></div>` : ''}
      ${c.equipment_self || c.equipment_provided ? `<div class="card" data-reveal><h3 class="gold">อุปกรณ์</h3>
        ${c.equipment_self ? `<p><b>ผู้เข้าแข่งขันเตรียมมาเอง</b><br><span class="prose">${esc(c.equipment_self)}</span></p>` : ''}
        ${c.equipment_provided ? `<p><b>ทางโรงเรียนจัดเตรียมให้</b><br><span class="prose">${esc(c.equipment_provided)}</span></p>` : ''}</div>` : ''}
      ${c.criteria.length ? `<div class="card" data-reveal><h3 class="gold">เกณฑ์การให้คะแนน</h3>
        <div class="table-wrap"><table><thead><tr><th>รายการประเมิน</th><th style="text-align:right">คะแนน</th></tr></thead><tbody>
        ${c.criteria.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${esc(x.max)}</td></tr>`).join('')}
        <tr><td><b>รวม</b></td><td class="num"><b>${total}</b></td></tr></tbody></table></div>
        <p class="small muted" style="margin:10px 0 0">เกณฑ์เหรียญ: ทอง ${d.event.medal.gold}+ · เงิน ${d.event.medal.silver}–${d.event.medal.gold - 1} · ทองแดง ${d.event.medal.bronze}–${d.event.medal.silver - 1} · ต่ำกว่านั้นได้รับเกียรติบัตรเข้าร่วม</p></div>` : ''}
      ${c.prizes ? `<div class="card" data-reveal><h3 class="gold">รางวัล</h3><p class="prose">${esc(c.prizes)}</p></div>` : ''}
      ${c.contact_name ? `<div class="card" data-reveal><h3 class="gold">ครูผู้รับผิดชอบ</h3><p>${esc(c.contact_name)}<br>${c.contact_phone ? `📞 <a href="tel:${esc(c.contact_phone)}">${esc(c.contact_phone)}</a>` : ''}</p></div>` : ''}
    </div>
    <div class="center" style="margin-top:28px">
      ${st.key === 'open' && (c.stats.remaining === null || c.stats.remaining > 0) ? `<a class="btn" href="#/register/${esc(c.id)}">สมัครรายการนี้</a>` : `<span class="reg-status"><span class="dot"></span>${esc(st.label)}</span>`}
    </div>
  </section>`;
}

export async function pageDashboard(app) {
  const draw = async (force) => {
    const d = await getPublic(force);
    const maxComp = Math.max(1, ...d.competitions.map(c => c.max_teams_total || c.stats.teams));
    const maxSchool = Math.max(1, ...d.stats.by_school.map(s => s.teams));
    const maxDay = Math.max(1, ...d.stats.by_day.map(x => x.teams));
    app.innerHTML = `<section class="wrap section">
      <div class="center"><div class="eyebrow">Live Dashboard</div><h2>สรุปยอดการสมัคร</h2><div class="divider">✦</div>
      <p class="small muted">อัปเดตอัตโนมัติทุก 30 วินาที · ข้อมูล ณ ${esc(thDate(d.event.now, { dateStyle: 'medium', timeStyle: 'short' }))} น.</p></div>
      <div class="grid c4">
        <div class="card stat" data-reveal><b>${num(d.stats.schools)}</b><span>โรงเรียน</span></div>
        <div class="card stat" data-reveal><b>${num(d.stats.teams)}</b><span>ทีม/คน</span></div>
        <div class="card stat" data-reveal><b>${num(d.stats.students)}</b><span>นักเรียน</span></div>
        <div class="card stat" data-reveal><b>${num(d.stats.teachers)}</b><span>ครูผู้ฝึกสอน</span></div>
      </div>
      <div class="grid c2" style="margin-top:20px">
        <div class="card" data-reveal><h3 class="gold">ยอดสมัครแยกตามรายการ</h3>
          <p class="small muted">แถบเต็ม = ครบจำนวนที่รับ (รายการที่ไม่จำกัดเทียบกับรายการที่มากที่สุด)</p>
          <div class="bars">${d.competitions.map(c => {
            const cap = c.max_teams_total || maxComp;
            return `<div class="bar-row"><span>${esc(c.name)}</span><div class="bar-track"><div class="bar-fill" data-w="${Math.min(100, c.stats.teams / cap * 100)}"></div></div>
              <span class="v">${num(c.stats.teams)}${c.max_teams_total ? '/' + c.max_teams_total : ''}</span></div>`;
          }).join('') || '<p class="muted">ยังไม่มีข้อมูล</p>'}</div></div>
        <div class="card" data-reveal><h3 class="gold">โรงเรียนที่สมัคร</h3>
          <div class="bars">${d.stats.by_school.slice(0, 15).map(s => `<div class="bar-row"><span>${esc(s.name)}</span><div class="bar-track"><div class="bar-fill" data-w="${s.teams / maxSchool * 100}"></div></div><span class="v">${num(s.teams)}</span></div>`).join('') || '<p class="muted">ยังไม่มีโรงเรียนสมัคร</p>'}</div>
          ${d.stats.by_school.length > 15 ? `<p class="small muted" style="margin-top:10px">และอีก ${d.stats.by_school.length - 15} โรงเรียน</p>` : ''}</div>
      </div>
      <div class="card" style="margin-top:20px" data-reveal><h3 class="gold">จำนวนการสมัครรายวัน</h3>
        ${d.stats.by_day.length ? `<div class="spark">${d.stats.by_day.map(x => `<i style="height:${Math.max(4, x.teams / maxDay * 100)}%" title="${esc(thDate(x.date))}: ${x.teams}"></i>`).join('')}</div>
        <div class="small muted" style="display:flex;justify-content:space-between"><span>${esc(thDate(d.stats.by_day[0].date, { dateStyle: 'medium' }))}</span>${d.stats.by_day.length > 1 ? `<span>${esc(thDate(d.stats.by_day.at(-1).date, { dateStyle: 'medium' }))}</span>` : ''}</div>
        <p class="small muted" style="margin:6px 0 0">สูงสุด ${maxDay} ทีมต่อวัน · ชี้ที่แท่งเพื่อดูจำนวน</p>` : '<p class="muted">ยังไม่มีการสมัคร</p>'}
      </div>
    </section>`;
    animateBars(app);
  };
  await draw(false);
  const t = setInterval(() => draw(true).catch(() => {}), 30000);
  return () => clearInterval(t);
}

export async function pageResults(app) {
  const seenKey = 'jf_seen_results';
  let seen = new Set(JSON.parse(sessionStorage.getItem(seenKey) || 'null') || []);
  let first = !sessionStorage.getItem(seenKey);
  const f = { dept: '', q: '' };
  let data = null;

  const podium = r => {
    const top = r.filter(x => x.rank && x.rank <= 3).slice(0, 3);
    if (!top.length) return '';
    return `<div class="podium">${top.map(x => `<div class="pod r${x.rank}"><div class="pod-rank">${x.rank === 1 ? '🏆' : x.rank === 2 ? '🥈' : '🥉'}</div>
      <div class="pod-label">${esc(rankLabel(x.rank))}</div><div class="pod-school">${esc(x.school)}${x.team_no > 1 ? ` <span class="small muted">(ทีม ${x.team_no})</span>` : ''}</div>
      ${x.total !== null ? `<div class="pod-score">${x.total} คะแนน</div>` : ''}${medalHtml(x.medal)}</div>`).join('')}</div>`;
  };

  const render = () => {
    const d = data;
    const comps = d.competitions;
    const done = comps.filter(c => d.results[c.id]);
    const fresh = done.filter(c => !seen.has(c.id) && !first).map(c => c.id);
    const tally = medalTally(d.results);
    const depts = [...new Set(comps.map(c => c.department).filter(Boolean))];
    const show = comps.filter(c => (!f.dept || c.department === f.dept)
      && (!f.q || c.name.includes(f.q) || (d.results[c.id] || []).some(x => x.school.includes(f.q))));
    show.sort((a, b) => !!d.results[b.id] - !!d.results[a.id] || fresh.includes(b.id) - fresh.includes(a.id) || a.sort - b.sort);
    app.innerHTML = `<section class="wrap section">
      <div class="center"><div class="eyebrow"><span class="live-dot"></span>Live Results</div><h2>ประกาศผลการแข่งขัน</h2><div class="divider">✦</div>
      <p class="small muted">ประกาศแล้ว <b class="gold">${done.length}</b>/${comps.length} รายการ · อัปเดตอัตโนมัติทุก 30 วินาที · ล่าสุด ${esc(thDate(d.event.now, { timeStyle: 'short' }))} น.</p>
      <div class="progress"><i style="width:${comps.length ? done.length / comps.length * 100 : 0}%"></i></div></div>

      ${tally.length ? `<div class="card lux" style="margin-top:22px" data-reveal><h3 class="gold">🏅 สรุปเหรียญรายโรงเรียน</h3>
        <div class="table-wrap"><table class="tally"><thead><tr><th>#</th><th>โรงเรียน</th><th class="num">🥇 ทอง</th><th class="num">🥈 เงิน</th><th class="num">🥉 ทองแดง</th><th class="num">เข้าร่วม</th></tr></thead><tbody>
        ${tally.map((x, i) => `<tr class="${f.q && x.school.includes(f.q) ? 'hl' : ''}"><td>${i + 1}</td><td>${esc(x.school)}</td><td class="num">${x.gold}</td><td class="num">${x.silver}</td><td class="num">${x.bronze}</td><td class="num">${x.join}</td></tr>`).join('')}
        </tbody></table></div></div>` : ''}

      <div class="toolbar" style="margin-top:26px">
        <input id="q" placeholder="ค้นหาชื่อรายการหรือโรงเรียน…" value="${esc(f.q)}">
        <select id="dept"><option value="">ทุกกลุ่มสาระ</option>${depts.map(x => `<option ${x === f.dept ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      </div>
      <div class="results-grid">${show.filter(c => d.results[c.id]).map(c => {
        const r = d.results[c.id];
        const rest = r.filter(x => !(x.rank && x.rank <= 3));
        return `<div class="card lux result-card ${fresh.includes(c.id) ? 'fresh' : ''}" data-reveal>
          <div class="small muted">${esc(c.department || '')}${fresh.includes(c.id) ? ' <span class="chip gold">ใหม่</span>' : ''}</div>
          <h3 class="gold">${esc(c.name)}</h3>${podium(r)}
          ${rest.length ? `<details ${r.length <= 6 ? 'open' : ''}><summary class="small">ผลทั้งหมด ${r.length} ${c.max_members > 1 ? 'ทีม' : 'คน'}</summary><div class="table-wrap" style="margin-top:8px"><table>
            <thead><tr><th>อันดับ</th><th>โรงเรียน</th><th class="num">คะแนน</th><th>รางวัล</th></tr></thead><tbody>
            ${r.map(x => `<tr class="${f.q && x.school.includes(f.q) ? 'hl' : ''}"><td>${x.rank ?? '-'}</td><td>${esc(x.school)}${x.team_no > 1 ? ` (ทีม ${x.team_no})` : ''}</td><td class="num">${x.total ?? '-'}</td><td>${medalHtml(x.medal)}</td></tr>`).join('')}
            </tbody></table></div></details>` : ''}
        </div>`;
      }).join('')}</div>
      ${show.some(c => !d.results[c.id]) ? `<div class="card pending-list" style="margin-top:20px" data-reveal><h3>⏳ รอประกาศผล <span class="small muted">${show.filter(c => !d.results[c.id]).length} รายการ</span></h3>
        <div class="meta">${show.filter(c => !d.results[c.id]).map(c => `<span class="chip">${esc(c.name)}</span>`).join('')}</div></div>` : ''}
      ${show.length ? '' : '<p class="muted center">ไม่พบรายการที่ค้นหา</p>'}</section>`;
    const q = app.querySelector('#q');
    q.oninput = () => { f.q = q.value.trim(); const pos = q.selectionStart; render(); const nq = app.querySelector('#q'); nq.focus(); nq.setSelectionRange(pos, pos); };
    app.querySelector('#dept').onchange = e => { f.dept = e.target.value; render(); };
    done.forEach(c => seen.add(c.id));
    first = false;
    sessionStorage.setItem(seenKey, JSON.stringify([...seen]));
  };

  const draw = async force => {
    const d = await getPublic(force);
    if (!d.event.results_public) {
      app.innerHTML = `<section class="wrap section center"><div class="card lux" style="max-width:640px;margin:auto" data-reveal>
        <div class="eyebrow">Results</div><h2>ประกาศผลการแข่งขัน</h2>
        <p class="muted">ผลการแข่งขันจะประกาศแบบสดในวันงาน ${esc(thDate(d.event.date))}<br>ทันทีที่คณะกรรมการยืนยันผลแต่ละรายการ</p>
        <a class="btn ghost" href="#/competitions">ดูรายการแข่งขัน</a></div></section>`;
      return;
    }
    data = d;
    render();
  };
  await draw(false);
  const t = setInterval(() => draw(true).catch(() => {}), 30000);
  return () => clearInterval(t);
}
