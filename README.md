# Jungle Fun มันส์วิชาการ สานทักษะอาชีพ — ระบบรับสมัครแข่งขัน

งานเปิดบ้านวิชาการ โรงเรียนบ่อสุพรรณวิทยา · 8 กุมภาพันธ์ 2570

```
web/  หน้าเว็บ (Vite + JavaScript) → GitHub Pages
gas/  API บน Google Apps Script → Google Sheet "เปิดบ้าน 70"
dev/  เซิร์ฟเวอร์จำลองสำหรับทดสอบในเครื่อง
```

## ติดตั้งครั้งแรก
1. `cd gas && clasp push` แล้วเปิดโปรเจคใน Apps Script → เลือกฟังก์ชัน `setup` → Run → อนุญาตสิทธิ์
2. ดูรหัสผ่าน admin ใน Execution log (ลืมรหัส: รันฟังก์ชัน `resetAdminPassword`)
3. Deploy → Manage deployments → Web app: Execute as **Me**, Who has access **Anyone**
4. ถ้า URL ของ Web app เปลี่ยน ให้แก้ `web/src/config.js`

## แก้ไขโค้ด
- **หน้าเว็บ**: แก้ใน `web/` แล้วรัน `cd web && npm run deploy` (build แล้วอัปขึ้น branch gh-pages)
- **API**: แก้ใน `gas/` แล้ว `clasp push` จากนั้น Deploy → Manage deployments → แก้ไข (✏️) → New version
  (อย่าสร้าง deployment ใหม่ เพราะ URL จะเปลี่ยน)

## ทดสอบในเครื่อง
```
node dev/mock-server.mjs            # API จำลอง (admin / mockadmin) — MOCK_OPEN=1 เพื่อเปิดรับสมัคร
cd web && VITE_API_URL=http://localhost:8787 npx vite
```

## ข้อมูลส่วนบุคคล
หน้าเว็บสาธารณะแสดงเฉพาะชื่อโรงเรียนและยอดรวม ชื่อนักเรียน ครู และเบอร์โทร เห็นได้เฉพาะเจ้าหน้าที่ที่เข้าสู่ระบบ
ไม่มีข้อมูลผู้สมัครอยู่ใน repo นี้ ข้อมูลทั้งหมดเก็บใน Google Sheet ของโรงเรียน
