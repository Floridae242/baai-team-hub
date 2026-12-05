# การย้าย Tech Stack: สถานะ แผนที่ระบบ และลำดับถัดไป

เว็บภายในของทีม BAAI ทีมเดียว ใช้ฟังก์ชันปัจจุบันเป็นเกณฑ์เทียบ ไม่มีงาน team switcher, สิทธิ์ข้ามทีม หรือ multi-tenant ในแผนนี้

## 1. สแตกและสถานะปัจจุบัน

| ส่วน | เป้าหมาย | วันนี้ |
|---|---|---|
| Frontend | React + TypeScript + Vite | หน้า **ปฏิทินงาน** เป็น React แล้ว หน้าอื่นและโครงหน้า (เมนู router หน้าต่าง ทัวร์) ยังเป็น JavaScript เดิม |
| Backend | Node.js + TypeScript | `worker/calendar/calendar.ts` (`listTasks`, `shiftDeadlines`) ที่เหลือเป็น JavaScript แอปเดียวเหมือนเดิม |
| API | REST เดิม มี types | types ของส่วนที่ปฏิทินอ่านจาก `/api/state`, ของ `/api/period-shift` และรูปข้อความผิดพลาด ใน `shared/types/` |
| Database, Auth, UI, Deploy, Test | เดิม | ไม่เปลี่ยน: `pg` + SQL เดิม, ไม่มี migration ใหม่, Entra และ session เดิม, CSS/asset เดิม, Docker เดิม |

**ปฏิทินไม่มี API อ่านของตัวเอง** และไม่ได้สร้างใหม่ หน้าสร้างจาก `/api/state` ที่โครงหน้าโหลดไว้แล้ว ตัวกรองเป็นพารามิเตอร์ใน URL ตรวจและกำหนด type ฝั่งหน้าเว็บ (`web/calendar/settings.ts`) การเขียนอย่างเดียวที่เป็นของปฏิทินคือ `/api/period-shift` การแก้อื่นใช้ฟอร์มและ API ของหน้าต้นทาง

## 2. แผนที่ระบบ: หน้า → route → API → สิทธิ์ → ฐานข้อมูล

ทุก API ต้องเป็นสมาชิกที่เปิดใช้งาน และทุก query จำกัด `team_id` คำว่า “ผู้จัดการ” คือผู้ดูแลหรือหัวหน้าทีม

### ปฏิทินงาน (`#calendar`) · React

พารามิเตอร์ใน URL: `month`, `mode` (month, agenda), `scope` (mine, members, team), `who`, `owner` (ลิงก์เก่า), `kind`, `site`, `day`

| ข้อมูลหรือการกระทำ | API / ฟังก์ชัน | สิทธิ์ | ตาราง |
|---|---|---|---|
| กำหนดส่ง, วันติดตาม | `GET /api/state` → `readState` | สมาชิกเห็นทุกไซต์ของทีม | `reporting_periods`, `sites`, `site_assignments`, `site_updates` |
| ช่วงใช้ทักษะ | `GET /api/state` → `readState` | สมาชิก | `skill_demands`, `skill_assessments` |
| งานช่วยเหลือ | `GET /api/state` → `listRequests` | เฉพาะผู้ขอและผู้รับ | `help_requests`, `help_request_events` |
| งานติดตาม | `GET /api/state` → `listTasks` (TS) | สมาชิก | `topic_entries` |
| เลื่อนหลายรอบ | `POST /api/period-shift` → `shiftDeadlines` (TS) | ผู้จัดการ ตรวจซ้ำใน transaction | `reporting_periods`, `audit_events`, `notifications` |
| แก้กำหนดส่ง / เพิ่มรอบ | `POST /api/settings/periods` | ผู้จัดการ | `reporting_periods` |
| แก้วันติดตาม | `POST /api/periods/:id/update` | ผู้รับผิดชอบไซต์ที่เปิดใช้ หรือผู้จัดการ | `site_updates` |
| ช่วงทักษะ | `POST /api/skills`, `/api/skills/:id/confirm` | ผู้จัดการ (สมาชิกเสนอได้) | `skill_demands` |
| ปรับมุมมอง | `POST /api/preferences`, `/api/team-settings` | ของตัวเอง / ผู้จัดการ | ค่าที่ปรับได้ |

### คลังความรู้ (`#knowledge`, `#aar`, `#my-knowledge`) · JavaScript เดิม

| การกระทำ | API | สิทธิ์ | ตารางหลัก |
|---|---|---|---|
| ค้น กรอง อ่าน | `GET /api/knowledge[/:id]`, `/metrics`, `/contributions`, `/topics`, `/monthly` | เผยแพร่: ทุกคน · ร่าง: เจ้าของ · จัดเก็บ: ผู้จัดการ | `knowledge_posts` และแท็ก/ลิงก์ |
| เขียน แก้ เผยแพร่ | `POST /api/knowledge[/:id]` | เจ้าของ หรือผู้จัดการ | `knowledge_posts`, `audit_events` |
| จัดเก็บ, รวมแท็ก | `POST /api/knowledge/:id/archive`, `/tags/merge` | ผู้จัดการ | เดิม |
| ความคิดเห็น ถูกใจ บันทึกไว้ | `POST /api/knowledge/:id/{comments,like,bookmark}`, `/api/knowledge-comments/:id` | สมาชิก (แก้/ลบความคิดเห็นตามเจ้าของ) | `knowledge_comments`, `knowledge_likes`, `knowledge_bookmarks` |
| ลบ กู้คืน | `POST /api/trash/{delete,restore}` | เจ้าของ หรือผู้จัดการ | `knowledge_posts` |

### อัปเดตไซต์ CTC (`#ctc`) · JavaScript เดิม

| การกระทำ | API | สิทธิ์ | ตารางหลัก |
|---|---|---|---|
| รายการไซต์และรอบ | `GET /api/state` | สมาชิก | `sites`, `reporting_periods`, `site_updates` |
| รายละเอียดรอบ | `GET /api/periods/:id` | สมาชิก | เดิม |
| ส่งหรือแก้รายงาน | `POST /api/periods/:id/update` | ผู้รับผิดชอบไซต์ที่เปิดใช้ หรือผู้จัดการ, มี `version` กันเขียนทับ | `site_updates` |
| พื้นที่ไซต์ | `GET /api/topics/site/:id`, `POST …/{entries,comments,follow,profile}` | สมาชิก (มอบหมายคนอื่นเฉพาะผู้จัดการ) | `topic_*`, `site_profiles` |
| ไซต์ รอบ ผู้รับผิดชอบ | `POST /api/settings/{sites,periods,assignments}` | ผู้จัดการ (เพิ่มไซต์ได้ทุกคนตามกติกาเดิม) | `sites`, `reporting_periods`, `site_assignments` |

## 3. หน้าเดิมใช้อะไรร่วมกัน

- **ตัวแปรและฟังก์ชันร่วม:** ไฟล์ `ui/` ถูกต่อเป็น scope เดียวตาม `scripts/sources.mjs` ใช้ `state`, `route()`, `pendingFocus`, `link()`, ป้ายคำ และตาราง `forms` ร่วมกัน ค่าที่อ่านตอนโหลดต้องอยู่ไฟล์ก่อนหน้า (ระหว่างย้ายเคยทำให้ deep link `#calendar` ค้างเพราะวางไฟล์ก่อน `state.js` ตอนนี้ `tests/structure.test.mjs` กันไว้)
- **CSS:** ไฟล์เดียว ใช้ class ร่วมกัน หน้า React ใช้ class และโครง element เดิม ไม่มี CSS ใหม่
- **route และ deep link:** อยู่ใน hash ทั้งหมด server ส่ง HTML เดียว
- **ปุ่มและทัวร์:** `ui/core/events.js` ฟัง `data-action` ทั้งหน้า ทัวร์ชี้ด้วย selector (`#jump-month`, `nav[aria-label="ขอบเขตงาน"]`, `.cal-event`)
- **build:** `scripts/build.mjs` สร้าง Worker ไฟล์เดียวที่ฝัง HTML, CSS, JS, รูป และตอนนี้ฝัง React bundle ด้วย

## 4. หน้าเดิมกับหน้า React อยู่ร่วมกันอย่างไร

1. `render()` วางโครงหน้าเดิมและ `<div id="react-page" data-stack="react">` แล้วเรียก `mountCalendar` ซึ่งวาดทันที (focus และตำแหน่งเลื่อนจึงทำงานเหมือนเดิม) ก่อนวาดรอบใหม่จะถอด React ออกก่อน
2. React ได้ `state`, พารามิเตอร์ URL, ป้ายคำ และฟังก์ชันเปลี่ยน hash จากโครงหน้า (`ui/calendar/react.js`) ไม่เรียก API เอง
3. ตัวกรองเปลี่ยนแค่ URL ปุ่มที่เปิดหน้าต่างใช้ `data-action` เดิม หน้าต่างรายการจึงยังเป็นโค้ดเดิมและใช้ `workEvents()` เดิม
4. bundle โหลดเมื่อเปิดปฏิทิน (หรือพร้อมข้อมูลทีมถ้าเข้าด้วยลิงก์ `#calendar`) หน้าอื่นไม่โหลด

| Route | โค้ดที่ใช้ |
|---|---|
| `#calendar` | `web/calendar/` (React) · สำรอง `ui/calendar/calendar.js` |
| หน้าต่างรายการในปฏิทิน, “งานถัดไปของฉัน” ที่หน้าภาพรวม | `ui/calendar/calendar.js` |
| ทุกหน้าที่เหลือ | `ui/` เดิม |

**ผลของการมีสองชุดชั่วคราว:** กติกาของรายการปฏิทินอยู่ทั้ง `web/calendar/events.ts` และ `ui/calendar/calendar.js` แก้ที่เดียวแล้ว `tests/calendar-react-browser.test.mjs` จะล้ม ลบชุดเดิมได้เมื่อหน้าต่างรายการและหน้าภาพรวมย้ายแล้ว และผ่าน UAT โดยไม่ต้องใช้ทางกลับ

### กลับไปใช้หน้าเดิม

| วิธี | ใช้เมื่อ |
|---|---|
| ตั้ง `BAAI_LEGACY_PAGES=calendar` ใน App Settings แล้ว restart | พบปัญหาบน UAT/PRD ไม่ต้อง build ใหม่ เอาค่าออกเพื่อกลับเป็น React |
| เปิด `https://<host>/?ui=legacy#calendar` | เทียบสองแบบ หรือให้คนหนึ่งใช้แบบเดิมชั่วคราว |
| อัตโนมัติ | bundle โหลดหรือวาดไม่สำเร็จ แสดงข้อความแจ้งและใช้หน้าเดิม |

## 5. ก่อนและหลัง

วัด 5 ธ.ค. 2569 บนเครื่องนักพัฒนาเครื่องเดียว ข้อมูลสมมติ + งาน 120 รายการ ค่ากลาง 15 รอบ (เปลี่ยนเดือน 45 ครั้ง) **ไม่มีความหน่วงเครือข่าย** ก่อน = commit `0bcd6f9` สคริปต์ `work/stack/perf.mjs` (อยู่นอก git)

| วัด | ก่อน | หลัง |
|---|---|---|
| เปิดลิงก์ `#calendar` จนเห็นปฏิทิน · เดสก์ท็อป | 59 ms | 60 ms |
| เหมือนกัน · จอ 390 และ CPU ช้าลง 4 เท่า | 174 ms | 217 ms |
| กดเมนูจากหน้าภาพรวมจนเห็นปฏิทิน (ยังไม่มี bundle ในแคช) · เดสก์ท็อป | 30 ms | 47 ms |
| เหมือนกัน · จอ 390 และ CPU ช้าลง 4 เท่า | 50 ms | **97 ms** |
| กด “เดือนถัดไป” จนชื่อเดือนใหม่แสดง · เดสก์ท็อป / มือถือจำลอง | 15.3 / 16.0 ms | 14.5 / 15.7 ms (ระดับหนึ่งเฟรม ไม่ต่าง) |
| สคริปต์โครงหน้า (Brotli) | 101.3 KB* | 102.0 KB* |
| CSS (Brotli) | 14.9 KB | 14.9 KB |
| React bundle (Brotli) โหลดเมื่อเปิดปฏิทินครั้งแรก แล้วแคชจนมีรุ่นใหม่ | – | **69.0 KB** |

\* บีบอัดด้วยระดับสูงสุดในสคริปต์วัด หน่วย 1 KB = 1,000 ไบต์ server จริงบีบ asset ด้วยระดับ 9 ตัวเลขจึงต่างจากรายงานก่อนหน้า

**ข้อสังเกต:** หน้าที่ไม่ใช่ปฏิทินแทบไม่เปลี่ยน แต่การเปิดปฏิทินครั้งแรกต้องโหลดเพิ่มราว 69 KB (ส่วนใหญ่คือ React) และช้าลงบนเครื่องช้า บนเครือข่ายมือถือที่ช้าจะเห็นชัดกว่าตัวเลขนี้ ต้องวัดบน UAT จุดคุ้มคือเมื่อมีหลายหน้าใช้ bundle เดียวกัน ถ้า UAT พบว่าการเปิดครั้งแรกช้าหรือทัวร์ขั้นแรกขึ้นว่าไม่พบจุดชั่วขณะ ทางแก้ที่เตรียมไว้คือโหลด bundle ตอนเครื่องว่างหลังหน้าแรกแสดง (ยังไม่ได้ทำ แลกกับการโหลด 69 KB แม้ไม่เปิดปฏิทิน)

**ผลเทียบพฤติกรรม:** 11 รูปแบบ URL × 3 บทบาท ที่จอ 1440 และ 390 และอีกหนึ่งรอบในเขตเวลานิวยอร์ก ได้ element, class, ข้อความ, ลิงก์, ชื่อที่ screen reader อ่าน และตำแหน่งบนจอตรงกับหน้าเดิม รายการปฏิทินตรงกันทุกช่อง ความต่างภายในที่ตั้งใจ: ตัวกรองใน React ไม่ใช้ `data-filter`, `data-jump`, `data-cal-who` (React จัดการเอง)

**พฤติกรรมที่ต่าง:** เปิดปฏิทินครั้งแรกจากหน้าอื่นจะเห็น “กำลังเปิดปฏิทิน…” ชั่วขณะระหว่างโหลด bundle

**ปัญหาที่พบระหว่างย้ายและแก้ก่อนส่ง:** deep link `#calendar` ค้างที่หน้าโหลด (ลำดับไฟล์ใน build), วาดทั้งหน้าซ้ำเมื่อ bundle มาถึง, ทัวร์เสีย focus คีย์บอร์ดเมื่อหน้าปฏิทินมาถึงช้ากว่าการ์ด (แก้ใน `ui/guide/coach.js` มีเทสต์), types สถานะคำขอช่วยงานไม่ตรง API

## 6. ลำดับย้ายส่วนที่เหลือ

ย้ายทีละหน้า ผ่านเกณฑ์ข้อ 7 แล้วจึงเริ่มหน้าถัดไป

| ลำดับ | ส่วน | เหตุผล / ความเสี่ยง |
|---|---|---|
| 1 | พอร์ต (`ui/learning/portfolio.js`, 300 บรรทัด) | ดูแลยาก มีสถานะร่างในหน้า ขอบเขตชัด มีเทสต์ของตัวเอง **หน้าแรกที่ React ต้องเขียนข้อมูล:** เพิ่ม API client ที่มี type ใช้ session และข้อความผิดพลาดเดิม พร้อม `worker/learning/portfolio.js` เป็น TS |
| 2 | ฟอร์มกลาง (`ui/core/forms.js`, `dialogs.js`, `submit.js`) และหน้าต่างรายการปฏิทิน | ทุกหน้าพึ่งส่วนนี้ ย้ายแล้วจึงลบ `ui/calendar/calendar.js` ได้ (ร่วมกับข้อ 3) |
| 3 | ภาพรวม | ใช้ model ปฏิทินเดียวกัน |
| 4 | อัปเดตไซต์ CTC และพื้นที่ทำงานร่วม | หน้าที่ใช้ประจำ มีสิทธิ์หลายระดับ |
| 5 | คลังความรู้และตัวเขียน | ใหญ่ที่สุด (ราว 900 บรรทัด) ย้ายหลังมีแบบฟอร์ม React ที่นิ่ง |
| 6 | NDP, ทักษะ, ชุมชน, หาคนช่วย | ขนาดเล็กถึงกลาง |
| 7 | Admin Center, ถังขยะ, ศูนย์วิธีใช้ | คนใช้น้อยหรือผูกกับทุกหน้า ย้ายท้ายสุดพร้อม router และโครงหน้า |

Backend ย้ายตามหน้าที่ย้าย: ฟังก์ชันของฟีเจอร์นั้นเป็น `.ts` ใน `worker/<ฟีเจอร์>/` เมื่อย้าย `worker/core/input.js` และ `queries.js` ให้ลบบรรทัดใน `types/worker-scope.d.ts`

## 7. เกณฑ์ผ่านของหนึ่งหน้า

1. เทียบ element ข้อความ ลิงก์ ตำแหน่ง กับหน้าเดิมทุกบทบาท สองขนาดจอ (แบบ `tests/calendar-react-browser.test.mjs`)
2. เทสต์เบราว์เซอร์เดิมผ่านทั้งสองชุด: ปกติ และ `BAAI_TEST_LEGACY=1`
3. คีย์บอร์ด focus, Back, ทัวร์ และคู่มือปุ่ม (`tests/guide.test.mjs` อ่าน `web/` ด้วย)
4. `npm run typecheck`, `npm test`, `npm run test:pg` (ถ้าแตะ server), `npm run build:uat`, ซ้อม image
5. มีทางกลับและชื่อหน้าใน `BAAI_LEGACY_PAGES`

## 8. ตรวจบนเครื่องแล้ว / ยังรอ Azure UAT

บนเครื่องเท่านั้น: ข้อมูลสมมติ, Chrome, PGlite และ PostgreSQL ใน Docker, image `linux/amd64`

ยังรอ UAT: เข้าระบบด้วย Entra แล้วเปิดลิงก์ `#calendar` ตรง ๆ, ข้อมูลจริงจำนวนมาก, ความเร็วผ่านเครือข่ายและ proxy ของบริษัท, Safari และมือถือจริง, ลองตั้ง `BAAI_LEGACY_PAGES` บน App Service
