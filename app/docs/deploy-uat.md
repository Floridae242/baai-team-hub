# คู่มือ Deploy รุ่น UAT สำหรับ DevSecOps

รุ่นวันที่ 4 ธันวาคม 2569 · ตรวจบนเครื่องพัฒนาเท่านั้น **ยังไม่ได้ deploy ยังไม่ได้ทดสอบกับ Entra, SAP หรือ Azure จริง**
อ่านคู่กับ [คู่มือปฏิบัติการ](operations.md) (ผู้รับผิดชอบ การย้อน migration) และ `deploy.env.example` (ชื่อตัวแปร)

## ค่าที่ต้องขอก่อนเริ่ม

| ลำดับ | สิ่งที่ต้องได้ | จากใคร |
| --- | --- | --- |
| 1 | Hostname HTTPS ของ UAT (และ production ภายหลัง) | IT |
| 2 | Azure: ที่รัน container (App Service หรือ Container Apps), registry, PostgreSQL 18, secret store และสิทธิ์ผู้ดำเนินการ | IT / DevSecOps |
| 3 | Entra app registration แบบ single tenant: tenant ID, client ID, client secret, Web redirect `https://<hostname>/auth/callback`, กลุ่มที่ assign และ Conditional Access | IT |
| 4 | คีย์ ZG SAP Sync Hub ที่ออกใหม่ scope `employee:basic` | เจ้าของข้อมูล SAP |
| 5 | ยืนยันที่อยู่ SAP Sync Hub ของ UAT ค่าเริ่มต้นคือ hub ของ production; ถ้า UAT ใช้ที่อื่น ตั้ง `ZG_HUB_ORIGIN` (https origin เท่านั้น) ตัวตรวจ `scripts/verify-production.mjs` อ่านค่าเดียวกัน และเมื่อ `BAAI_ENVIRONMENT` มีคำว่า UAT ตัวตรวจบังคับให้ตั้งค่านี้ (แม้ปลายทางที่อนุมัติจะเป็น hub production) | เจ้าของ SAP Sync Hub |
| 6 | รหัสบัญชีผู้ดูแลคนแรก รายชื่อสมาชิกนำร่องพร้อมบทบาท และบัญชีผู้ทดสอบที่ครบทั้งผู้ดูแล หัวหน้าทีม และสมาชิก | Team Lead |
| 7 | ช่องทางรับแจ้งปัญหา (`BAAI_SUPPORT_CONTACT`) | Team Lead |
| 8 | นโยบายสแกนมัลแวร์และการเก็บไฟล์ ก่อนเปิด `BAAI_FILE_UPLOADS=on` | IT Security |
| 9 | อนุมัติให้แสดงอีเมลงานในโปรไฟล์หรือไม่ (รุ่นนี้ไม่แสดง) | เจ้าของข้อมูล |
| 10 | ยืนยันสิทธิ์ใช้ภาพมาสคอต ไอคอน และภาพพื้นหลังที่บันเดิล | เจ้าของงาน |
| 11 | ระบบเก็บ Log ที่อนุมัติ (`BAAI_LOG_DESTINATION`) อายุเก็บเหตุการณ์ (`BAAI_LOG_RETENTION_DAYS`) และบัญชีที่ดูรายละเอียดเหตุการณ์เซิร์ฟเวอร์ (`BAAI_LOG_VIEWER_SUBJECTS`) ดู [คู่มือบันทึก](admin-logs.md#ค่าที่-devsecops-ต้องตั้ง) | DevSecOps / เจ้าของข้อมูล |

## Runtime และ image

- Node.js 24 (`node:24-alpine`), ผู้ใช้ `node`, ฟังพอร์ต `8080` (`PORT`), คำสั่ง `node server.mjs`
- TLS จบที่แพลตฟอร์ม แอปใช้ `BAAI_PUBLIC_ORIGIN` เป็น origin เสมอ ไม่เชื่อ Host header
- Health check: `GET /api/health` ตอบ 200 `{"ok":true}` เมื่อต่อฐานได้และตารางครบ ตอบ 503 เมื่อไม่พร้อม (ไม่ได้ตรวจ Entra หรือ SAP)

```bash
docker build --platform linux/amd64 -t <registry>/baai-team-hub:<รุ่น> .
```

image สร้างด้วย `npm run build:uat` จากซอร์สที่ส่ง build จะล้มเหลวถ้า artifact ยังมีหน้า เส้นทาง หรือทางเข้าของโหมดทดลอง (`scripts/check-uat-artifact.mjs`) ตรวจ image ที่ได้ซ้ำได้ด้วย
`docker run --rm -v "$PWD/scripts/check-uat-artifact.mjs:/tmp/check.mjs:ro" <image> node /tmp/check.mjs dist/server/index.js`

image มีเฉพาะ `dist/`, `db/`, `server.mjs`, `scripts/migrate.mjs` และ dependency ที่ใช้รัน ไม่มีเทสต์ เอกสาร ฐานในเครื่อง หรือไฟล์ฟอนต์
ตรวจว่า image มาจากซอร์สที่ส่งมอบ: `sha256sum dist/server/index.js` ใน image ต้องตรงกับค่าของ `dist-uat/server/index.js` ใน `RELEASE.txt` ของชุดส่งมอบ

**ปฏิทินงานเป็น React:** ถ้าพบปัญหาหลัง deploy ตั้ง `BAAI_LEGACY_PAGES=calendar` แล้ว restart จะกลับไปหน้าเดิมโดยไม่ต้อง build ใหม่ ดู [การย้าย Tech Stack](stack-migration.md#กลับไปใช้หน้าเดิม) build ใน image รัน `tsc` และ Vite (ทดสอบแล้วบน `linux/amd64`)

## ลำดับ Deploy

1. สร้างฐาน**ใหม่ที่ว่าง** แยกจากฐานทดลองทุกฐาน และบัญชี `baai_migrator`, `baai_app` ตั้งสิทธิ์ตาม [คู่มือปฏิบัติการ](operations.md#เตรียม-staging)
2. ตั้งตัวแปรตาม `deploy.env.example` ของสภาพแวดล้อมนั้น
3. รัน migration จาก image รุ่นเดียวกันด้วยบัญชี `baai_migrator`:
   `node scripts/migrate.mjs` → ครั้งแรกต้องขึ้น `Applied:` ตามด้วยไฟล์ `001_schema.sql` ถึง `015_achievements.sql` ครบ 15 ไฟล์ (ดูรายการใน `db/migrations/`) (ฐานที่ติดตั้งรุ่นก่อนไว้แล้วจะขึ้นเฉพาะไฟล์ที่ยังไม่เคยรัน สำรองฐานก่อนอัปเกรด)
   รันซ้ำขึ้น `Database is up to date` ถ้าฐานมีบัญชีทดลอง (`demo-…`) คำสั่งจะหยุดด้วย `This database holds demo data`
   `/api/health` ตอบ 503 จนกว่าฐานจะมี migration ครบตามที่ build นี้ใช้
   หลัง migration ตรวจนโยบายทีม: `SELECT slug, members_may_add FROM teams;` migration 008 เปิดให้เฉพาะทีมที่ slug เป็น `baai` ตอนอัปเกรด ถ้าฐานเดิมเปลี่ยน slug ไว้ก่อนแล้ว ต้องให้ Team Lead ยืนยันก่อนตั้ง `members_may_add=1`
4. เปิด image เดียวกันเป็นแอปด้วยบัญชี `baai_app` แล้วตรวจ `GET /api/health`
5. จากเครื่องที่เข้าถึง UAT ได้ รัน `npm run verify:production` โดยกำหนด `BAAI_PUBLIC_ORIGIN`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`
6. ตั้งผู้ดูแลคนแรก (หัวข้อถัดไป) แล้วทำรายการตรวจรับ UAT

## ผู้ดูแลคนแรกและสมาชิกนำร่อง

1. ผู้ที่จะเป็นผู้ดูแลลงชื่อเข้าใช้ (ต้องมีในข้อมูลพนักงาน SAP) จะเห็น “ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI” พร้อมรหัสบัญชี `entra:<tenant>:<object id>`
2. ใส่รหัสนั้นใน `BAAI_BOOTSTRAP_ADMIN_SUBJECT` แล้ว restart
3. ผู้ดูแลกด “ลองอีกครั้ง” → “ตั้งค่าบัญชีผู้ดูแล” → ใส่ชื่อ
4. **ลบ `BAAI_BOOTSTRAP_ADMIN_SUBJECT`** แล้ว restart
5. **ทางลัดด้วยรายชื่อ (ทำครั้งเดียวก่อนเปิดใช้):** เตรียมไฟล์ JSON `[{"employeeId":"ZG…","name":"…","role":"member|lead|admin"}]` แล้วรัน `node scripts/load-roster.mjs roster.json` ด้วยตัวแปรฐานข้อมูลเดียวกับ `scripts/migrate.mjs` (ต้องรัน migration 017 ก่อน) เมื่อพนักงานแต่ละคนลงชื่อเข้าใช้ครั้งแรก ระบบสร้างสมาชิกตามบทบาทในไฟล์ให้ครั้งเดียว โดยจับคู่ด้วยรหัสพนักงานที่ SAP Sync Hub ตอบตามอีเมลที่ Entra ยืนยัน (ไม่ใช้ชื่อหรืออีเมลที่เบราว์เซอร์ส่งมา) ผู้ดูแลคนแรกยังตั้งได้ทั้งทางนี้หรือ `BAAI_BOOTSTRAP_ADMIN_SUBJECT` ไฟล์รายชื่อเป็นข้อมูลส่วนบุคคล ห้ามใส่ใน repo สาธารณะ
   ถ้าไม่ใช้ไฟล์: สมาชิกนำร่องลงชื่อเข้าใช้หนึ่งครั้ง ส่งรหัสบัญชีให้ผู้ดูแล ผู้ดูแลเพิ่มที่ “Admin Center” → “เพิ่มสมาชิก” เลือกบทบาทและ “เปิดใช้งาน”

## ตรวจรับบน UAT (ยังไม่ได้ทำ)

| กรณี | ผลที่ต้องเห็น |
| --- | --- |
| สมาชิกที่เพิ่มแล้ว | เข้าได้ เห็นชื่อ กลุ่ม และเมนูตามบทบาท (สมาชิก หัวหน้าทีม ผู้ดูแล) |
| พนักงานที่ยังไม่เป็นสมาชิก | “ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI” และรหัสบัญชี |
| บัญชีที่ถูกปิดสมาชิก | “สิทธิ์เข้าใช้ทีม BAAI ของคุณถูกปิดแล้ว” แท็บที่เปิดค้างต้องใช้ต่อไม่ได้ |
| ไม่มีใน SAP หรือพ้นสภาพ | “ไม่พบข้อมูลพนักงาน กรุณาติดต่อ HR” (ระบบจำผล SAP 1 ชั่วโมง) |
| SAP Sync Hub ติดต่อไม่ได้ | “เชื่อมต่อระบบข้อมูลพนักงานไม่ได้” และปุ่มลองใหม่ |
| บัญชีนอก tenant / ไม่ได้ assign | Entra ปฏิเสธ หรือ Hub กลับหน้าเข้าสู่ระบบ |
| บันทึกจริง | อัปเดต CTC, ผล POC และโปรไฟล์ ยังอยู่หลังโหลดใหม่และหลัง restart |
| เพิ่มรายการข้ามหน้า | ไซต์และรอบที่เพิ่ม ปรากฏตรงกันใน CTC, ปฏิทิน และ “งานของฉัน” ของผู้รับผิดชอบ |
| สิทธิ์ข้ามบทบาท | สมาชิกเปิด Admin Center ไม่ได้ หัวหน้าทีมจัดการเนื้อหาได้แต่เพิ่มสมาชิกหรือส่งออกไม่ได้ ผู้ดูแลทำได้ครบ |
| มือถือจริง | ทัวร์ “สอนฉันทำ” ใช้ได้บน iOS Safari และ Android Chrome |

## สำรอง กู้คืน และย้อนรุ่น

| เรื่อง | วิธี | ผู้รับผิดชอบ |
| --- | --- | --- |
| สำรอง | เปิด automated backup และ point-in-time restore ของ Azure Database for PostgreSQL กำหนดระยะเก็บ จดเวลาก่อนรัน migration ทุกครั้ง ไฟล์แนบ (ถ้าเปิด) อยู่ในฐานเดียวกัน | DevSecOps |
| กู้คืน | หยุดแอป → กู้ไป server หรือฐานใหม่ → ตรวจจำนวนแถว → ชี้ `DATABASE_URL` ของแอปไปฐานใหม่ → health → ลงชื่อเข้าใช้ | DevSecOps ทำ, เจ้าของข้อมูลอนุมัติจุดกู้ |
| ย้อนรุ่นแอป | วิธีย้อน migration อยู่ใน [คู่มือปฏิบัติการ](operations.md) รอบ UAT แรกยังไม่มีรุ่นก่อนหน้าบนระบบ ถ้าพบปัญหาให้หยุดแอปหรือปิดการเข้าถึง รอบถัดไปให้จด image digest ก่อนเปลี่ยนแล้วกลับไป image เดิม | DevSecOps |

ลำดับตอนเกิดปัญหา: ผู้พบแจ้งผ่านช่องทางใน Hub → ผู้รับแจ้งเก็บเวลา หน้า อาการ และรหัสคำขอ → DevSecOps ค้น log และตัดสินใจหยุด/ย้อน → Team Lead แจ้งทีม → บันทึกผลใน `PROJECT_STATUS.md`

## Log และการแจ้งปัญหา

- แอปเขียน JSON หนึ่งบรรทัดต่อเหตุการณ์ทาง stdout (รายการรหัสใน [คู่มือบันทึก](admin-logs.md)) และอีกหนึ่งบรรทัดเมื่อคำขอตอบ 5xx: `time, request_id, method, path, status, error` **ไม่มี query, body, cookie, token หรือชื่อคน**
- ทุก response มี header `x-request-id` หน้า “แจ้งปัญหา” ใส่รหัสคำขอที่ล้มเหลวล่าสุดให้ผู้ใช้คัดลอก
- ถ้าเปิด access log ของแพลตฟอร์ม ให้ตัด query string และ cookie ออก

## ไฟล์แนบ (ปิดเป็นค่าเริ่มต้น)

เมื่อ `BAAI_FILE_UPLOADS=on`: ชนิด PDF, PNG, JPG, WEBP, DOCX, XLSX, PPTX, CSV, TXT · ตรวจนามสกุลคู่กับ byte ต้นไฟล์ · 5 MB ต่อไฟล์ · 100 MB ต่อคน · เก็บในฐาน PostgreSQL · เปิดหรือดาวน์โหลดได้ตามสิทธิ์ของรายการที่แนบ · ไฟล์ที่ไม่มีรายการใช้ถูกลบเมื่อเจ้าของอัปโหลดครั้งถัดไปหลัง 7 วัน

**ที่ยังไม่มี:** สแกนมัลแวร์ การตรวจเนื้อในไฟล์ Office (ตรวจแค่ว่าเป็น ZIP จึงไม่กันมาโคร) และการแยกเก็บนอกฐาน IT Security ต้องเลือกวิธีก่อนเปิด เช่น สแกนที่ gateway หรือย้ายไป storage ที่มีการสแกน (ต้องพัฒนาเพิ่ม)
เมื่อปิด หน้าเว็บบอกว่า “ยังไม่ได้เปิดใช้การอัปโหลดไฟล์” และให้ใช้ลิงก์ SharePoint

## สิ่งที่บันเดิล

- ฟอนต์: ไม่มีไฟล์ฟอนต์ ใช้ฟอนต์ไทยของเครื่องผู้ใช้ (FC Rainbow ถูกถอดเพราะระบุ Non-commercial)
- ภาพ: มาสคอต ไอคอน และภาพพื้นหลังมาจากชุดไฟล์ที่เจ้าของงานให้มา **ชุดไฟล์ไม่มีข้อความอนุญาตหรือสัญญาสิทธิ์** ต้องให้เจ้าของงานยืนยันก่อนใช้จริง
- โค้ดของโหมดทดลองและ Google อยู่ในซอร์สสำหรับพัฒนา (`worker/core/modes-dev.js`, `ui/core/modes-dev.js`) แต่**ไม่อยู่ใน artifact ที่ deploy** และ server รับเฉพาะ `entra` ตัด header ตัวตนจาก client (มีเทสต์ใน `tests/uat-artifact.test.mjs`, `tests/server.test.mjs`, `tests/uat.test.mjs`) ที่มาของข้อมูลแต่ละหน้าอยู่ใน [uat-data-sources.md](uat-data-sources.md)

## ที่ซ้อมแล้วบนเครื่อง (4 ธ.ค. 2569)

Docker 28.4.0, image `linux/amd64`, PostgreSQL 18 ชั่วคราวบน `127.0.0.1` ด้วยบัญชี `baai_migrator`/`baai_app` (ไม่ใช้รหัสผ่านและไม่ใช้ TLS):
migration `001`–`007` บนฐานว่างและรันซ้ำ (ได้ทีม 1 แถว ไม่มีสมาชิก ไซต์ หรือโพสต์) · image ไม่มีเทสต์ ซอร์สหน้าเว็บ หรือ seed ตัวตรวจ artifact ใน image ผ่าน · แอปเริ่มได้ health 200, `/api/state` 401 แม้ส่ง header ตัวตนทดลอง, `/__demo` และหน้า demo 404, `/auth/login` พาไป Entra ด้วย callback ถูกรูปแบบ · `BAAI_AUTH_MODE=sites` หรือ `google` แอปไม่ยอมเริ่ม และ `LOCAL_DEMO=true` ไม่มีผล · migration ปฏิเสธฐานที่มีบัญชีทดลอง
การสำรองและกู้คืน (`pg_dump`/`pg_restore`) ซ้อมไว้กับรุ่นก่อน (migration `001`–`004`) **ยังไม่ได้ซ้อมซ้ำกับรุ่นนี้**
**ยังไม่ได้ซ้อม:** TLS กับ Azure, point-in-time restore, การย้อน image บนระบบจริง, การย้อน migration 004
