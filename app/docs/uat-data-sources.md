# ข้อมูลในแต่ละหน้ามาจากไหน

ตรวจจากซอร์สเมื่อ 4 ธันวาคม 2569

## ข้อมูลสมมติที่เห็นบนเครื่องมาจากไหน

เว็บที่ `http://127.0.0.1:4173` คือ `npm run dev` (`scripts/dev.mjs`) ใช้ build สำหรับพัฒนา (`dist/`) กับฐาน PGlite ในเครื่อง `.local/demo-pg` ซึ่งเติมข้อมูลสมมติด้วย `scripts/seed.mjs`
ตอนตรวจยังไม่มีอะไร deploy บน Azure และไม่มี container ของแอปรันอยู่ image ที่เคยสร้างในเครื่องเป็นรุ่นเก่า

| ส่วน | build สำหรับพัฒนา (`npm run build`) | build สำหรับ UAT (`npm run build:uat`) |
| --- | --- | --- |
| ทางเข้าใช้ | บัญชีทดลอง, Google, header ตัวตนสำหรับเทสต์, Microsoft Entra | Microsoft Entra เท่านั้น |
| หน้าเอกสารตัวอย่าง `/demo-sources/…` | มีในโหมดทดลอง | ไม่มีในไฟล์ |
| ตัวสลับบทบาท แถบ “ข้อมูลทดลอง” | มีในโหมดทดลอง | ไม่มีในไฟล์ |
| ข้อมูลสมมติ (`scripts/seed.mjs`, `scripts/dev.mjs`) | ใช้ได้ | ไม่อยู่ใน image |
| ฐานข้อมูล | PGlite ในเครื่อง | PostgreSQL ของ UAT (`DATABASE_URL`) |

โค้ดที่ต่างกันอยู่ใน `worker/core/modes-dev.js` กับ `worker/core/modes-uat.js` และ `ui/core/modes-dev.js` กับ `ui/core/modes-uat.js`
`scripts/check-uat-artifact.mjs` ทำให้ build ล้มเหลวถ้า artifact ยังมีข้อความที่มีเฉพาะในโค้ดทดลอง

## ที่มาของข้อมูลแต่ละหน้า

ทุกหน้าอ่านและเขียนผ่าน API ของแอป API อ่านจาก PostgreSQL ของสภาพแวดล้อมนั้น หน้าเว็บไม่มีชุดข้อมูลสำรองเมื่อ API ล้มเหลวหรือฐานว่าง

| หน้า | API | สิ่งที่ไม่ได้มาจากฐาน |
| --- | --- | --- |
| ภาพรวม | `/api/state` | ลำดับกล่องเริ่มต้น |
| คลังความรู้, AAR, รายการของฉัน | `/api/knowledge`, `/api/knowledge/:id` | แม่แบบหัวข้อของโพสต์ |
| อัปเดตไซต์ CTC, ข้อเสนอ NDP, ทักษะ | `/api/state`, `/api/skills/…`, `/api/proposals/…` | ชื่อสถานะและระดับ |
| ชุมชน | `/api/community` | ชื่อหมวด |
| ปฏิทินงาน, งานของฉัน | `/api/state` | สถิติ Coach & Mentor จาก SAP Sync Hub เมื่อเปิดใช้ |
| โปรไฟล์ พอร์ต สมาชิก | `/api/state`, `/api/profile`, `/api/portfolio-cards/…` | ชื่อพนักงานและกลุ่มจาก SAP Sync Hub |
| หาคนช่วย | `/api/state`, `/api/skills-similar` | คำพ้องของชื่อเครื่องมือ |
| อันดับการแบ่งปัน | `/api/leaderboard` | น้ำหนักคะแนนเริ่มต้น (AAR 3, POC 3, Research 2, Insight 1, คำตอบ 2) ผู้ดูแลปรับได้ คะแนนคิดจากรายการจริง |
| การแจ้งเตือน | `/api/notifications/…` | ข้อความตามชนิดเหตุการณ์ |
| การแชร์และการเรียนรู้ | `/api/knowledge/metrics`, `…/contributions`, `…/topics`, `…/monthly` | — |
| Admin Center, ถังขยะ, บันทึก | `/api/admin/…`, `/api/trash…` | ชื่อโมดูลและรหัสเหตุการณ์ |
| วิธีใช้, “สอนฉันทำ” | `/api/state` | เนื้อหาบทเรียนอยู่ในโค้ด ใช้ปุ่มและฟอร์มจริง |

ฐานใหม่หลัง migration มีเพียงรายการทีม `baai` หนึ่งแถว ไม่มีสมาชิก ไซต์ โพสต์ หรือคะแนน

## ค่าที่เขียนคงที่ในโค้ดและต้องยืนยันก่อน UAT

ที่อยู่ ZG SAP Sync Hub อยู่ใน `worker/core/hub.js` ถ้า UAT ใช้ที่อื่นต้องแก้และ build ใหม่
