# การย้าย Tech Stack: สถานะ แผนที่ระบบ และลำดับถัดไป

เว็บภายในของทีม BAAI ทีมเดียว ใช้ฟังก์ชันปัจจุบันเป็นเกณฑ์เทียบ ไม่มีงาน team switcher, สิทธิ์ข้ามทีม หรือ multi-tenant ในแผนนี้

## 1. สแตกและสถานะปัจจุบัน

| ส่วน | เป้าหมาย | วันนี้ |
|---|---|---|
| Frontend | React + TypeScript + Vite | หน้า **ปฏิทินงาน**, **พอร์ต** (รวมตัวแต่งพอร์ต) และ **อันดับการแบ่งปัน** เป็น React แล้ว หน้าอื่นและโครงหน้า (เมนู router หน้าต่าง ทัวร์) ยังเป็น JavaScript เดิม |
| Backend | Node.js + TypeScript | **ย้ายครบแล้ว** ไฟล์ทั้งหมดใน `worker/` และ `shared/workspace-return.ts` เป็น `.ts` (ไฟล์เฉพาะโหมดพัฒนา `modes-dev.ts`, `google.ts` ตรวจด้วย `tsconfig.dev.json`; `npm run typecheck` ตรวจทั้งสองชุด) output หลัง build เทียบกับ JavaScript เดิมแล้วเหมือนกัน ยกเว้นชื่อค่าคงที่ `frames`→`frameChoices` ใน portfolio และตัวแปร catch ใน `index.ts` (ชื่อชนกับตัวแปรของ DOM) |
| API | REST เดิม มี types | `shared/types/api.ts`: รูป error ทุกกรณี, request body และผลลัพธ์ของ route เขียนส่วนใหญ่ (`WriteRoutes`) ตรวจกับ server จริงใน `tests/api-contract.test.mjs`; ผลอ่านของปฏิทินอยู่ใน `shared/types/state.ts` ผลอ่านของหน้าอื่นเพิ่มเมื่อหน้านั้นย้าย |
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
| พอร์ตใน `#learning` (อ่านและแต่ง) | `web/portfolio/` (React) · สำรอง `ui/learning/portfolio.js` ปิดด้วย `BAAI_LEGACY_PAGES=portfolio` หรือ `?ui=legacy` |
| `#leaderboard` | `web/leaderboard/` (React) · สำรอง `ui/help/leaderboard.js` ปิดด้วย `BAAI_LEGACY_PAGES=leaderboard` |
| `#members` (รายชื่อสมาชิก) | `web/members/` (React) · สำรอง `directory()` ใน `ui/collab/notices.js` ปิดด้วย `BAAI_LEGACY_PAGES=members` |
| `#profile` (ดูและแก้โปรไฟล์) | `web/profile/` (React) · สำรอง `profileView` ใน `ui/learning/profile.js` ปิดด้วย `BAAI_LEGACY_PAGES=profile` |
| `#notifications` (รายการแจ้งเตือนและตั้งค่า) | `web/notifications/` (React) · สำรอง `noticeContent` ใน `ui/collab/notices.js` ปิดด้วย `BAAI_LEGACY_PAGES=notifications` ปุ่มอ่าน/ล้าง/บันทึกและลิงก์แจ้งเตือนยังเป็นของโครงหน้า (อ่าน `data-action`, `data-notice`, `#notice-settings`) |
| `#skills` (รายการ หัวข้อ ความพร้อม) | `web/skills/` (React วาดจาก `state`) · สำรอง `skills()` ใน `ui/skills/skills.js` ปิดด้วย `BAAI_LEGACY_PAGES=skills` · ตัวช่วยร่วมของ React อยู่ `web/shared/kit.tsx` · พื้นที่ทำงาน/ไฟล์แนบ/ผลรายคน/ถังขยะเป็นช่องว่างที่โครงหน้าเติมหลังวาด (`loadStateParts`) |
| `#ndp` (กระดาน รายการ หัวข้อ) | `web/ndp/` (React วาดจาก `state`) · สำรอง `ndp()` ใน `ui/ndp/ndp.js` ปิดด้วย `BAAI_LEGACY_PAGES=ndp` · แผง “บทเรียนจากงาน” ใช้ `WorkKnowledge` ใน `web/shared/kit.tsx` |
| `#ctc` (รอบรายงาน หัวข้อรอบ พื้นที่ไซต์ ตารางตามรอบ) | `web/ctc/` (React วาดจาก `state`) · สำรอง `ctc()` ใน `ui/ctc/ctc.js` ปิดด้วย `BAAI_LEGACY_PAGES=ctc` |
| `#trash` (ถังขยะของฉัน/ของทีม) | `web/trash/` (React ผ่าน `loadReactSection`) · สำรอง `trashLoad` ใน `ui/admin/trash.js` ปิดด้วย `BAAI_LEGACY_PAGES=trash` · ฟอร์มกรองและปุ่มกู้คืนยังเป็นของโครงหน้า |
| `#help` (ค้นหาคน คำขอเข้า คำขอที่ส่ง) | `web/help/` (หน้าจาก `state` + ผลค้นหาคนผ่าน `loadReactSection` ชื่อ `finder`) · สำรอง `help()`/`finderResults` ใน `ui/help/help.js` ปิดด้วย `BAAI_LEGACY_PAGES=help,finder` · ฟอร์มและปุ่มเปลี่ยนสถานะเป็นของโครงหน้า |
| `#community` (รายการกระทู้ หมวด กรอง กระทู้เดียวพร้อมคำตอบ) | `web/community/` (React ผ่าน `loadReactSection`) · สำรอง `communityList`/`communityThread` ใน `ui/community/community.js` ปิดด้วย `BAAI_LEGACY_PAGES=community` · หัวหน้าหน้า เมนู ⋯ ฟอร์มและปุ่มเป็นของโครงหน้า |
| `#knowledge`, `#aar`, `#my-knowledge` (รายการ ตัวกรอง โพสต์เดียว ความคิดเห็น) | `web/knowledge/` (React ผ่าน `loadReactSection`) · สำรอง `knowledgeList`/`knowledgeDetail` ใน `ui/knowledge/knowledge.js` ปิดด้วย `BAAI_LEGACY_PAGES=knowledge` · แผนที่หัวข้อ เรื่องที่เกี่ยวข้อง ไฟล์แนบ ปุ่มถูกใจ/บันทึก/ความคิดเห็น และตัวแก้โพสต์เป็นของโครงหน้า |
| `#admin` (หน้าแรก, รายการทุกโมดูล, ประวัติ, สถานะระบบ) | `web/admin/` (ข้อมูลที่เชลล์ดึงแล้ววาดลง `#admin-content`) · สำรองฟังก์ชัน html เดิมใน `ui/admin/admin.js` ปิดด้วย `BAAI_LEGACY_PAGES=admin` · หน้า team, logs และกล่องโต้ตอบ/คำสั่ง (`data-adm`) ยังเป็นของเชลล์ |
| `#guide` (วิธีใช้: อยากทำอะไร, แต่ละหน้า, ค้นชื่อปุ่ม, บทความ) | `web/guide/` (หน้าจาก `state`; เนื้อหาบทความและบทเรียนเป็นของเชลล์ ส่งเข้าเป็น props) · สำรอง `guidePage()` ใน `ui/guide/help-centre.js` ปิดด้วย `BAAI_LEGACY_PAGES=guide` · ตัวโค้ช/บทเรียน (`coach.js`, `lessons.js`) อยู่ใน ruling ของเชลล์ |
| ตั้งค่าทีม (`#overview?settings=1`) | `web/settings/` (เนื้อหาที่เชลล์ดึง `/api/settings` แล้ววาดลง `#settings-content`; หัวเรื่องและฟอร์มเป็นของเชลล์) · สำรอง `settingsContent()` ปิดด้วย `BAAI_LEGACY_PAGES=settings` |
| `#report` (แจ้งปัญหา) | `web/report/` (หน้าจาก `state`) · สำรอง `reportPage()` ใน `ui/learning/profile.js` ปิดด้วย `BAAI_LEGACY_PAGES=report` · ข้อความที่คัดลอกสร้างโดยเชลล์ตอนกดส่ง |
| `#learning` (การเรียนรู้: พอร์ต ระเบียน ตารางแชร์ timeline รายเดือน) | `web/learning/` (โครงหน้าจาก `state` + ส่วนที่เชลล์ดึงข้อมูลแล้ววาดลงช่อง) · สำรอง `learning()` ใน `ui/learning/learning.js` ปิดด้วย `BAAI_LEGACY_PAGES=learning` (พอร์ตแยกปิดได้ด้วย `portfolio`) |
| `#overview` (ภาพรวม การ์ดเริ่มต้น แบนเนอร์คำขอ บล็อกตามลำดับที่ปรับเอง) | `web/overview/` (หน้าจาก `state`) · สำรอง `overview()` ใน `ui/home/home.js` ปิดด้วย `BAAI_LEGACY_PAGES=overview` · ความรู้ล่าสุดและตัวเลขภาพรวมเป็นของโครงหน้า |
| ฟอร์มการ์ดผลงาน, ขอคำปรึกษา, ถังขยะ, ตั้งกติกาคะแนน | โครงหน้าเดิม (React ส่ง `data-action` ให้โครงหน้าเปิดหน้าต่าง) |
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

**วัดซ้ำ 8 ธ.ค. 2569 หลังย้ายครบทุกเส้นทาง (ภาพรวมเป็น React จึงโหลด bundle ตั้งแต่เปิดแอป):** เปิด `#calendar` เดสก์ท็อป 55 → 66 ms, มือถือจำลอง CPU ช้า 4 เท่า 176 → 225 ms, กดเมนู 26 → 28 / 51 → 58 ms, เปลี่ยนเดือน 14 → 14.4 / 16.1 → 16.2 ms; สคริปต์โครงหน้า 101.3 → 106.0 KB, CSS 14.9 → 15.0 KB, React bundle 105.7 KB (Brotli, ระดับสูงสุดของสคริปต์วัด)

\* บีบอัดด้วยระดับสูงสุดในสคริปต์วัด หน่วย 1 KB = 1,000 ไบต์ server จริงบีบ asset ด้วยระดับ 9 ตัวเลขจึงต่างจากรายงานก่อนหน้า

**ข้อสังเกต:** หน้าที่ไม่ใช่ปฏิทินแทบไม่เปลี่ยน แต่การเปิดปฏิทินครั้งแรกต้องโหลดเพิ่มราว 69 KB (ส่วนใหญ่คือ React) และช้าลงบนเครื่องช้า บนเครือข่ายมือถือที่ช้าจะเห็นชัดกว่าตัวเลขนี้ ต้องวัดบน UAT จุดคุ้มคือเมื่อมีหลายหน้าใช้ bundle เดียวกัน ถ้า UAT พบว่าการเปิดครั้งแรกช้าหรือทัวร์ขั้นแรกขึ้นว่าไม่พบจุดชั่วขณะ ทางแก้ที่เตรียมไว้คือโหลด bundle ตอนเครื่องว่างหลังหน้าแรกแสดง (ยังไม่ได้ทำ แลกกับการโหลด 69 KB แม้ไม่เปิดปฏิทิน)

**ผลเทียบพฤติกรรม:** 11 รูปแบบ URL × 3 บทบาท ที่จอ 1440 และ 390 และอีกหนึ่งรอบในเขตเวลานิวยอร์ก ได้ element, class, ข้อความ, ลิงก์, ชื่อที่ screen reader อ่าน และตำแหน่งบนจอตรงกับหน้าเดิม รายการปฏิทินตรงกันทุกช่อง ความต่างภายในที่ตั้งใจ: ตัวกรองใน React ไม่ใช้ `data-filter`, `data-jump`, `data-cal-who` (React จัดการเอง)

**พฤติกรรมที่ต่าง:** เปิดปฏิทินครั้งแรกจากหน้าอื่นจะเห็น “กำลังเปิดปฏิทิน…” ชั่วขณะระหว่างโหลด bundle

**ปัญหาที่พบระหว่างย้ายและแก้ก่อนส่ง:** deep link `#calendar` ค้างที่หน้าโหลด (ลำดับไฟล์ใน build), วาดทั้งหน้าซ้ำเมื่อ bundle มาถึง, ทัวร์เสีย focus คีย์บอร์ดเมื่อหน้าปฏิทินมาถึงช้ากว่าการ์ด (แก้ใน `ui/guide/coach.js` มีเทสต์), types สถานะคำขอช่วยงานไม่ตรง API

## 6. ลำดับย้ายส่วนที่เหลือ

**ตัวเชื่อมกลาง:** หน้าที่ข้อมูลโหลดแยกจากโครงหน้า (พอร์ต, อันดับ) ใช้ `loadReactSection` ใน `ui/core/react-sections.js`: โครงหน้าโหลดข้อมูลเอง (error, retry, session หมดอายุเหมือนเดิม) แล้วส่งให้ `web/<หน้า>/` มีทางกลับครบสามทางโดยไม่ต้องเขียนซ้ำ **ข้อสังเกตจากการย้าย:** ฟอร์มกลางทั้งหมด (`formDialog`, `field`, ...) สร้าง HTML เป็นสตริงและ 50 จุดเรียกใช้ จึงย้ายเป็นชุดสุดท้ายพร้อมโครงหน้า ส่วนหน้าอ่านที่เปิดฟอร์มด้วย `data-action` ย้ายก่อนได้ (ลำดับจริงจึงต่างจากตารางเล็กน้อย)

ย้ายทีละหน้า ผ่านเกณฑ์ข้อ 7 แล้วจึงเริ่มหน้าถัดไป

| ลำดับ | ส่วน | เหตุผล / ความเสี่ยง |
|---|---|---|
| 1 ✅ | พอร์ต (`ui/learning/portfolio.js`, 300 บรรทัด) ย้ายแล้ว 6 ธ.ค. 2569: ร่างของตัวแต่งอยู่ใน `web/portfolio/draft.ts` (ระดับโมดูล) จึงอยู่รอดเมื่อโครงหน้าวาดใหม่; ข้อมูลโหลดโดยโครงหน้าเดิม (error, retry, session หมดอายุเหมือนเดิม) ส่ง `request` ของโครงหน้าให้ `web/shared/api.ts` | ดูแลยาก มีสถานะร่างในหน้า ขอบเขตชัด มีเทสต์ของตัวเอง **หน้าแรกที่ React ต้องเขียนข้อมูล:** เพิ่ม API client ที่มี type ใช้ session และข้อความผิดพลาดเดิม พร้อม `worker/learning/portfolio.js` เป็น TS |
| 2 | ฟอร์มกลาง (`ui/core/forms.js`, `dialogs.js`, `submit.js`) และหน้าต่างรายการปฏิทิน | ทุกหน้าพึ่งส่วนนี้ ย้ายแล้วจึงลบ `ui/calendar/calendar.js` ได้ (ร่วมกับข้อ 3) |
| 3 | ภาพรวม | ใช้ model ปฏิทินเดียวกัน |
| 4 | อัปเดตไซต์ CTC และพื้นที่ทำงานร่วม | หน้าที่ใช้ประจำ มีสิทธิ์หลายระดับ |
| 5 | คลังความรู้และตัวเขียน | ใหญ่ที่สุด (ราว 900 บรรทัด) ย้ายหลังมีแบบฟอร์ม React ที่นิ่ง |
| 6 | NDP, ทักษะ, ชุมชน, หาคนช่วย | ขนาดเล็กถึงกลาง |
| 7 | Admin Center, ถังขยะ, ศูนย์วิธีใช้ | คนใช้น้อยหรือผูกกับทุกหน้า ย้ายท้ายสุดพร้อม router และโครงหน้า |

Backend ย้ายครบแล้วทั้งชุด (ไม่ต้องตามหน้า) `types/worker-scope.d.ts` เหลือเฉพาะประกาศที่จำเป็น: ชนิดกลาง (Row, Database ฯลฯ), ค่าที่ build ฝังให้ (`HTML`, `JS`, `MEDIA`, `BUILD_ID`) และฟังก์ชันของไฟล์ที่เป็น module (`index.ts`, `calendar.ts` มี `export`/`import` จึงไม่เป็น global)

## 7. เกณฑ์ผ่านของหนึ่งหน้า

1. เทียบ element ข้อความ ลิงก์ ตำแหน่ง กับหน้าเดิมทุกบทบาท สองขนาดจอ (แบบ `tests/calendar-react-browser.test.mjs`)
2. เทสต์เบราว์เซอร์เดิมผ่านทั้งสองชุด: ปกติ และ `BAAI_TEST_LEGACY=1`
3. คีย์บอร์ด focus, Back, ทัวร์ และคู่มือปุ่ม (`tests/guide.test.mjs` อ่าน `web/` ด้วย)
4. `npm run typecheck`, `npm test`, `npm run test:pg` (ถ้าแตะ server), `npm run build:uat`, ซ้อม image
5. มีทางกลับและชื่อหน้าใน `BAAI_LEGACY_PAGES`

## 8. ตรวจบนเครื่องแล้ว / ยังรอ Azure UAT

บนเครื่องเท่านั้น: ข้อมูลสมมติ, Chrome, PGlite และ PostgreSQL ใน Docker, image `linux/amd64`

ยังรอ UAT: เข้าระบบด้วย Entra แล้วเปิดลิงก์ `#calendar` ตรง ๆ, ข้อมูลจริงจำนวนมาก, ความเร็วผ่านเครือข่ายและ proxy ของบริษัท, Safari และมือถือจริง, ลองตั้ง `BAAI_LEGACY_PAGES` บน App Service

## Ruling: the shell stays host JavaScript until UAT

The router, events, forms, dialogs and `ui/core/react-sections.js` stay in `ui/*.js`, like the old screens. They are what makes the three rollbacks work (the setting, `?ui=legacy`, and the automatic fallback when the bundle does not load), and React pages already use them through `data-action`, `data-filter` and `[data-*]` leaves. Moving them into React would remove that rollback. Revisit after UAT, when the old screens are retired.
