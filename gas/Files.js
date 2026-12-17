/**
 * Files.js — ไฟล์แนบของรายการแข่งขัน (PDF รายละเอียด / ภาพอินโฟกราฟิกประชาสัมพันธ์)
 * เก็บใน Google Drive โฟลเดอร์ "ไฟล์รายการแข่งขัน" และเปิดให้ทุกคนที่มีลิงก์ดูได้
 * รายการไฟล์เก็บเป็น JSON ในคอลัมน์ files ของชีต Competitions
 */
const FILE_RULES = {
  pdf: { mimes: ['application/pdf'], max: 15 * 1024 * 1024, label: 'PDF', limit: 5 },
  image: { mimes: ['image/jpeg', 'image/png', 'image/webp'], max: 8 * 1024 * 1024, label: 'ภาพ', limit: 6 },
};
const ATTACH_FOLDER_NAME = 'Jungle Fun 2570 — ไฟล์รายการแข่งขัน';

function compFiles_(c) {
  return parseJson_(c.files, []).filter(f => f && f.id).map(f => ({
    id: f.id, name: f.name, kind: f.kind, mime: f.mime, size: f.size, uploaded_at: f.uploaded_at,
    url: 'https://drive.google.com/file/d/' + f.id + '/view',
    thumb: 'https://drive.google.com/thumbnail?id=' + f.id + '&sz=w1600',
  }));
}

function attachFolder_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('ATTACH_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* ถูกลบ — สร้างใหม่ */ } }
  let parent;
  try { const it = DriveApp.getFolderById(CERT_FOLDER_ID).getParents(); parent = it.hasNext() ? it.next() : null; } catch (e) { parent = null; }
  const folder = (parent || DriveApp.getRootFolder()).createFolder(ATTACH_FOLDER_NAME);
  p.setProperty('ATTACH_FOLDER_ID', folder.getId());
  return folder;
}

/** d = { comp_id, kind: 'pdf'|'image', name, mime, data (base64 ไม่มี prefix) } */
function uploadCompFile_(me, d) {
  const comp = compOrThrow_(me, d.comp_id);
  const rule = FILE_RULES[d.kind];
  if (!rule) throw userErr_('ชนิดไฟล์ไม่ถูกต้อง');
  const mime = String(d.mime || '');
  if (rule.mimes.indexOf(mime) < 0) throw userErr_(d.kind === 'pdf' ? 'รองรับเฉพาะไฟล์ PDF' : 'รองรับเฉพาะภาพ JPG, PNG หรือ WebP');
  const b64 = String(d.data || '');
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) throw userErr_('ไฟล์เสียหาย กรุณาลองใหม่');
  const bytes = Utilities.base64Decode(b64);
  if (!bytes.length) throw userErr_('ไฟล์ว่างเปล่า');
  if (bytes.length > rule.max) throw userErr_(`ไฟล์${rule.label}ใหญ่เกิน ${Math.round(rule.max / 1048576)} MB`);
  if (d.kind === 'pdf' && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') throw userErr_('ไฟล์นี้ไม่ใช่ PDF');
  const have = compFiles_(comp).filter(f => f.kind === d.kind).length;
  if (have >= rule.limit) throw userErr_(`แนบไฟล์${rule.label}ได้สูงสุด ${rule.limit} ไฟล์ต่อรายการ — ลบไฟล์เก่าก่อน`);

  const name = str_(d.name, 120).replace(/[\\/:*?"<>|]/g, '_') || (d.kind === 'pdf' ? 'รายละเอียด.pdf' : 'อินโฟกราฟิก');
  const file = attachFolder_().createFile(Utilities.newBlob(bytes, mime, comp.id + ' - ' + name));
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    file.setTrashed(true);
    console.error(e);
    throw userErr_('อัปโหลดได้แต่เปิดสิทธิ์ให้ทุกคนดูไม่ได้ (นโยบาย Google Drive ของบัญชีโรงเรียน) — ติดต่อผู้ดูแลระบบ');
  }
  return withLock_(() => {
    invalidate_('Competitions');
    const c = readAll_('Competitions').find(x => x.id === comp.id);
    const list = parseJson_(c.files, []);
    list.push({ id: file.getId(), name, kind: d.kind, mime, size: bytes.length, uploaded_at: nowIso_(), by: me.username });
    update_('Competitions', c._row, { files: JSON.stringify(list), updated_at: nowIso_() });
    log_(me.username, 'uploadCompFile', { comp: comp.id, name, kind: d.kind });
    clearPublicCache_();
    return compFiles_(readAll_('Competitions').find(x => x.id === comp.id));
  });
}

/** d = { comp_id, file_id } — ย้ายไฟล์ไปถังขยะของ Drive (กู้คืนได้ 30 วัน) */
function deleteCompFile_(me, d) {
  compOrThrow_(me, d.comp_id);
  return withLock_(() => {
    invalidate_('Competitions');
    const c = readAll_('Competitions').find(x => x.id === d.comp_id);
    const list = parseJson_(c.files, []);
    const f = list.find(x => x.id === d.file_id);
    if (!f) throw userErr_('ไม่พบไฟล์');
    try { DriveApp.getFileById(f.id).setTrashed(true); } catch (e) { console.error(e); }
    update_('Competitions', c._row, { files: JSON.stringify(list.filter(x => x.id !== f.id)), updated_at: nowIso_() });
    log_(me.username, 'deleteCompFile', { comp: c.id, name: f.name });
    clearPublicCache_();
    return compFiles_(readAll_('Competitions').find(x => x.id === c.id));
  });
}
