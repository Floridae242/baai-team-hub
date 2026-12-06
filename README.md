# BAAI Knowledge Hub

เว็บภายในสำหรับทีม BAAI ของ ZyGen ใช้แชร์ Insight, Research, POC และ AAR ค้นบทเรียน เปิดลิงก์ต้นฉบับ และหาคนสอบถาม รุ่นนี้เข้าสู่ระบบด้วย Microsoft Entra เท่านั้น ไม่มีโหมดทดลองหรือข้อมูลสมมติ

## เริ่มทำงาน

ใช้ Node.js 24 ขึ้นไป

```sh
cd app
npm ci
npm run build
npm test
```

## เอกสาร

- [ตั้งค่า รัน และทดสอบแอป](app/README.md)
- [สถานะโปรเจกต์](app/docs/PROJECT_STATUS.md)
- [คู่มือ Deploy รุ่น UAT สำหรับ DevSecOps](app/docs/deploy-uat.md)
- [เตรียม staging, production และ rollback](app/docs/operations.md)
