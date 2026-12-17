// เซิร์ฟเวอร์จำลอง: รันโค้ดใน gas/*.js ด้วย Google services ปลอม (Sheet อยู่ในหน่วยความจำ)
// ใช้ทดสอบในเครื่อง:  node dev/mock-server.mjs   แล้วรันเว็บด้วย  VITE_API_URL=http://localhost:8787 npm run dev
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'gas');
const PORT = Number(process.env.PORT || 8787);

class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sh.rows[this.r - 1 + i] || [];
      out.push(Array.from({ length: this.nc }, (_, j) => row[this.c - 1 + j] ?? ''));
    }
    return out;
  }
  setValues(v) {
    v.forEach((row, i) => {
      const ri = this.r - 1 + i;
      this.sh.rows[ri] = this.sh.rows[ri] || [];
      row.forEach((x, j) => { this.sh.rows[ri][this.c - 1 + j] = typeof x === 'number' ? String(x) : x; });
    });
    return this;
  }
  setFontWeight() { return this; } setBackground() { return this; } setFontColor() { return this; } setNumberFormat() { return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.rows = []; }
  getName() { return this.name; }
  getLastRow() { let n = this.rows.length; while (n && !(this.rows[n - 1] || []).some(x => x !== '' && x != null)) n--; return n; }
  getLastColumn() { return Math.max(0, ...this.rows.map(r => (r || []).length)); }
  getMaxRows() { return 1000; }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  getDataRange() { return new Range(this, 1, 1, this.getLastRow(), this.getLastColumn()); }
  setFrozenRows() {}
  appendRow(v) { this.rows[this.getLastRow()] = v.slice(); }
  deleteRow(r) { this.rows.splice(r - 1, 1); }
}
const sheets = [new Sheet('ชีต1')];
const ss = {
  getSheetByName: n => sheets.find(s => s.name === n) || null,
  insertSheet: n => { const s = new Sheet(n); sheets.push(s); return s; },
  getSheets: () => sheets,
  deleteSheet: s => sheets.splice(sheets.indexOf(s), 1),
};
const cache = new Map();
// Drive จำลอง: เก็บไฟล์ในหน่วยความจำ เปิดดูได้ที่ /__file/<id>
const driveFiles = new Map();
const mkFile = (blob) => {
  const id = 'F' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
  const f = { id, ...blob, trashed: false, sharing: null };
  driveFiles.set(id, f);
  return {
    getId: () => id,
    setSharing: (a, p) => { if (process.env.MOCK_NO_SHARE === '1') throw new Error('sharing blocked'); f.sharing = a + ':' + p; },
    setTrashed: v => { f.trashed = v; },
  };
};
const mkFolder = (name) => ({ getId: () => 'FOLDER-' + name, createFolder: n => mkFolder(n), createFile: b => mkFile(b), getParents: () => ({ hasNext: () => false }) });
const props = new Map();
const ctx = {
  console,
  SpreadsheetApp: { openById: () => ss },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ content: s, setMimeType() { return this; } }) },
  CacheService: { getScriptCache: () => ({
    get: k => { const e = cache.get(k); return e && e.exp > Date.now() ? e.v : null; },
    put: (k, v, ttl = 600) => cache.set(k, { v: String(v), exp: Date.now() + ttl * 1000 }),
    remove: k => cache.delete(k),
  }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, String(v)) }) },
  DriveApp: {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
    getFolderById: id => mkFolder(id), getRootFolder: () => mkFolder('root'),
    getFileById: id => { const f = driveFiles.get(id); if (!f) throw new Error('no file'); return { setTrashed: v => { f.trashed = v; } }; },
  },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)),
    getUuid: () => crypto.randomUUID(),
    base64Decode: b => [...Buffer.from(b, 'base64')].map(x => (x > 127 ? x - 256 : x)),
    newBlob: (bytes, mime, name) => ({ bytes: Buffer.from(bytes.map(x => (x + 256) % 256)), mime, name }),
    formatDate: (d, tz, fmt) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10),
  },
};
vm.createContext(ctx);
for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
// ทำให้ const ระดับบนสุดเข้าถึงได้ และรีเซ็ต cache ต่อคำขอ (เหมือน GAS ที่เริ่มใหม่ทุกครั้ง)
// ลิงก์ไฟล์ชี้มาที่เซิร์ฟเวอร์จำลองแทน Google Drive
vm.runInContext(`{ const orig = compFiles_; compFiles_ = c => orig(c).map(f => Object.assign(f, { url: 'http://localhost:${PORT}/__file/' + f.id, thumb: 'http://localhost:${PORT}/__file/' + f.id })); }`, ctx);
vm.runInContext('globalThis.__handle = (b) => { for (const k of Object.keys(_db)) delete _db[k]; return handle_(b); }; globalThis.__setup = setup;', ctx);

const logs = [];
const origLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); origLog(...a); };
ctx.__setup();
// เซิร์ฟเวอร์จำลองเท่านั้น: รหัส admin คงที่ = mockadmin
vm.runInContext("(() => { const u = readAll_('Users')[0]; update_('Users', u._row, { salt: 'mock', hash: hashPw_('mockadmin', 'mock') }); })()", ctx);
// จำลองชีตจากรุ่นก่อน (หัวคอลัมน์ไม่ครบ) เพื่อทดสอบการเติมหัวคอลัมน์อัตโนมัติ (MOCK_LEGACY=1)
if (process.env.MOCK_LEGACY === '1') {
  ss.getSheetByName('Teams').rows[0].length = 16;
  ss.getSheetByName('Competitions').rows.forEach(r => { r.length = 26; });
}
// ตั้งช่วงรับสมัครให้เปิดอยู่ตอนทดสอบ (ถ้า MOCK_OPEN=1)
if (process.env.MOCK_OPEN === '1') {
  const cfg = ss.getSheetByName('Config');
  cfg.rows.forEach(r => { if (r[0] === 'REG_OPEN') r[1] = '2020-01-01T00:00:00+07:00'; });
}

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', '*'); res.end(); return; }
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    let out;
    if (req.url.startsWith('/__file/')) {
      const f = driveFiles.get(req.url.slice(8));
      if (!f || f.trashed) { res.statusCode = 404; res.end('not found'); return; }
      res.setHeader('Content-Type', f.mime); res.end(f.bytes); return;
    }
    if (req.url.startsWith('/__drive')) {
      out = { content: JSON.stringify([...driveFiles.values()].map(f => ({ id: f.id, name: f.name, mime: f.mime, size: f.bytes.length, trashed: f.trashed, sharing: f.sharing }))) };
    } else if (req.url.startsWith('/__sheet')) {
      out = { content: JSON.stringify(Object.fromEntries(sheets.map(s => [s.name, s.rows]))) };
    } else if (req.url.startsWith('/__log')) {
      out = { content: JSON.stringify(logs) };
    } else {
      out = req.method === 'POST' ? ctx.__handle(JSON.parse(body || '{}').action ? JSON.parse(body) : {}) : ctx.__handle({ action: 'ping' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(out.content);
  });
}).listen(PORT, () => origLog('mock API on http://localhost:' + PORT));
