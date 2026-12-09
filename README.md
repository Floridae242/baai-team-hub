# BAAI Knowledge Hub

เว็บภายในสำหรับทีม BAAI ของ ZyGen ใช้แชร์ Insight, Research, POC และ AAR ค้นบทเรียน เปิดลิงก์ต้นฉบับ และหาคนสอบถาม รุ่นนี้เข้าสู่ระบบด้วย **Microsoft Entra ID เท่านั้น** ไม่มีโหมดทดลอง ข้อมูลสมมติ หรือการเข้าด้วย Google

> **สถานะ:** ตรวจบนเครื่องพัฒนาเท่านั้น (Chrome, PGlite, PostgreSQL 18 ชั่วคราว, Docker) **ยังไม่ได้ deploy และยังไม่ได้ทดสอบกับ Entra, ZG SAP Sync Hub หรือ Azure จริง** อย่านำไปใช้กับข้อมูลหรือสมาชิกจริงจนกว่าจะผ่านรายการตรวจรับใน [docs/deploy-uat.md](app/docs/deploy-uat.md)

**ขอบเขตของรุ่นนี้:** ทางเข้าเป็น Microsoft Entra ID เท่านั้น แต่หลังลงชื่อเข้าใช้ **ระบบครบทุกหน้าและทุกฟีเจอร์เหมือนรุ่นเต็ม** (ทุกเมนู ทุกบทบาท Admin Center ฐานข้อมูล และ API) ตัดออกเฉพาะส่วนที่ใช้ทดลองหรือพัฒนา: โหมดข้อมูลสมมติ (`modes-dev.*`), การเข้าด้วย Google (`google.ts`), หน้าตัวอย่าง `demo-aar.html`, dev server และ seed โค้ดใน `ui/` (ยกเว้นสามไฟล์นั้น), `web/`, `worker/`, `shared/` และ `db/` ตรงกับรุ่นเต็มทุกไฟล์ ระบบเริ่มด้วยฐานว่าง จึงต้องตั้งผู้ดูแลคนแรกและเพิ่มสมาชิกหลังลงชื่อเข้าใช้ ([ข้อ 5](#ผู้ดูแลคนแรก))

README นี้เขียนให้ **DevSecOps** นำไป deploy บน Azure ภาพรวมก่อน แล้วตามด้วยตัวแปร ความลับ ลำดับ deploy การควบคุมความปลอดภัย และสิ่งที่ยังไม่ได้ตรวจ ทุกข้อมาจากโค้ดและเอกสารในที่เก็บนี้

## สารบัญ

1. [ภาพรวมระบบ](#1-ภาพรวมระบบ)
2. [Build และตรวจในเครื่อง](#2-build-และตรวจในเครื่อง)
3. [ตัวแปร environment](#3-ตัวแปร-environment)
4. [ความลับและการสร้างค่า](#4-ความลับและการสร้างค่า)
5. [Entra ID และ ZG SAP Sync Hub](#5-entra-id-และ-zg-sap-sync-hub)
6. [ฐานข้อมูลและ migration](#6-ฐานข้อมูลและ-migration)
7. [ลำดับ deploy บน Azure](#7-ลำดับ-deploy-บน-azure)
8. [การควบคุมความปลอดภัยที่มีในโค้ด](#8-การควบคุมความปลอดภัยที่มีในโค้ด)
9. [Log, health และการเฝ้าระวัง](#9-log-health-และการเฝ้าระวัง)
10. [ย้อนรุ่น สำรอง และกู้คืน](#10-ย้อนรุ่น-สำรอง-และกู้คืน)
11. [สิ่งที่ยังไม่ได้ตรวจ และช่องว่างที่รู้](#11-สิ่งที่ยังไม่ได้ตรวจ-และช่องว่างที่รู้)
12. [เอกสารอื่น](#12-เอกสารอื่น)

---

## 1. ภาพรวมระบบ

```text
ผู้ใช้ (เบราว์เซอร์) --HTTPS--> [Azure App Service หรือ Container Apps]
                                   container เดียว: node server.mjs (พอร์ต 8080)
                                     |-- Microsoft Entra ID   (ลงชื่อเข้าใช้ OIDC)
                                     |-- ZG SAP Sync Hub      (ตรวจสถานะพนักงาน อ่านอย่างเดียว)
                                     '-- Azure Database for PostgreSQL 18 (TLS)
```

| หัวข้อ | ค่า |
| --- | --- |
| Runtime | Node.js 24 (`node:24-alpine`), ผู้ใช้ `node`, พอร์ต `8080`, คำสั่ง `node server.mjs` |
| ฐานข้อมูล | PostgreSQL 18, เชื่อมต่อด้วย TLS และตรวจใบรับรองเสมอ |
| ฝั่งหน้าเว็บ | React + TypeScript (Vite) พร้อมหน้าเดิมเป็นทางย้อน (`BAAI_LEGACY_PAGES`) |
| ฝั่งเซิร์ฟเวอร์ | TypeScript ทั้งหมด (`worker/`), `server.mjs` เป็นตัวห่อ HTTP |
| การลงชื่อเข้าใช้ | Entra เท่านั้น (Authorization Code + PKCE, scope `openid profile email`) เซิร์ฟเวอร์ปฏิเสธ `BAAI_AUTH_MODE` อื่นที่ไม่ใช่ `entra` |
| ทีม | ทีมเดียว (BAAI) ไม่มี multi-tenant |
| State ในแอป | ไม่มี: เซสชันอยู่ในคุกกี้เข้ารหัส ข้อมูลอยู่ใน PostgreSQL (cache พนักงานและตัวจำกัดความถี่อยู่ในหน่วยความจำของแต่ละ instance) |

โครงโค้ดสำคัญ (ทำงานจากโฟลเดอร์ `app/`):

| ที่อยู่ | หน้าที่ |
| --- | --- |
| `server.mjs` | HTTP server, ตรวจค่าตั้งตอนเริ่ม, บีบอัด, จำกัดการเขียน, health |
| `worker/` | ตรรกะฝั่งเซิร์ฟเวอร์ (routes, auth, ความรู้, AAR, admin, logs) |
| `web/`, `ui/` | หน้าเว็บ React และหน้าเดิม |
| `db/migrations/` | SQL migration `001`–`010` |
| `scripts/migrate.mjs` | ตัวรัน migration |
| `scripts/verify-production.mjs` | ตรวจค่าตั้งและปลายทางก่อนเปิดใช้ |
| `scripts/check-uat-artifact.mjs` | ตรวจว่า artifact ไม่มีโค้ดโหมดทดลองหลงอยู่ |
| `Dockerfile`, `deploy.env.example` | image และรายชื่อตัวแปร |

## 2. Build และตรวจในเครื่อง

ต้องใช้ Node.js 24 ขึ้นไป ไม่ต้องใช้ความลับใด ๆ

```sh
cd app
npm ci
npm run build   # ตรวจ type, สร้าง dist-uat/, แล้วรันตัวตรวจว่าไม่มีโค้ดโหมดทดลอง (23 จุด)
npm test        # ชุดทดสอบของรุ่นนี้ (adapter/migration, guide, production, font, background)
```

Image:

```sh
docker build --platform linux/amd64 -t <registry>/baai-team-hub:<รุ่น> app
```

- build ล้มเหลวถ้า artifact ยังมีหน้า เส้นทาง หรือทางเข้าของโหมดทดลอง
- image มีเฉพาะ `dist/`, `db/`, `server.mjs`, `scripts/migrate.mjs` และ dependency ที่ใช้รัน (`npm ci --omit=dev`)
- ตรวจ image ซ้ำ: `docker run --rm -v "$PWD/app/scripts/check-uat-artifact.mjs:/tmp/check.mjs:ro" <image> node /tmp/check.mjs dist/server/index.js`

## 3. ตัวแปร environment

ชื่อทั้งหมดอยู่ใน `app/deploy.env.example` ตั้งใน App Settings หรืออ้างจาก Key Vault **อย่าใส่ค่าจริงในไฟล์ แชต หรือ source control** คอลัมน์ “ความลับ” หมายถึงต้องส่งผ่านช่องทางที่บริษัทอนุมัติเท่านั้น

### จำเป็นต่อการเริ่มและลงชื่อเข้าใช้

| ตัวแปร | ความลับ | รูปแบบและความหมาย |
| --- | :---: | --- |
| `DATABASE_URL` | ใช่ | `postgres://<ผู้ใช้>:<รหัสผ่าน>@<server>.postgres.database.azure.com:5432/<ฐาน>` ต่อท้าย URL ได้เฉพาะ `sslmode`, `application_name`, `connect_timeout` ตัวอื่นทำให้ server ไม่เริ่ม แอปใช้บัญชี `baai_app` (อ่านเขียนแถว) ส่วน migration ใช้ `baai_migrator` (สร้างตารางได้) |
| `BAAI_PUBLIC_ORIGIN` | ไม่ | HTTPS origin ที่ IT ยืนยัน ไม่มี path เช่น `https://<โดเมน>` (ยอม `http://localhost` เฉพาะตรวจในเครื่อง) แอปใช้ค่านี้เป็น origin เสมอ ไม่เชื่อ Host header Redirect URI ใน Entra ต้องเป็นค่านี้ตามด้วย `/auth/callback` |
| `ENTRA_TENANT_ID` | ไม่ | UUID ของ tenant (single tenant) |
| `ENTRA_CLIENT_ID` | ไม่ | UUID ของ App registration |
| `ENTRA_CLIENT_SECRET` | ใช่ | client secret ของ App registration |
| `BAAI_SESSION_SECRET` | ใช่ | สุ่ม 32 bytes เป็น base64url 43 ตัวอักษร (`[A-Za-z0-9_-]{43}`) ต่างกันทุกสภาพแวดล้อม เปลี่ยนค่าแล้วทุกคนถูกออกจากระบบ |
| `ZG_HUB_API_KEY` | ใช่ | คีย์ ZG SAP Sync Hub scope `employee:basic` ถ้าไม่มี ไม่มีใครลงชื่อเข้าใช้ได้ |

### ไม่บังคับ

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
| --- | --- | --- |
| `BAAI_AUTH_MODE` | `entra` | ว่างหรือ `entra` เท่านั้น ค่าอื่นทำให้ server ไม่เริ่ม |
| `ZG_HUB_ORIGIN` | hub production ที่ฝังในโค้ด | https origin ของ SAP Sync Hub ไม่มี path ตั้งเมื่อ UAT มี hub แยก (ดู [ข้อ 5](#5-entra-id-และ-zg-sap-sync-hub)) |
| `ZG_HUB_CM_ENABLED` | ไม่เปิด | `true` เฉพาะเมื่อคีย์ครอบคลุมสถิติ CM ด้วย มิฉะนั้นตั้ง `false` |
| `ZG_HUB_VERIFY_EMPLOYEE_ID` | ไม่ตั้ง | ใช้กับ `npm run verify:production` เท่านั้น: รหัสพนักงานทดสอบเพื่อตรวจ SAP จริง (`[A-Za-z0-9-]{1,64}`) |
| `BAAI_BOOTSTRAP_ADMIN_SUBJECT` | ไม่ตั้ง | ใช้เฉพาะตอนทีมยังไม่มีผู้ดูแล: `entra:<tenant id>:<object id>` **ลบหลังตั้งผู้ดูแลสำเร็จ** |
| `TEAM_SLUG` | `baai` | ทีมที่ deployment นี้แสดง |
| `BAAI_SUPPORT_CONTACT` | ว่าง | ช่องทางรับแจ้งปัญหา แสดงในหน้าปฏิเสธและหน้ารายงาน ไม่เกิน 200 ตัวอักษร ห้ามมีความลับ |
| `BAAI_ENVIRONMENT` | `unspecified` | ชื่อที่แสดงในหน้าสถานะ Admin และติดทุกบรรทัด log เช่น `UAT`, `PRD` ไม่เกิน 40 ตัวอักษร ถ้ามีคำว่า UAT ตัวตรวจบังคับให้ตั้ง `ZG_HUB_ORIGIN` |
| `BAAI_FILE_UPLOADS` | `off` | `on` หรือ `off` เปิดหลัง IT Security ตกลงวิธีสแกนและเก็บไฟล์ ([ข้อ 11](#11-สิ่งที่ยังไม่ได้ตรวจ-และช่องว่างที่รู้)) |
| `BAAI_LOG_DESTINATION` | ว่าง | ชื่อระบบ log ที่บริษัทอนุมัติ (แสดงในหน้า Admin เท่านั้น แอปตรวจปลายทางไม่ได้) |
| `BAAI_LOG_RETENTION_DAYS` | `30` | จำนวนวันที่เก็บเหตุการณ์ทางเทคนิคในฐาน (1–3650) ประวัติ audit และบันทึกผู้ดูแลไม่ถูกลบ |
| `BAAI_LOG_VIEWER_SUBJECTS` | ว่าง | รหัสบัญชีผู้ดูแล (คั่น comma) ที่ดูรายละเอียดเหตุการณ์ของเซิร์ฟเวอร์ได้ |
| `BAAI_LEGACY_PAGES` | ว่าง | ชื่อหน้า React ที่ต้องการกลับไปใช้หน้าเดิม คั่น comma (เช่น `calendar,knowledge`) มีผลหลัง restart ไม่ต้อง build ใหม่ รายชื่อหน้าอยู่ใน `deploy.env.example` |
| `BAAI_WRITE_LIMIT_PER_MINUTE` | `60` | จำนวนคำสั่งเขียนต่อคนต่อนาที เกินแล้วตอบ `429` ต้องเป็นจำนวนเต็มมากกว่า 0 |
| `PORT` | `8080` | พอร์ตใน container (App Service แบบ container ตั้ง `WEBSITES_PORT=8080`) |

### ห้ามตั้งบน Azure

| ตัวแปร | เหตุผล |
| --- | --- |
| `BAAI_DB_INSECURE_LOCAL` | ปิด TLS ของฐาน ใช้ได้เฉพาะฐานที่ `localhost`, `127.0.0.1`, `host.docker.internal` มิฉะนั้น server ไม่เริ่ม |

## 4. ความลับและการสร้างค่า

- ความลับมี 4 ตัว: `DATABASE_URL`, `ENTRA_CLIENT_SECRET`, `BAAI_SESSION_SECRET`, `ZG_HUB_API_KEY` เก็บใน Azure Key Vault แล้วอ้างจาก App Settings (Key Vault reference) หรือใช้ secret ของ Container Apps ไม่ฝังใน image
- สร้าง `BAAI_SESSION_SECRET` (ไม่ต้องใช้อินเทอร์เน็ต):

  ```sh
  node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
  ```

- แยกค่าทุกตัวต่อสภาพแวดล้อม (UAT กับ production ต้องไม่ใช้ร่วมกัน) และใช้ client secret ที่มีวันหมดอายุพร้อมตั้งเตือนต่ออายุ
- ใช้คีย์ SAP ที่ออกใหม่เฉพาะระบบนี้ หมุนค่าทันทีถ้าสงสัยว่ารั่ว
- แอปส่งต่อให้โค้ดเฉพาะตัวแปรในรายการข้างต้น (`applicationSettings` ใน `server.mjs`) ตัวแปรอื่นของ process ไม่ถูกส่งต่อ
- ที่เก็บนี้ไม่มีความลับ ไม่มีไฟล์ `.env` จริง ตัวอย่างอยู่ใน `app/deploy.env.example` ซึ่งปล่อยค่าว่าง

## 5. Entra ID และ ZG SAP Sync Hub

### Entra App registration (ให้ IT ทำ)

1. สร้าง App registration แบบ **Single tenant**
2. เพิ่ม Redirect URI ชนิด **Web**: `https://<โดเมนที่อนุมัติ>/auth/callback` (ต้องตรงกับ `BAAI_PUBLIC_ORIGIN` ทุกตัวอักษร)
3. สร้าง client secret เก็บเข้า Key Vault
4. ตั้ง Assignment (Assignment required) และ Conditional Access ตามกลุ่มนำร่อง
5. ระบบตรวจ token, tenant และ nonce ก่อนสร้างเซสชัน ระบุตัวตนด้วยคู่ `tid` + `oid` เป็นรหัสบัญชี `entra:<tenant id>:<object id>`

เซสชัน: คุกกี้เข้ารหัส `Secure; HttpOnly; SameSite=Lax` อายุสูงสุด 4 ชั่วโมง

### ผู้ดูแลคนแรก

1. ผู้ที่จะเป็นผู้ดูแลลงชื่อเข้าใช้ (ต้องเป็นพนักงาน active ใน SAP) จะเห็น “ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI” พร้อมรหัส `entra:<tenant>:<object id>`
2. IT ตรวจรหัสกับบัญชีที่อนุมัติ ใส่ใน `BAAI_BOOTSTRAP_ADMIN_SUBJECT` แล้ว restart
3. ผู้ดูแลกด “ลองอีกครั้ง” → “ตั้งค่าบัญชีผู้ดูแล”
4. **ลบ `BAAI_BOOTSTRAP_ADMIN_SUBJECT`** แล้ว restart ผู้ดูแลเพิ่มสมาชิกที่เหลือใน Admin Center

### ZG SAP Sync Hub (ตรวจสถานะพนักงาน)

ทุกการลงชื่อเข้าใช้ต้องผ่านการตรวจว่าอีเมลของบัญชีเป็นพนักงาน active ใน SAP Sync Hub (อ่านอย่างเดียว)

| เรื่อง | พฤติกรรมที่ยืนยันจากโค้ดและเทสต์ |
| --- | --- |
| การเรียก | `GET <hub>/api/v1/employees` ส่ง header `x-api-key` เท่านั้น ไม่ส่งข้อมูลอื่น |
| การป้องกัน | timeout 8 วินาที, ไม่ตามการ redirect (`redirect: 'error'`), ปลายทางต้องเป็น https origin ไม่มี path |
| คัดรายการ | รับเฉพาะ `isActive === true`, ไม่ใช่สถานะ `R`, ไม่ถูก redact, อีเมลและรหัสพนักงานซ้ำถูกถือว่าใช้ไม่ได้ |
| Cache | ในหน่วยความจำของแต่ละ instance 1 ชั่วโมง |
| เมื่อ hub ล้ม | ผู้ใช้เห็น “เชื่อมต่อระบบข้อมูลพนักงานไม่ได้” (HTTP 503) พร้อมปุ่มลองใหม่ ไม่ใช่ข้อมูลผิด |
| ไม่พบพนักงาน | “ไม่พบข้อมูลพนักงาน กรุณาติดต่อ HR” |
| สถิติ Coach/Mentor | เรียก `GET /api/v1/cm-stats/{employeeId}` เฉพาะเมื่อ `ZG_HUB_CM_ENABLED=true` |
| ที่อยู่ | ค่าเริ่มต้นคือ hub production (ฝังใน `worker/core/hub.ts`) UAT ที่แยกข้อมูลต้องตั้ง `ZG_HUB_ORIGIN` เอง ตัวตรวจ `verify-production.mjs` บังคับเมื่อ `BAAI_ENVIRONMENT` มีคำว่า UAT |

**ยังไม่ได้เรียก hub จริง** (ไม่มีคีย์ในเครื่องพัฒนา) เทสต์ใช้ hub จำลอง สิ่งที่ DevSecOps ต้องยืนยัน: ที่อยู่ hub ของสภาพแวดล้อม, scope ของคีย์ (`employee:basic`, และ `cmstat:read` ถ้าเปิด CM), ว่า egress จาก Azure ไปถึง hub ได้ และเจ้าของ hub อนุมัติให้ระบบนี้อ่านรายชื่อพนักงานทั้งหมด (ระบบดึงทั้งรายการแล้วจับคู่ในแอป)

## 6. ฐานข้อมูลและ migration

- **แอปไม่รัน migration เอง** ถ้ายังไม่ครบ `GET /api/health` ตอบ 503
- รันด้วยบัญชี `baai_migrator` จาก image รุ่นเดียวกับที่จะเปิด: `node scripts/migrate.mjs` (รันซ้ำได้ ขึ้น `Database is up to date`)
- ไม่ใช้ PgBouncer แบบ transaction pooling คั่นโดยไม่ทดสอบ (แอปส่ง `jit=off` และ `statement_timeout` 15 วินาทีตอนเปิดการเชื่อมต่อ ดู [docs/backend-performance.md](app/docs/backend-performance.md))
- migration ปฏิเสธฐานที่มีบัญชีทดลอง `demo-…`

สร้างบัญชีก่อนรัน migration ครั้งแรก (ผู้ดูแลฐานตั้งรหัสผ่านผ่านช่องทางที่อนุมัติ):

```sql
GRANT USAGE, CREATE ON SCHEMA public TO baai_migrator;
GRANT USAGE ON SCHEMA public TO baai_app;
ALTER DEFAULT PRIVILEGES FOR ROLE baai_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO baai_app;
```

บน Azure ผู้ดูแลอาจต้องเป็นสมาชิกของ `baai_migrator` ก่อนรันคำสั่งสุดท้าย (ยังไม่ได้ตรวจ)

| Migration | เนื้อหา |
| --- | --- |
| `001_schema.sql` | ตารางหลัก |
| `002_preferences_files_portfolio.sql` | ค่าที่ชอบ ไฟล์แนบ พอร์ต |
| `003_help_and_scores.sql` | วิธีใช้ คะแนน |
| `004_collaboration.sql` | งานร่วมกัน คำขอช่วยเหลือ |
| `005_admin_center.sql` | Admin Center |
| `006_trash.sql` | ถังขยะ (ตาราง `_all` + view) |
| `007_logs.sql` | บันทึกเหตุการณ์ |
| `008_team_policy.sql` | นโยบายทีม |
| `009_aar_rounds.sql` | **ใหม่:** AAR ร่วมกัน (รอบ ผู้ร่วม การ์ด) |
| `010_applied_reactions.sql` | **ใหม่:** ปุ่ม “นำไปใช้แล้ว” (`knowledge_applied`) |

หลัง migration ตรวจนโยบายทีม: `SELECT slug, members_may_add FROM teams;` ฐานที่เปลี่ยน slug ไว้ก่อนต้องให้ Team Lead ยืนยันก่อนตั้ง `members_may_add=1` วิธีย้อน 009 และ 010 อยู่ใน [docs/operations.md](app/docs/operations.md) (**ย้อน 010 ก่อน 009 เสมอ และย้อนแล้วข้อมูลในตารางนั้นหาย** ซ้อมย้อน 009 บน PGlite แล้ว ซ้อมย้อน 010 ยัง)

## 7. ลำดับ deploy บน Azure

ทรัพยากรที่ต้องมี (ให้ IT/DevSecOps ตัดสินชนิดและขนาด):

- ที่รัน container: Azure App Service (container) **หรือ** Azure Container Apps
- Azure Container Registry สำหรับ image
- Azure Database for PostgreSQL Flexible Server รุ่น 18 พร้อม private access หรือ firewall, automated backup และ point-in-time restore
- Azure Key Vault เก็บความลับตาม [ข้อ 4](#4-ความลับและการสร้างค่า)
- ปลายทางเก็บ log (เช่น Log Analytics) ที่รับ stdout ของ container
- Azure Front Door หรือ WAF หน้าแอป (แนะนำ: แอปจำกัดความถี่เฉพาะการเขียนของผู้ลงชื่อเข้าใช้แล้ว ดู [ข้อ 8](#8-การควบคุมความปลอดภัยที่มีในโค้ด))

ลำดับ:

1. ขอค่าที่ต้องใช้จาก IT และเจ้าของข้อมูล: hostname HTTPS, ค่า Entra (tenant, client, secret, redirect), คีย์ SAP, ที่อยู่ hub ของ UAT, รหัสบัญชีผู้ดูแลคนแรก, ช่องทางรับแจ้งปัญหา, นโยบายไฟล์แนบ (ตารางเต็มอยู่ใน [docs/deploy-uat.md](app/docs/deploy-uat.md))
2. สร้างฐาน**ใหม่ที่ว่าง** แยกจากฐานทดลองทุกฐาน แล้วสร้างบัญชี `baai_migrator`, `baai_app` ตาม [ข้อ 6](#6-ฐานข้อมูลและ-migration)
3. สร้างและ push image: `docker build --platform linux/amd64 …` จดรุ่นและ digest
4. ตั้งตัวแปรตาม [ข้อ 3](#3-ตัวแปร-environment) ใน App Settings / Key Vault
5. รัน migration จาก image เดียวกันด้วย `baai_migrator`: `node scripts/migrate.mjs` ครั้งแรกต้องขึ้น `Applied: 001_schema.sql … 010_applied_reactions.sql`
6. เปิด image เดียวกันเป็นแอปด้วย `baai_app` แล้วตรวจ `GET /api/health` ต้องได้ 200 `{"ok":true}`
7. จากเครื่องที่เข้าถึง UAT ได้ รัน `npm run verify:production` โดยกำหนด `BAAI_PUBLIC_ORIGIN`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` (และ `ZG_HUB_VERIFY_EMPLOYEE_ID` ถ้าต้องการตรวจ SAP จริง)
8. ตั้งผู้ดูแลคนแรกตาม [ข้อ 5](#ผู้ดูแลคนแรก) แล้วลบ `BAAI_BOOTSTRAP_ADMIN_SUBJECT`
9. ทำรายการตรวจรับใน [docs/deploy-uat.md](app/docs/deploy-uat.md) (สมาชิก บัญชีนอก tenant บัญชีไม่อยู่ใน SAP SAP ล่ม บัญชีถูกปิด สิทธิ์ข้ามบทบาท มือถือจริง)
10. ต่อ stdout ของ container เข้าระบบ log และตั้งมอนิเตอร์ `GET /api/health`

## 8. การควบคุมความปลอดภัยที่มีในโค้ด

| ด้าน | สิ่งที่ทำ | หลักฐาน |
| --- | --- | --- |
| ตัวตน | Entra เท่านั้น ตัด header ตัวตนจาก client ไม่เชื่อ Host header | `server.mjs`, `worker/core/auth.ts`, `tests/production.test.mjs` |
| เซสชัน | คุกกี้ `Secure; HttpOnly; SameSite=Lax` เข้ารหัสด้วย `BAAI_SESSION_SECRET` อายุสูงสุด 4 ชั่วโมง | `worker/core/auth.ts` |
| Header | `Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` เป็นค่าเริ่มต้น (ไฟล์ static ที่ผูกกับรุ่น build เก็บยาว) | `worker/index.ts` |
| CSP | ไม่อนุญาต inline style/script: ห้ามเพิ่ม `style=""` ในหน้า ใช้ class | `worker/index.ts` |
| ฐานข้อมูล | TLS + ตรวจใบรับรองเสมอ ห้ามพารามิเตอร์ URL ที่เปลี่ยน TLS/host, บัญชีแยกสำหรับ migration กับแอป | `db/config.mjs` |
| สิทธิ์ | สมาชิก / หัวหน้าทีม / ผู้ดูแล ตรวจฝั่งเซิร์ฟเวอร์ทุกเส้นทาง ผู้เขียนกด “นำไปใช้แล้ว” ของตัวเองไม่ได้ (403) กระดานและไฟล์บนการ์ด AAR เห็นเฉพาะผู้ร่วมรอบ ฉบับร่างและการ์ดไม่ถูกค้น | เทสต์ในรุ่นเต็ม `tests/aar.test.mjs`, `tests/roles.test.mjs` |
| จำกัดความถี่ | คำสั่งเขียนของผู้ลงชื่อเข้าใช้แล้ว ต่อคนต่อนาที (`BAAI_WRITE_LIMIT_PER_MINUTE`) นับแยกแต่ละ instance ในหน่วยความจำ | `server.mjs` |
| ไฟล์แนบ | ปิดเป็นค่าเริ่มต้น เมื่อเปิด: PDF, PNG, JPG, WEBP, DOCX, XLSX, PPTX, CSV, TXT, ตรวจนามสกุลคู่กับ byte ต้นไฟล์, 5 MB ต่อไฟล์, 100 MB ต่อคน, ส่งกลับด้วย CSP รัดกุม | `worker/core/files.ts` |
| Log | JSON หนึ่งบรรทัดต่อเหตุการณ์ ไม่มี query, body, cookie, token หรือชื่อคน ทุก response มี `x-request-id` | `docs/admin-logs.md` |
| Artifact | ตัวตรวจ 23 จุดว่าไม่มีโหมดทดลอง/Google/หน้าตัวอย่าง (build ล้มถ้าพบ) | `scripts/check-uat-artifact.mjs` |

**ที่แอปไม่ทำ (ให้ชั้นหน้าแอปจัดการ):** HSTS, จำกัดความถี่ของการอ่านและหน้าลงชื่อเข้าใช้, จำกัดความถี่ข้าม instance, WAF/DDoS, สแกนมัลแวร์ไฟล์แนบ

## 9. Log, health และการเฝ้าระวัง

- `GET /api/health`: 200 `{"ok":true}` เมื่อต่อฐานได้และ migration ครบ, 503 เมื่อไม่พร้อม (ไม่ตรวจ Entra หรือ SAP)
- stdout: JSON หนึ่งบรรทัดต่อเหตุการณ์ และอีกหนึ่งบรรทัดเมื่อคำขอตอบ 5xx (`time, request_id, method, path, status, error`) ติด `BAAI_ENVIRONMENT` ทุกบรรทัด
- ตั้งการเก็บ stdout ไปยังระบบที่อนุมัติ และกำหนดอายุเก็บที่ปลายทาง ถ้าเปิด access log ของแพลตฟอร์มให้ตัด query string และ cookie
- Admin Center มีหน้าสถานะระบบและบันทึกเหตุการณ์ ดูรายละเอียดเซิร์ฟเวอร์ได้เฉพาะบัญชีใน `BAAI_LOG_VIEWER_SUBJECTS`
- ตัวอย่างเกณฑ์แจ้งเตือน: health ไม่ใช่ 2xx, อัตรา 5xx สูง, 503 จากสาเหตุ `hub` (SAP) พุ่ง, ข้อผิดพลาดการเชื่อมต่อฐาน

## 10. ย้อนรุ่น สำรอง และกู้คืน

| เรื่อง | วิธี |
| --- | --- |
| สำรอง | เปิด automated backup และ PITR ของ PostgreSQL กำหนดระยะเก็บ จดเวลาก่อนรัน migration ทุกครั้ง ไฟล์แนบ (ถ้าเปิด) อยู่ในฐานเดียวกัน |
| ย้อนรุ่นแอป | จด image digest ก่อนเปลี่ยนทุกครั้ง แล้วกลับไป image เดิม **การย้อน image ไม่ย้อนฐานข้อมูล** และห้ามรัน `migrate.mjs` จาก image เก่ากับฐานที่ใหม่กว่า (จะปฏิเสธ) |
| ย้อนหน้า React | ตั้ง `BAAI_LEGACY_PAGES=<ชื่อหน้า>` แล้ว restart ไม่ต้อง build ใหม่ |
| กู้คืน | หยุดแอป → กู้ไป server หรือฐานใหม่ → ตรวจจำนวนแถว → ชี้ `DATABASE_URL` ไปฐานใหม่ → health → ลงชื่อเข้าใช้ |
| ย้อน migration | [docs/operations.md](app/docs/operations.md) (009, 010 มี SQL ย้อนพร้อมคำเตือนข้อมูลหาย) |

## 11. สิ่งที่ยังไม่ได้ตรวจ และช่องว่างที่รู้

**ยังไม่เคยทดสอบ (ทำได้เฉพาะบนระบบจริงที่ได้รับอนุมัติ):**

- การลงชื่อเข้าใช้ Entra จริง (บัญชีใน tenant, นอก tenant, ไม่ได้ assign, Conditional Access)
- ZG SAP Sync Hub จริง (คีย์ scope ที่อนุมัติ, การเข้าถึงจาก Azure, ผลเมื่อ hub ล่ม)
- Azure จริงทั้งหมด: TLS ถึง PostgreSQL, App Service/Container Apps, Key Vault reference, PITR, การย้อน image
- การเป็นสมาชิก `baai_migrator` บน Azure ก่อนตั้ง default privileges
- มือถือเครื่องจริง และโปรแกรมอ่านหน้าจอ
- การสำรอง/กู้คืน (`pg_dump`/`pg_restore`) ซ้อมไว้กับ migration `001`–`004` เท่านั้น **ยังไม่ได้ซ้อมซ้ำกับ `005`–`010`**
- การย้อน migration 010 (009 ซ้อมบน PGlite แล้ว)
- การทดสอบกับคนจริงของหน้าคลังความรู้ (ค้นหา เขียน AAR จากไซต์): ผลตรวจที่มีเป็นสคริปต์ ไม่ใช่การทดสอบกับคน ดู [docs/knowledge-ux.md](app/docs/knowledge-ux.md)

**ช่องว่างด้านความปลอดภัยที่รู้อยู่:**

- ไม่มีการสแกนมัลแวร์และไม่ตรวจเนื้อในไฟล์ Office (ตรวจแค่ว่าเป็น ZIP จึงไม่กันมาโคร) และไฟล์เก็บในฐานเดียวกัน → คงปิด `BAAI_FILE_UPLOADS` ไว้จนกว่า IT Security เลือกวิธี
- ตัวจำกัดความถี่และ cache พนักงานเป็นของแต่ละ instance (ถ้าขยายหลาย instance ค่าจริงเป็นผลคูณ)
- ภาพมาสคอต ไอคอน และภาพพื้นหลังที่บันเดิลยัง**ไม่มีหนังสืออนุญาตสิทธิ์** ต้องให้เจ้าของงานยืนยันก่อนใช้จริง (ฟอนต์ FC Rainbow ถูกถอดแล้ว ใช้ฟอนต์ไทยของเครื่องผู้ใช้)
- ไม่แสดงอีเมลงานในโปรไฟล์ ถ้าต้องการต้องให้เจ้าของข้อมูลอนุมัติ
- ที่เก็บนี้เป็นรุ่นตัดเดโม: ชุดทดสอบเต็ม (เบราว์เซอร์ PostgreSQL และการเทียบหน้าจอ) ซึ่งใช้ข้อมูลสมมติเก็บไว้กับรุ่นเต็มในเครื่องของผู้พัฒนา ที่นี่เหลือชุดทดสอบ 5 ไฟล์ (`npm test`)

## 12. เอกสารอื่น

- [สถานะโปรเจกต์และประวัติการเปลี่ยนแปลง](app/docs/PROJECT_STATUS.md)
- [คู่มือ Deploy รุ่น UAT สำหรับ DevSecOps](app/docs/deploy-uat.md) (ตารางค่าที่ต้องขอ ตรวจรับ สำรอง/กู้คืน)
- [คู่มือปฏิบัติการ staging, production และ rollback](app/docs/operations.md)
- [คู่มือบันทึกและ log ของ Admin](app/docs/admin-logs.md)
- [การย้าย Tech Stack และทางย้อน](app/docs/stack-migration.md)
- [แหล่งข้อมูลของแต่ละหน้า](app/docs/uat-data-sources.md)
- [ตั้งค่า รัน และทดสอบแอป](app/README.md)
- [AAR ร่วมกัน](app/docs/aar-rounds.md) · [ออกแบบคลังความรู้ใหม่](app/docs/knowledge-ux.md)
