# BAAI Team Hub · ภาพรวมโปรเจกต์ทั้งหมด
> **รุ่นที่เผยแพร่บน GitHub** เป็นรุ่นเข้าสู่ระบบด้วย Microsoft Entra เท่านั้น ไม่มีโหมดทดลอง บัญชีสมมติ Google sign-in เซิร์ฟเวอร์ dev หรือชุดทดสอบที่พึ่งข้อมูลสมมติ ส่วนที่เอกสารนี้พูดถึงสิ่งเหล่านั้น (`npm run dev`, `npm run test:ui`, `npm run test:pg`, `tests/support/parity.mjs`) มีเฉพาะในที่เก็บภายในของทีม

เอกสารนี้อธิบายว่า Hub คืออะไร ใครใช้ ทำอะไรได้ สร้างจากอะไร โค้ดอยู่ตรงไหน ข้อมูลไหลอย่างไร ทดสอบและ deploy อย่างไร และตอนนี้อยู่ขั้นไหน สำหรับคนที่เพิ่งเข้ามาอ่านครั้งแรก รายละเอียดเชิงลึกของแต่ละเรื่องอยู่ในเอกสารที่ลิงก์ไว้ท้ายแต่ละหัวข้อ

ข้อมูล ณ 8 ธ.ค. 2569 (branch `feat/stack-all` ซึ่งยังไม่ merge/push) ตัวเลขและสถานะที่เปลี่ยนบ่อยให้ดู [PROJECT_STATUS.md](PROJECT_STATUS.md) เป็นหลัก

## 1. Hub คืออะไร

**BAAI Team Hub** คือเว็บแอปภายในของทีม BAAI (ZyGen) ใช้แชร์ความรู้และดูแลงานของทีมในที่เดียว

- แชร์และค้นความรู้ 4 ชนิด: **Insight**, **Research**, **POC** และ **AAR** (บันทึกทบทวนหลังจบงาน) พร้อมเปิดเอกสารต้นฉบับและรู้ว่าควรถามใคร
- ติดตามงานเดิมของทีม: รอบรายงานไซต์ลูกค้า (**CTC**), ข้อเสนอและการทดลอง (**NDP**), ทักษะที่ทีมต้องการและการประเมินตนเอง, ปฏิทินงาน
- ช่วยกันในทีม: ชุมชน (กระทู้ ตอบ ทำเครื่องหมายคำตอบ), หาคนช่วย/ขอคำปรึกษา, พอร์ตผลงานรายคน, อันดับการแบ่งปัน, การแจ้งเตือน
- ดูแลระบบ: Admin Center, ถังขยะ (กู้คืนได้), ประวัติการเปลี่ยนแปลง, บันทึกและสถานะระบบ

ขอบเขตปัจจุบัน: ทีมเดียว (`baai`) ไม่มีระบบสลับทีมหรือ multi-tenant ข้อมูลทุกตารางผูกกับ `team_id` และตรวจ membership ทุกคำขอ

## 2. ผู้ใช้และสิทธิ์

| บทบาท | ทำอะไรได้เพิ่มจากคนก่อนหน้า |
|---|---|
| `member` สมาชิก | อ่านความรู้ที่เผยแพร่ จัดการโพสต์ตัวเอง เพิ่มไซต์/ข้อเสนอ NDP/หัวข้อทักษะ ประเมินทักษะ ส่งรายงานไซต์ที่ได้รับมอบหมาย ใช้ชุมชนและหาคนช่วย |
| `lead` หัวหน้าทีม | ดูภาพรวมการแชร์ของทีม ยืนยันช่วง/ระดับทักษะ ปิดหัวข้อ ส่งหรือแก้รายงานแทนทุกไซต์ ใช้ Admin Center ส่วนเนื้อหา |
| `admin` ผู้ดูแล | จัดการสมาชิกและสิทธิ์ ประวัติการเปลี่ยนแปลง ส่งออก สถานะระบบ ทุกส่วนของ Admin Center |

สิทธิ์ตรวจ**ฝั่งเซิร์ฟเวอร์**ทุกครั้ง ปุ่มที่ซ่อนในหน้าเว็บเป็นเพียงความสะดวก ตารางสิทธิ์รายการกระทำ: [collaboration.md](collaboration.md), [admin-center.md](admin-center.md), [flexibility-roles.md](flexibility-roles.md)

## 3. หน้าที่มี

เมนูหลัก: ภาพรวม · คลังความรู้ · AAR · รายการของฉัน · ชุมชน · ปฏิทินงาน · อัปเดตไซต์ CTC · ข้อเสนอ NDP · ทักษะที่ทีมต้องการ · การแชร์และการเรียนรู้ · หาคนช่วย · อันดับการแบ่งปัน · ถังขยะ · โปรไฟล์ของฉัน · วิธีใช้

เปิดจากปุ่มหรือสิทธิ์: การแจ้งเตือน · สมาชิกและพอร์ต · แจ้งปัญหา · Admin Center · ตั้งค่าทีม (`#overview?settings=1`)

ที่อยู่ของทุกหน้าเป็น hash (`#knowledge?id=…&q=…`) ตัวกรองและคำค้นอยู่ในที่อยู่ จึงกด Back กลับมาที่เดิมได้ ผู้ใช้อ่านวิธีใช้ได้ที่เมนู **วิธีใช้** และลิงก์ “วิธีใช้หน้านี้” ท้ายทุกหน้า มีโหมด “สอนฉันทำ” (โค้ชพาทำทีละขั้น)

## 4. สถาปัตยกรรม

```
เบราว์เซอร์
  ├─ โครงหน้า (shell)  ui/**/*.js   JavaScript เดิม ต่อเป็นไฟล์เดียว ถือ router, events, ฟอร์ม, หน้าต่าง
  └─ หน้าที่เป็น React  web/**       React + TypeScript รวมด้วย Vite เป็น /assets/team-hub-react.js โหลดเมื่อต้องใช้
        │  REST API  /api/…   (JSON, cookie เซสชัน)
        ▼
เซิร์ฟเวอร์  server.mjs (Node.js 24)  →  worker/**  (TypeScript: ตรวจตัวตน, สิทธิ์, ข้อมูลเข้า, SQL)
        │
        ▼
PostgreSQL 18  (db/migrations)        โหมดทดลองและชุดทดสอบใช้ PGlite (PostgreSQL ในโปรเซส)
```

- **Frontend** แบ่งเป็นสองชั้น: *โครงหน้า* (`ui/`, JavaScript เดิม) กับ *หน้า* (`web/`, React + TypeScript) ทุกเส้นทางตอนนี้วาดด้วย React ยกเว้น Admin Center หน้าย่อย team และ logs ดูหัวข้อ 7
- **Backend** เป็น TypeScript ทั้งหมด (`worker/`) ใช้ชื่อ “worker” เพราะโครงเดิมออกแบบให้รันแบบ Worker; ตอนนี้ `server.mjs` ห่อให้รันเป็น HTTP server บน Node.js (Azure App Service หรือ Container Apps)
- **API** เป็น REST เดิม ไม่มี endpoint ใหม่จากการย้าย types ของ request, response และ error อยู่ใน `shared/types/` (`api.ts` เก็บรูป error, body ของ route เขียน) และมี `tests/api-contract.test.mjs` ตรวจสัญญา
- **ฐานข้อมูล** PostgreSQL ตารางหลัก: `teams`, `users`, `memberships`, `sites`, `site_assignments`, `reporting_periods`, `site_updates`, `ndp_proposals`, `skill_demands`, `skill_assessments`, `knowledge_posts` (+ tags, likes, bookmarks, comments), `community_topics/replies`, `help_requests`, `notifications`, `portfolios/portfolio_cards`, `learning_records`, `files/attachments`, `user_preferences`, `team_settings`, `audit_events`, `system_events` และตารางถังขยะ/บันทึกผู้ดูแล มี migration 8 ชุด (`db/migrations/001…008`)
- **การเก็บเวลา** เก็บเป็น UTC แสดงเวลา Asia/Bangkok วันของรอบรายงานเป็นวันตามปฏิทิน
- **ความขัดแย้งตอนแก้พร้อมกัน** การแก้รายงาน ข้อเสนอ และหัวข้อใช้เวลาแก้ไขล่าสุดตรวจก่อนบันทึก ถ้าไม่ตรงเซิร์ฟเวอร์ตอบ 409 (`conflict` ใน `worker/core/input.ts`)

### การยืนยันตัวตน

| โหมด (`BAAI_AUTH_MODE`) | ใช้เมื่อ |
|---|---|
| `entra` | **รุ่นที่ deploy**: Microsoft Entra (single tenant) + ตรวจข้อมูลพนักงานกับ ZG SAP Sync Hub |
| โหมดทดลอง/Google | เฉพาะรุ่นพัฒนา (`npm run dev`, `npm run dev:google`) ไม่มีในรุ่น UAT |

รุ่น UAT (`npm run build:uat`) ตัดโหมดทดลอง บัญชีสมมติ และหน้าตัวอย่างออก และมีตัวตรวจที่ทำให้ build ล้มถ้ายังมีโค้ดพัฒนาเหลืออยู่

## 5. โครงโฟลเดอร์ (ใน `app/`)

| ที่ | หน้าที่ |
|---|---|
| `ui/` | โครงหน้าและหน้าเดิม แยกโฟลเดอร์ตามฟีเจอร์: `core` (router `render.js`, `events.js`, ฟอร์ม/หน้าต่าง `dialogs.js` `forms.js` `submit.js`, สะพาน React `react-sections.js`), `home`, `knowledge`, `community`, `calendar`, `ctc`, `ndp`, `skills`, `learning`, `help`, `collab`, `guide`, `settings`, `admin`, `styles`, `assets` |
| `web/` | หน้า React + TypeScript แยกตามหน้า (`overview`, `knowledge`, `community`, `calendar`, `ctc`, `ndp`, `skills`, `learning`, `portfolio`, `help`, `leaderboard`, `members`, `profile`, `notifications`, `trash`, `report`, `settings`, `guide`, `admin`) ชิ้นส่วนกลางอยู่ที่ `web/shared/` (`kit.tsx` ชิ้นส่วนหน้า, `shell.ts` ป้ายคำจากเชลล์, `format.ts`, `api.ts`) ทางเข้าคือ `web/main.tsx` |
| `worker/` | API ฝั่งเซิร์ฟเวอร์ ชื่อโฟลเดอร์ตรงกับ `ui/`: `core` (ตัวตน สิทธิ์ ตรวจข้อมูลเข้า คำสั่ง SQL กลาง ไฟล์ SAP Hub), `knowledge`, `community`, `ctc`, `ndp`, `skills`, `learning`, `help`, `collab`, `calendar`, `settings`, `admin` · `index.ts` คือทางเข้า, `routes.ts` จับคู่ที่อยู่กับฟังก์ชัน |
| `shared/` | types ของ API ที่ใช้ทั้งสองฝั่ง (`shared/types/*.ts`) |
| `db/` | ตัวเชื่อม PostgreSQL/PGlite, config, งานล้างเหตุการณ์, `migrations/` |
| `scripts/` | `build.mjs` / `sources.mjs` (รายการและลำดับไฟล์), `dev.mjs` (เซิร์ฟเวอร์ทดลอง), `seed.mjs`, `migrate.mjs`, ตัวตรวจ artifact, `guide-coverage.mjs` |
| `server.mjs` | ตัวรันจริงบน Node.js + PostgreSQL |
| `tests/` | เทสต์ทั้งหมด (หัวข้อ 8) |
| `docs/` | เอกสาร (หัวข้อ 10) |
| `Dockerfile` | build รุ่น UAT แล้วรันเป็น image |

กติกา build ที่ต้องรู้ก่อนแก้ `ui/`: ไฟล์ทั้งหมดถูกต่อเป็น scope เดียวตามลำดับใน `scripts/sources.mjs` (ไฟล์ใหม่ต้องเพิ่มที่นั่น) ห้ามมีชื่อระดับบนสุดซ้ำกัน และ CSP ห้าม `style="…"` ใน HTML ให้ใช้ class

## 6. ตามเส้นทางของหนึ่งคำขอ

ตัวอย่าง “ค้นบทเรียน”: ผู้ใช้พิมพ์คำค้นในหน้าคลังความรู้ → เชลล์เปลี่ยนที่อยู่เป็น `#knowledge?q=…` → `render()` เรียก `GET /api/knowledge` → `worker/index.ts` ยืนยันตัวตนและสมาชิก → `routes.ts` → `listKnowledge` เห็นเฉพาะทีมตัวเองและโพสต์ที่มีสิทธิ์ → เชลล์ส่งข้อมูลให้ React วาดรายการ

หน้าที่ React วาดมีสองแบบ:
1. **หน้าจาก state** (ปฏิทิน ทักษะ NDP CTC หาคนช่วย ภาพรวม การเรียนรู้ วิธีใช้ แจ้งปัญหา): เชลล์ถือข้อมูลทีม (`state`) อยู่แล้ว วางช่อง `#react-page` แล้วเรียก `mountXxx` (`statePages` ใน `ui/core/common.js`)
2. **ส่วนที่ดึงข้อมูลเอง** (พอร์ต อันดับ สมาชิก ความรู้ ชุมชน ถังขยะ ตั้งค่า แอดมิน ฯลฯ): `loadReactSection` ดึง API แล้ววาดลงช่องที่เชลล์เตรียม

ส่วนที่เชลล์ยังเติมเอง (หัวข้อสนทนา ไฟล์แนบ ถังขยะ ผลค้นทักษะ ความรู้จากงาน ตัวค้นคน ความรู้ล่าสุดและตัวเลขภาพรวม) เป็นช่องว่างที่ React ไม่แตะ

## 7. การย้าย Tech Stack และทางกลับ

คำสั่งงาน: ย้ายเป็น Frontend = React + TypeScript + Vite, Backend = Node.js + TypeScript, API = REST เดิมพร้อม types ของ request/response/error โดยหน้าตา ธีม และพฤติกรรมต้องเหมือนเดิม

สถานะ: Backend เป็น TypeScript ครบ (พิสูจน์ว่า output หลัง build เหมือนของเดิม) Frontend ทุกเส้นทางวาดด้วย React ยกเว้น:
- **Admin Center หน้า team และ logs** ยังเป็นของเดิม (team เป็นฟอร์มที่เชลล์ส่ง, logs เขียน `innerHTML` ซ้ำตลอด)
- **โครงหน้า** (router, events, ฟอร์มและหน้าต่าง รวมตัวแต่งโพสต์ความรู้และ “ปรับมุมมอง”, overlay โค้ช/บทเรียน, `ui/core/react-sections.js`) เก็บเป็น JavaScript โดยตั้งใจ เพราะเป็นตัวที่ทำให้ทางกลับทำงาน

**ทางกลับของแต่ละหน้า 3 ทาง** (ไม่ต้อง release ใหม่):
1. ตัวแปร `BAAI_LEGACY_PAGES=ชื่อหน้า,…` (ชื่อ: calendar, portfolio, leaderboard, members, profile, notifications, skills, ndp, ctc, trash, help, finder, community, knowledge, overview, learning, report, settings, guide, admin)
2. `?ui=legacy` ที่ที่อยู่
3. อัตโนมัติ: ถ้า bundle โหลดหรือวาดไม่สำเร็จ ระบบแจ้ง “เปิด…แบบใหม่ไม่สำเร็จ ใช้แบบเดิมแทน” และวาดหน้าเดิม

ไฟล์หน้าเดิม (`ui/*.js`) เก็บไว้จนผ่าน UAT จึงลบได้ รายละเอียดแผน ตารางเส้นทาง ข้อตัดสิน และการวัดก่อน/หลัง: [stack-migration.md](stack-migration.md)

บทเรียนที่ควรรู้ก่อนแก้หน้า React:
- ห้ามให้โค้ดเชลล์ลบ/แทนที่โหนดที่ React ถือครอง (เคยทำให้ `removeChild` พังตอนโพสต์ความคิดเห็น) ให้วาดหน้าใหม่แทน
- ตัวห่อ `#react-page` ทำให้ CSS แบบ `#x > .panel` ไม่ทำงาน ให้ตรวจก่อนย้ายหน้า
- ชื่อ section กับชื่อหน้าต้องไม่ซ้ำกัน (ใช้ Map เดียวกัน)
- ถ้าเปิดหน้าตรง (cold load) มีแค่ `loadStateParts` ที่ทำงาน ช่องที่เชลล์เติมเองต้องเพิ่มที่นั่นด้วย

## 8. การทดสอบ

ต้องใช้ Node.js 24 ขึ้นไป รันจาก `app/` อย่า build ขณะเทสต์กำลังรัน

| ต้องการ | คำสั่ง | ปัจจุบัน |
|---|---|---|
| ตรวจ type ทั้งสองฝั่ง | `npm run typecheck` | ผ่าน |
| API และตรรกะ | `npm test` | 202 ผ่าน (ข้าม 1) |
| PostgreSQL จริง (ต้องมี Docker) | `npm run test:pg` | 181/181 |
| เบราว์เซอร์ (Chrome, ~30 นาทีรวมทุกชุด) | `npm run build && npm run test:ui` | 270/270 |
| หน้าเดิมของหน้าที่ย้ายแล้ว | `BAAI_TEST_LEGACY=1 node --test …` (ชุดใน `verify.sh`) | 83/83 |
| ตารางความครอบคลุมคู่มือ | `npm run guide:coverage` | 8/8 |
| รุ่น UAT และตัวตรวจ | `npm run build:uat` | ผ่าน |

เทสต์ที่ใช้เฉพาะงานย้าย: `tests/support/parity.mjs` เทียบหน้า React กับหน้าเดิมทุกบทบาท 2 ขนาดจอ (1440 และ 390 px) แล้วจับต่างเป็นรายบรรทัด และมีเทสต์ทางกลับของแต่ละหน้า ชุดตรวจเต็ม (full gate) คือ `work/uat-review/verify.sh <โฟลเดอร์บันทึก>`

## 9. Build, รัน และ deploy

| งาน | วิธี |
|---|---|
| รันทดลองในเครื่อง | `npm ci && npm run dev` แล้วเปิด `http://localhost:4173` เลือก “บัญชีทดลอง” (ข้อมูลสมมติอยู่ที่ `.local/demo-pg`) |
| ระบบเปล่าเข้าด้วย Google | `npm run start:fresh` (ต้องมี `.local/google.env`) |
| Build รุ่น UAT | `npm run build:uat` → `dist-uat/` (Entra เท่านั้น ไม่มีของทดลอง) |
| Image | `Dockerfile` สองขั้น: build ด้วย `build:uat` แล้วรัน `node server.mjs` ผู้ใช้ `node` พอร์ต 8080 |
| ฐานข้อมูล | `scripts/migrate.mjs` รัน migration; ถ้าฐานมีบัญชีทดลอง (`demo-…`) คำสั่งจะหยุดด้วย `This database holds demo data` |

ตัวแปรสภาพแวดล้อมหลัก (ชื่ออยู่ใน `deploy.env.example`; **ห้ามใส่ค่าจริงในซอร์ส**): `BAAI_AUTH_MODE`, `BAAI_PUBLIC_ORIGIN`, `BAAI_SESSION_SECRET`, `BAAI_BOOTSTRAP_ADMIN_SUBJECT`, `TEAM_SLUG`, `ENTRA_TENANT_ID` / `ENTRA_CLIENT_ID` / `ENTRA_CLIENT_SECRET`, `ZG_HUB_API_KEY`, `BAAI_SUPPORT_CONTACT`, `BAAI_ENVIRONMENT`, `BAAI_LOG_*`, `BAAI_LEGACY_PAGES`

สถานะการ deploy: **ยังไม่ได้ deploy และยังไม่ได้ทดสอบกับ Entra, SAP Sync Hub หรือ Azure จริง** ซ้อมรัน image แบบ `linux/amd64` ผ่านในเครื่อง (รวมการปฏิเสธฐานข้อมูลสมมติและการปิดโหมดทดลอง) ก่อนเปิดใช้ต้องให้ IT อนุมัติ tenant, HTTPS, ฐาน PostgreSQL, คีย์ SAP และรายชื่อสมาชิก ขั้นตอนอยู่ที่ [deploy-uat.md](deploy-uat.md) และ [operations.md](operations.md)

## 10. เอกสารอื่น

| อ่านเมื่อ | ไฟล์ |
|---|---|
| ดูสถานะล่าสุดและประวัติ | [PROJECT_STATUS.md](PROJECT_STATUS.md) |
| เริ่มพัฒนา (แผนที่โฟลเดอร์ เส้นทางตัวอย่าง) | [developer-guide.md](developer-guide.md) (บางส่วนยังอ้างชื่อไฟล์ `.js` ของ worker เดิม ให้ใช้ `.ts`) |
| ย้าย Tech Stack | [stack-migration.md](stack-migration.md) |
| สอนสมาชิก/หัวหน้า/ผู้ดูแล | [getting-started.md](getting-started.md), [pilot-guide.md](pilot-guide.md) |
| สิทธิ์และพื้นที่ทำงานร่วม | [collaboration.md](collaboration.md), [flexibility-roles.md](flexibility-roles.md) |
| Admin Center, ถังขยะ, บันทึก | [admin-center.md](admin-center.md), [admin-logs.md](admin-logs.md) |
| หาคนช่วยและอันดับ | [help-and-leaderboard.md](help-and-leaderboard.md) |
| Deploy และปฏิบัติการ | [deploy-uat.md](deploy-uat.md), [operations.md](operations.md), [scale.md](scale.md) |
| ที่มาของข้อมูลแต่ละหน้า | [uat-data-sources.md](uat-data-sources.md), [views-data-sources.md](views-data-sources.md) |
| ผลตรวจ UX/UI และประสิทธิภาพ | [ux-review.md](ux-review.md), [performance-ux.md](performance-ux.md), [backend-performance.md](backend-performance.md) |
| ตารางความครอบคลุมปุ่ม–คู่มือ | [guide-coverage.md](guide-coverage.md) (สร้างอัตโนมัติ) |

## 11. ข้อจำกัดและเรื่องที่ยังเปิด

- ยังไม่ได้ทดสอบบน Azure UAT; ยังไม่ได้เชื่อมต่อ SQL Server
- ข้อมูลทีม (`/api/state`) พกงานเปิดได้ถึง 5,000 งานเปิดของผู้อ่านเอง และงานที่เสร็จล่าสุด 300 รายการ เมื่อเกินนั้นปฏิทินอ่านงานของเดือนที่เปิดอยู่จาก `GET /api/calendar/tasks?month=` (เพดาน 5,000 ต่อเดือน ถ้าเกินมีข้อความแจ้ง)
- ตารางสิทธิ์รายฟิลด์บางส่วนรอ Team Lead ตัดสิน (ดู PROJECT_STATUS)
- ประสิทธิภาพ: เมื่อภาพรวมเป็น React การเปิดแอปครั้งแรกโหลด React bundle ~105.7 KB (Brotli) ทุกครั้งที่มีรุ่นใหม่; เวลาเปิดหน้าแรกจริงยังไม่ได้วัด A/B
- การเผยแพร่ขึ้น GitHub: repository `Floridae242/baai-team-hub` เป็น public และมีเฉพาะรุ่นล็อกอิน (Entra) ห้าม push จาก checkout นี้ ให้สร้างรุ่นเผยแพร่ใหม่ใน `work/login-only/` ด้วยความเห็นชอบอย่างชัดเจนเท่านั้น

## 12. คำศัพท์

| คำ | ความหมาย |
|---|---|
| CTC | งานดูแลไซต์ลูกค้าเดิม (รายงานเป็นรอบ) |
| NDP | ข้อเสนอและการทดลองเพื่อพัฒนางานใหม่ |
| AAR | After Action Review สรุปบทเรียนหลังจบงาน |
| POC | Proof of Concept ทดลองว่าแนวคิดใช้ได้จริงไหม |
| Insight | ข้อสังเกตหรือเคล็ดลับจากการทำงาน |
| Shell / โครงหน้า | โค้ด JavaScript กลางใน `ui/` ที่ถือ router, events, ฟอร์ม และหน้าต่าง |
| Holder | ช่อง (`#react-…`) ที่เชลล์เตรียมให้ React วาดลง |
| Legacy / หน้าเดิม | หน้า JavaScript ก่อนย้าย เก็บเป็นทางกลับจนผ่าน UAT |
| Parity test | เทสต์เทียบหน้า React กับหน้าเดิมว่าเหมือนกัน |
| Entra | Microsoft Entra ID ระบบลงชื่อเข้าใช้ของบริษัท |
| SAP Sync Hub | บริการข้อมูลพนักงาน (ZG) ที่ Hub ใช้ตรวจสมาชิก |
