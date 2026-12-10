// URL ของ GAS Web App (Deploy → Web app → Execute as: Me, Who has access: Anyone)
// เปลี่ยนเฉพาะเมื่อสร้าง deployment ใหม่ — ถ้าใช้ "Manage deployments → Edit" URL จะคงเดิม
export const API_URL = import.meta.env.VITE_API_URL ||
  'https://script.google.com/macros/s/AKfycbztvZFp_53eWzp7TVjwUGs-IXtk-otZUwbnTzMBnAoM0oMH6App8GxmuRqN5AnljyLc/exec';

export const GRADES = ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6'];
export const STUDENT_PREFIX = ['เด็กชาย', 'เด็กหญิง'];
export const TEACHER_PREFIX = ['นาย', 'นาง', 'นางสาว', 'ว่าที่ร้อยตรี', 'ว่าที่ร้อยตรีหญิง', 'ดร.'];
