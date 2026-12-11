# BAAI Team Hub

เว็บภายในสำหรับทีม BAAI ของ ZyGen ใช้แชร์ Insight, Research, POC และ AAR ค้นบทเรียน ดูปฏิทินงาน CTC/NDP/ทักษะ ขอและตอบคำขอความช่วยเหลือ และสะสมแต้มกับ Badge จากกิจกรรมที่ตรวจได้ รุ่นนี้เข้าสู่ระบบด้วย **Microsoft Entra เท่านั้น** และตรวจสถานะพนักงานกับ **ZG SAP Sync Hub** ไม่มีโหมดทดลอง บัญชีสมมติ ล็อกอิน Google หรือข้อมูลตัวอย่าง

> **สถานะ:** build, ตัวตรวจ artifact และเทสต์ผ่านบนเครื่องพัฒนาและ Docker (PostgreSQL 18) **ยังไม่ได้ deploy และยังไม่ได้ทดสอบกับ Entra, SAP Sync Hub หรือ Azure จริง** ขั้นตอนและค่าตั้งด้านล่างจึงเป็นแผนที่ต้องยืนยันตอน UAT ส่วนที่ยังไม่เคยซ้อมจริงระบุไว้ท้ายเอกสาร

## สถาปัตยกรรมโดยย่อ

```
ผู้ใช้ ──HTTPS──> Azure App Service (container) / Container Apps
                    └─ node server.mjs (พอร์ต 8080)
                         ├─ Microsoft Entra ID  (Authorization Code + PKCE)
                         ├─ ZG SAP Sync Hub     (GET /api/v1/employees, header x-api-key)
                         └─ Azure Database for PostgreSQL 18 (TLS, ตรวจใบรับรองเสมอ)
```

- แอปเป็น Node.js 24 (TypeScript + React ที่ build เป็นไฟล์เดียว) ไม่มี state ในเครื่อง เซสชันเป็นคุกกี้เข้ารหัสด้วย `BAAI_SESSION_SECRET` จึงรันหลาย instance ได้ ตัวจำกัดจำนวนการเขียนและ cache ผล SAP (1 ชั่วโมง) นับแยกต่อ instance
- TLS จบที่แพลตฟอร์ม แอปใช้ `BAAI_PUBLIC_ORIGIN` เป็น origin เสมอ ไม่เชื่อ Host header
- แอปไม่รัน migration เอง ต้องรัน `node scripts/migrate.mjs` แยกด้วยบัญชี `baai_migrator` ก่อนเปิดรุ่นใหม่ทุกครั้ง ถ้ายังไม่รัน `GET /api/health` ตอบ `503`
- log ออกทาง stdout เป็น JSON หนึ่งบรรทัดต่อเหตุการณ์ ไม่มี query, body, cookie, token หรือชื่อคน ทุก response มี `x-request-id`

## สิ่งที่ DevSecOps ต้องเตรียม

| # | สิ่งที่ต้องได้ | จากใคร |
| --- | --- | --- |
| 1 | Hostname HTTPS ของสภาพแวดล้อมนั้น (UAT, production แยกกัน) | IT |
| 2 | Azure: Resource Group, Container Registry, App Service Plan (Linux) หรือ Container Apps, PostgreSQL Flexible Server **18**, Key Vault | IT / DevSecOps |
| 3 | Entra app registration แบบ **Single tenant**: Redirect URI ชนิด **Web** `https://<hostname>/auth/callback`, client secret, การ assign กลุ่มนำร่อง, Conditional Access | IT |
| 4 | คีย์ ZG SAP Sync Hub scope `employee:basic` (ออกแยกต่อสภาพแวดล้อม) | เจ้าของ SAP Sync Hub |
| 5 | รหัสบัญชี Entra (`entra:<tenant id>:<object id>`) ของผู้ดูแลคนแรก | Team Lead |
| 6 | ช่องทางรับแจ้งปัญหา, ระบบเก็บ log ที่อนุมัติ, นโยบายสแกนไฟล์ก่อนเปิดอัปโหลด | Team Lead / IT Security |

## ค่าตั้ง (App Settings / Key Vault)

ชื่อทั้งหมดอยู่ใน `app/deploy.env.example` **ห้ามใส่ค่าจริงในไฟล์นี้ ในแชต หรือใน git** ค่าที่เป็นความลับ (🔒) ให้เก็บใน Key Vault และอ้างจาก App Settings ด้วย Key Vault reference

| ตัวแปร | จำเป็น | ค่า |
| --- | --- | --- |
| `DATABASE_URL` 🔒 | ใช่ | `postgres://baai_app:<รหัส>@<server>.postgres.database.azure.com:5432/<ฐาน>?sslmode=require` ต่อท้ายได้เฉพาะ `sslmode`, `application_name`, `connect_timeout` ตัวอื่นทำให้แอปไม่เริ่ม |
| `BAAI_PUBLIC_ORIGIN` | ใช่ | HTTPS origin ไม่มี path ต้องตรงกับ Redirect URI ใน Entra (`<origin>/auth/callback`) |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` | ใช่ | UUID จากหน้า Overview ของ app registration |
| `ENTRA_CLIENT_SECRET` 🔒 | ใช่ | client secret จาก app registration กำหนดวันหมดอายุและตั้งเตือนต่ออายุ |
| `BAAI_SESSION_SECRET` 🔒 | ใช่ | สุ่ม 32 bytes แบบ base64url (43 ตัวอักษร) แยกตามสภาพแวดล้อม เปลี่ยนแล้วทุกคนถูกออกจากระบบ สร้างด้วย `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"` |
| `ZG_HUB_API_KEY` 🔒 | ใช่ | คีย์ SAP Sync Hub scope `employee:basic` ถ้าไม่มี ไม่มีใครลงชื่อเข้าใช้ได้ |
| `ZG_HUB_ORIGIN` | UAT: ใช่ | https origin ของ SAP Sync Hub ว่าง = hub production ถ้า `BAAI_ENVIRONMENT` มีคำว่า UAT ตัวตรวจบังคับให้ตั้ง |
| `ZG_HUB_CM_ENABLED` | ไม่ | `false` สำหรับนำร่อง |
| `BAAI_BOOTSTRAP_ADMIN_SUBJECT` | ชั่วคราว | รหัส Entra ของผู้ดูแลคนแรก **ลบทันทีหลังตั้งผู้ดูแลสำเร็จ** |
| `TEAM_SLUG` | ไม่ | ค่าเริ่มต้น `baai` |
| `BAAI_ENVIRONMENT` | แนะนำ | ชื่อที่แสดงในหน้าสถานะระบบ เช่น `UAT`, `PRD` |
| `BAAI_SUPPORT_CONTACT` | แนะนำ | ช่องทางแจ้งปัญหา ไม่เกิน 200 ตัวอักษร ห้ามใส่ความลับ |
| `BAAI_FILE_UPLOADS` | ไม่ | `off` (ค่าเริ่มต้น) เปิดเป็น `on` หลัง IT Security ตกลงวิธีสแกนและเก็บไฟล์ |
| `BAAI_LOG_DESTINATION`, `BAAI_LOG_RETENTION_DAYS`, `BAAI_LOG_VIEWER_SUBJECTS` | ไม่ | ปลายทาง log, อายุเก็บเหตุการณ์ (ค่าเริ่มต้น 30 วัน), ผู้ดูรายละเอียดเหตุการณ์ ดู `app/docs/admin-logs.md` |
| `BAAI_LEGACY_PAGES` | ไม่ | ว่างในใช้งานปกติ ใส่ชื่อหน้าเพื่อกลับไปหน้าเดิมโดยไม่ต้อง build ใหม่ (ต้อง restart) รายชื่ออยู่ใน `deploy.env.example` |
| `BAAI_WRITE_LIMIT_PER_MINUTE` | ไม่ | ค่าเริ่มต้น 60 ต่อคนต่อ instance |
| `PORT` | ไม่ | ค่าเริ่มต้น 8080 |
| `BAAI_AUTH_MODE` | ไม่ | ว่างหรือ `entra` เท่านั้น ค่าอื่นทำให้แอปไม่เริ่ม |

ห้ามตั้ง `BAAI_DB_INSECURE_LOCAL` บน Azure (ปิด TLS ได้เฉพาะฐานบนเครื่องเดียวกัน)

## ลำดับ Deploy (Azure App Service แบบ container)

### 1. Build และตรวจ image

```sh
cd app
npm ci
npm run build   # ตรวจ type, สร้าง dist-uat/, ตรวจว่าไม่มีโค้ดพัฒนาหรือหน้า demo หลงอยู่ (25 จุด)
npm test
docker build --platform linux/amd64 -t <registry>.azurecr.io/baai-team-hub:<รุ่น> .
docker push <registry>.azurecr.io/baai-team-hub:<รุ่น>
```

Dockerfile สร้างด้วย `npm run build:uat` ภายใน image และล้มถ้ามีโค้ดพัฒนาเหลืออยู่ image มีเฉพาะ `dist/`, `db/`, `server.mjs`, `scripts/migrate.mjs` และ dependency ที่ใช้รัน ผู้ใช้ `node` พอร์ต 8080 ให้ใช้ tag ที่ระบุรุ่นเสมอและจด image digest ไว้ใช้ย้อนรุ่น

### 2. ฐานข้อมูล

1. สร้างฐานใหม่ที่ว่างบน PostgreSQL Flexible Server 18 จำกัดการเข้าถึงด้วย private access หรือ firewall เปิด automated backup และ point-in-time restore
2. สร้างสองบัญชี: `baai_migrator` (สร้างตารางได้) สำหรับ migration และ `baai_app` (อ่านเขียนแถวเท่านั้น) สำหรับแอป แล้วให้สิทธิ์ในฐานนั้น

   ```sql
   GRANT USAGE, CREATE ON SCHEMA public TO baai_migrator;
   GRANT USAGE ON SCHEMA public TO baai_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE baai_migrator IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO baai_app;
   ```

   บน Azure ผู้ดูแลอาจต้องเป็นสมาชิกของ `baai_migrator` ก่อนรันคำสั่งสุดท้ายได้ (ยังไม่ได้ตรวจบน Azure)
3. รัน migration จาก image รุ่นเดียวกับที่จะเปิดใช้ ด้วย `DATABASE_URL` ของ `baai_migrator`

   ```sh
   docker run --rm -e DATABASE_URL="<migrator url>" <image> node scripts/migrate.mjs
   ```

   ฐานว่างต้องขึ้น `Applied: 001_schema.sql … 015_achievements.sql` รันซ้ำขึ้น `Database is up to date` ฐานที่เคยมีบัญชีทดลอง (`demo-…`) จะถูกปฏิเสธ **สำรองฐานและจดเวลาก่อนรันทุกครั้ง** ห้ามรัน migration จาก image เก่ากับฐานที่ใหม่กว่า

### 3. App Service

- Web App for Containers (Linux) ดึง image จาก ACR ด้วย managed identity (role `AcrPull`)
- App Settings: ตามตารางด้านบน และ `WEBSITES_PORT=8080` ค่าลับใช้ Key Vault reference (`@Microsoft.KeyVault(SecretUri=…)`) พร้อมให้ managed identity อ่าน secret
- **HTTPS Only** เปิด, minimum TLS 1.2, ปิด FTP/FTPS, เปิด Always On
- Health check path: `/api/health` (200 `{"ok":true}` เมื่อต่อฐานได้และ migration ครบ, 503 เมื่อไม่พร้อม ไม่ได้ตรวจ Entra หรือ SAP)
- ส่ง log ของ container (stdout) ไปที่ Log Analytics หรือระบบที่อนุมัติ ถ้าเปิด access log ให้ตัด query string และ cookie ออก
- แนะนำวาง Azure Front Door หรือ WAF หน้าแอป เพราะแอปจำกัดความถี่เฉพาะคำสั่งเขียนของผู้ที่ลงชื่อเข้าใช้แล้ว
- อย่าวาง PgBouncer แบบ transaction pooling คั่นฐานโดยไม่ทดสอบ (`app/docs/backend-performance.md`)

Azure Container Apps ใช้ค่าตั้งชุดเดียวกัน: target port 8080, probe `/api/health`, secret ผ่าน Key Vault

### 4. ตรวจหลังเปิด

```sh
cd app
BAAI_PUBLIC_ORIGIN=https://<hostname> ENTRA_TENANT_ID=<uuid> ENTRA_CLIENT_ID=<uuid> npm run verify:production
```

ตัวตรวจใช้ GET ตรวจ tenant, การปฏิเสธคำขอที่ไม่มี session และการส่งต่อ `/auth/login` ไป Entra ด้วย PKCE ยังไม่ยืนยัน client secret, ฐานข้อมูล หรือสิทธิ์ผู้ใช้จริง ถ้าต้องการตรวจ SAP ให้ตั้ง `ZG_HUB_VERIFY_EMPLOYEE_ID` และส่ง `ZG_HUB_API_KEY` จาก secret store เข้า environment ของคำสั่ง

### 5. ผู้ดูแลคนแรกและสมาชิก

1. ผู้ที่จะเป็นผู้ดูแลลงชื่อเข้าใช้ (ต้องมีใน SAP และ active) จะเห็น “ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI” พร้อมรหัส `entra:<tenant>:<object id>`
2. ตรวจรหัสกับบัญชีที่อนุมัติ ใส่ใน `BAAI_BOOTSTRAP_ADMIN_SUBJECT` แล้ว restart
3. ผู้ดูแลกด “ลองอีกครั้ง” → “ตั้งค่าบัญชีผู้ดูแล” → ใส่ชื่อ
4. **ลบ `BAAI_BOOTSTRAP_ADMIN_SUBJECT` แล้ว restart**
5. สมาชิกลงชื่อเข้าใช้หนึ่งครั้ง ส่งรหัสบัญชีให้ผู้ดูแล แล้วผู้ดูแลเพิ่มที่ Admin Center → เพิ่มสมาชิก

ระบบระบุสมาชิกด้วยรหัส Entra ไม่ใช่อีเมล จึงนำเข้ารายชื่อล่วงหน้าจาก SAP อย่างเดียวไม่ได้ รายชื่อ SAP ใช้ตรวจว่าเป็นพนักงาน active เท่านั้น

## ย้อนรุ่นและกู้คืน

- **ย้อนแอป:** ชี้ App Service ไป image digest ก่อนหน้า ย้อนเฉพาะ image ได้เมื่อฐานเข้ากันได้ วิธีย้อนแต่ละ migration (ข้อมูลที่จะหาย) อยู่ใน `app/docs/operations.md` ต้องสำรองและให้เจ้าของข้อมูลอนุมัติก่อน
- **ปัญหาเฉพาะหน้า React:** ตั้ง `BAAI_LEGACY_PAGES=<ชื่อหน้า>` แล้ว restart ไม่ต้อง build ใหม่ (`app/docs/stack-migration.md`)
- **กู้ฐาน:** หยุดแอป → point-in-time restore เป็น server ใหม่ → ตรวจจำนวนแถว → เปลี่ยน `DATABASE_URL` → ตรวจ health → ลงชื่อเข้าใช้
- ลำดับตอนเกิดเหตุ: ผู้พบแจ้งผ่านหน้า “แจ้งปัญหา” (มีรหัสคำขอ) → DevSecOps ค้น log ด้วย `x-request-id` → ตัดสินใจหยุดหรือย้อน → Team Lead แจ้งทีม

## ข้อควรระวังด้านความปลอดภัย

- เซิร์ฟเวอร์รับเฉพาะโหมด Entra และตัด header ตัวตนจาก client ทุกครั้ง ไม่มีบัญชีทดลองหรือทางเข้า developer ใน artifact (ตรวจโดย `scripts/check-uat-artifact.mjs` ทุก build)
- คุกกี้เซสชันอายุสูงสุด 4 ชั่วโมง ตรวจ tenant, nonce และ PKCE ทุกครั้ง การเขียนข้อมูลตรวจสถานะสมาชิกและบทบาทซ้ำในคำสั่งฐานข้อมูล
- ใช้บัญชีฐานข้อมูลแยกสำหรับ migration และแอป หมุนคีย์ SAP, client secret และ session secret ตามรอบที่บริษัทกำหนด
- ถ้ารหัสลับหลุดในแชตหรือที่ใดก็ตาม ให้ขอออกใหม่ ไม่ใช้ซ้ำ
- ไฟล์แนบปิดเป็นค่าเริ่มต้น ยังไม่มีการสแกนมัลแวร์ ต้องตกลงกับ IT Security ก่อนเปิด
- ภาพมาสคอต ไอคอน และพื้นหลังที่บันเดิลยังไม่มีเอกสารสิทธิ์ ต้องให้เจ้าของงานยืนยันก่อนใช้จริง

## สิ่งที่ยังไม่เคยซ้อมหรือทดสอบ

Entra จริง, SAP Sync Hub จริง, TLS กับ Azure PostgreSQL, การเป็นสมาชิก `baai_migrator` บน Azure, point-in-time restore, การย้อน image และ migration บนระบบจริง, การสำรอง/กู้คืนกับ migration 005–015, Safari และมือถือจริง ผู้ตรวจรับ UAT ควรบันทึกผลตามตารางใน `app/docs/deploy-uat.md`

## เอกสาร

- [ตั้งค่า รัน และทดสอบแอป](app/README.md)
- [คู่มือ Deploy รุ่น UAT สำหรับ DevSecOps](app/docs/deploy-uat.md) · [ชื่อตัวแปรทั้งหมด](app/deploy.env.example)
- [คู่มือปฏิบัติการ staging, production และ rollback](app/docs/operations.md)
- [บันทึกและเหตุการณ์ของ Admin](app/docs/admin-logs.md) · [Admin Center](app/docs/admin-center.md)
- [ระบบแต้มสะสม](app/docs/achievements.md)
- [สถานะโปรเจกต์](app/docs/PROJECT_STATUS.md)
