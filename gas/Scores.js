/**
 * Scores.js — บันทึกคะแนนตามเกณฑ์ จัดอันดับ ให้เหรียญ ยืนยันผล และประกาศผล
 *
 * ขั้นตอน: ครูกรอกคะแนน → ระบบจัดอันดับ/ให้เหรียญอัตโนมัติ (แก้อันดับ/เหรียญเองได้)
 *          → ครูกด "ยืนยันผล" (ล็อกคะแนน) → admin กด "ประกาศผล" → ขึ้นหน้าประกาศผลสด
 */
const MEDALS = ['ทอง', 'เงิน', 'ทองแดง', 'เข้าร่วม'];
const ABSENT = 'ไม่มาแข่ง';

function canComp_(me, compId) {
  if (me.role === 'admin') return true;
  return String(me.comp_ids || '').split(',').indexOf(compId) >= 0;
}

function compOrThrow_(me, compId) {
  const c = readAll_('Competitions').find(x => x.id === compId);
  if (!c) throw userErr_('ไม่พบรายการ');
  if (!canComp_(me, compId)) throw userErr_('ไม่มีสิทธิ์จัดการรายการนี้', 'FORBIDDEN');
  return c;
}

function medalByPercent_(pct, cfg) {
  if (pct >= num_(cfg.MEDAL_GOLD, 80)) return 'ทอง';
  if (pct >= num_(cfg.MEDAL_SILVER, 70)) return 'เงิน';
  if (pct >= num_(cfg.MEDAL_BRONZE, 60)) return 'ทองแดง';
  return 'เข้าร่วม';
}

/**
 * คำนวณคะแนนรวม อันดับ และเหรียญของทุกทีมในรายการ แล้วเขียนลงชีต Teams ครั้งเดียว
 * - อันดับ: เรียงคะแนนรวมจากมากไปน้อย คะแนนเท่ากันได้อันดับเดียวกัน (1, 1, 3)
 * - อันดับที่ครูกรอกเอง (rank_manual) ใช้แทนอันดับอัตโนมัติ
 * - เหรียญ: ตามร้อยละของคะแนนเต็ม (medal_by=score) หรือตามอันดับ 1/2/3 (medal_by=rank)
 *   ถ้าครูเลือกเหรียญเอง (medal_manual) ใช้ค่านั้น · "ไม่มาแข่ง" ไม่ได้อันดับและไม่ได้เหรียญ
 */
function recompute_(compId) {
  const comp = readAll_('Competitions').find(c => c.id === compId);
  if (!comp) return;
  const cfg = config_();
  const crit = parseJson_(comp.criteria, []);
  const full = crit.reduce((s, c) => s + num_(c.max), 0);
  const byRank = comp.medal_by === 'rank';
  const scores = {};
  readAll_('Scores').forEach(s => { if (s.comp_id === compId) scores[s.team_id] = s; });
  const teams = readAll_('Teams').filter(t => t.comp_id === compId && t.status !== 'cancelled');

  const rows = teams.map(t => {
    const s = scores[t.id];
    const absent = t.medal_manual === ABSENT;
    const total = !absent && s && s.total !== '' ? num_(s.total) : null;
    return { t, absent, total, pct: total !== null && full > 0 ? Math.round(total / full * 10000) / 100 : null };
  });
  const ranked = rows.filter(r => r.total !== null).sort((a, b) => b.total - a.total);
  ranked.forEach((r, i) => { r.rank = i > 0 && r.total === ranked[i - 1].total ? ranked[i - 1].rank : i + 1; });

  const patches = rows.map(r => {
    const manualRank = r.absent ? 0 : num_(r.t.rank_manual, 0);
    const finalRank = manualRank || r.rank || 0;
    let medal = '';
    if (r.absent) medal = ABSENT;
    else if (MEDALS.indexOf(r.t.medal_manual) >= 0) medal = r.t.medal_manual;
    else if (byRank) medal = finalRank ? (['ทอง', 'เงิน', 'ทองแดง'][finalRank - 1] || 'เข้าร่วม') : '';
    else if (r.pct !== null) medal = medalByPercent_(r.pct, cfg);
    return { row: r.t._row, obj: { total: r.total === null ? '' : r.total, percent: r.pct === null ? '' : r.pct, rank: r.rank || '', medal } };
  });
  patchRows_('Teams', patches);
}

/**
 * บันทึกคะแนนทั้งรายการ
 * d = { comp_id, rows: [{ team_id, scores: [number|null...], rank_manual, medal_manual }] }
 */
function saveScores_(me, d) {
  return withLock_(() => {
    invalidate_('Teams'); invalidate_('Scores');
    const comp = compOrThrow_(me, d.comp_id);
    const crit = parseJson_(comp.criteria, []);
    const teams = readAll_('Teams').filter(t => t.comp_id === comp.id && t.status !== 'cancelled');
    if (teams.some(t => bool_(t.verified)) && me.role !== 'admin') throw userErr_('รายการนี้ยืนยันผลแล้ว แก้ไขไม่ได้ — ติดต่อผู้ดูแลระบบเพื่อปลดล็อก');
    const existing = {};
    readAll_('Scores').forEach(s => { existing[s.team_id] = s; });
    const now = nowIso_();
    const newScores = [], scorePatches = [], teamPatches = [];

    (Array.isArray(d.rows) ? d.rows : []).forEach(r => {
      const t = teams.find(x => x.id === r.team_id);
      if (!t) return;
      const label = t.school_name + (num_(t.team_no, 1) > 1 ? ' ทีม ' + t.team_no : '');
      const vals = crit.map((c, i) => {
        const raw = Array.isArray(r.scores) ? r.scores[i] : null;
        if (raw === null || raw === undefined || raw === '') return null;
        const v = Number(raw);
        if (isNaN(v) || v < 0 || v > num_(c.max)) throw userErr_(`${label}: คะแนน "${c.name}" ต้องอยู่ระหว่าง 0–${c.max}`);
        return Math.round(v * 100) / 100;
      });
      const filled = vals.filter(v => v !== null);
      if (filled.length && filled.length < vals.length) throw userErr_(`${label}: กรอกคะแนนให้ครบทุกเกณฑ์ หรือเว้นว่างทั้งหมด`);
      const total = filled.length ? Math.round(filled.reduce((a, b) => a + b, 0) * 100) / 100 : '';
      const rec = { team_id: t.id, comp_id: comp.id, scores: JSON.stringify(vals), total, updated_by: me.username, updated_at: now };
      const cur = existing[t.id];
      if (cur) { if (cur.scores !== rec.scores) scorePatches.push({ row: cur._row, obj: rec }); }
      else if (filled.length) newScores.push(rec);

      const rankManual = r.rank_manual === '' || r.rank_manual === null || r.rank_manual === undefined ? '' : Math.floor(num_(r.rank_manual, 0));
      if (rankManual !== '' && (rankManual < 1 || rankManual > 999)) throw userErr_(`${label}: อันดับต้องเป็นเลข 1 ขึ้นไป`);
      const medalManual = MEDALS.concat([ABSENT]).indexOf(r.medal_manual) >= 0 ? r.medal_manual : '';
      teamPatches.push({ row: t._row, obj: { rank_manual: rankManual || '', medal_manual: medalManual } });
    });

    patchRows_('Scores', scorePatches);
    appendMany_('Scores', newScores);
    patchRows_('Teams', teamPatches);
    recompute_(comp.id);
    log_(me.username, 'saveScores', { comp: comp.id, teams: teamPatches.length });
    clearPublicCache_();
    return { teams: teamsWithMembers_(t => t.comp_id === comp.id && t.status !== 'cancelled') };
  });
}

/** ยืนยันผล (ครู/admin) หรือปลดล็อก (admin เท่านั้น) — ปลดล็อกจะยกเลิกการประกาศผลด้วย */
function verifyResults_(me, d) {
  const on = d.verified !== false;
  return withLock_(() => {
    invalidate_('Teams');
    const comp = compOrThrow_(me, d.comp_id);
    if (!on && me.role !== 'admin') throw userErr_('เฉพาะผู้ดูแลระบบปลดล็อกผลได้', 'FORBIDDEN');
    const teams = readAll_('Teams').filter(t => t.comp_id === comp.id && t.status !== 'cancelled');
    if (on) {
      if (!teams.length) throw userErr_('รายการนี้ยังไม่มีผู้เข้าแข่งขัน');
      const missing = teams.filter(t => t.medal_manual !== ABSENT && t.total === '' && !num_(t.rank_manual, 0) && !t.medal_manual);
      if (missing.length) throw userErr_(`ยังไม่ได้กรอกผล ${missing.length} ทีม: ` + missing.slice(0, 5).map(t => t.school_name).join(', ') + ' — ถ้าไม่มาแข่งให้เลือก "ไม่มาแข่ง"');
    }
    patchRows_('Teams', teams.map(t => ({ row: t._row, obj: { verified: on ? 'TRUE' : 'FALSE' } })));
    if (!on && bool_(comp.results_published)) update_('Competitions', comp._row, { results_published: 'FALSE' });
    log_(me.username, on ? 'verifyResults' : 'unlockResults', comp.id);
    clearPublicCache_();
    return { ok: true };
  });
}

/** ประกาศผล / ยกเลิกประกาศผล ทีละรายการ (ต้องยืนยันผลก่อน) */
function publishResults_(me, d) {
  const on = d.published !== false;
  return withLock_(() => {
    invalidate_('Teams'); invalidate_('Competitions');
    const ids = Array.isArray(d.comp_ids) ? d.comp_ids : [d.comp_id];
    const comps = readAll_('Competitions').filter(c => ids.indexOf(c.id) >= 0);
    if (!comps.length) throw userErr_('ไม่พบรายการ');
    const teams = readAll_('Teams');
    comps.forEach(c => {
      const ts = teams.filter(t => t.comp_id === c.id && t.status !== 'cancelled');
      if (on && (!ts.length || ts.some(t => !bool_(t.verified)))) throw userErr_(`"${c.name}" ยังไม่ได้ยืนยันผล`);
    });
    patchRows_('Competitions', comps.map(c => ({ row: c._row, obj: { results_published: on ? 'TRUE' : 'FALSE' } })));
    const issued = on ? issueCerts_(comps.map(c => c.id)) : 0; // ออกเลขเกียรติบัตรพร้อมประกาศผล
    log_(me.username, on ? 'publishResults' : 'unpublishResults', ids.join(',') + (issued ? ' certs+' + issued : ''));
    clearPublicCache_();
    return { ok: true, issued };
  });
}

/** ผลสำหรับหน้าประกาศผลสาธารณะ (ไม่มีชื่อบุคคล) */
function publicResults_(comps, teams) {
  const results = {};
  comps.filter(c => c.results_published).forEach(c => {
    results[c.id] = teams.filter(t => t.comp_id === c.id && bool_(t.verified) && t.medal !== ABSENT)
      .map(t => ({
        school: t.school_name, team_no: num_(t.team_no, 1),
        total: t.total === '' ? null : num_(t.total), percent: t.percent === '' ? null : num_(t.percent),
        rank: num_(t.rank_manual || t.rank, 0) || null, medal: t.medal || '',
      }))
      .sort((a, b) => (a.rank || 999) - (b.rank || 999) || (b.total || 0) - (a.total || 0) || a.school.localeCompare(b.school, 'th'));
  });
  return results;
}
