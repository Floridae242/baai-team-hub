# คู่มือเริ่มพัฒนา

## รันและทดสอบ

ต้องใช้ Node.js 24+ รันจากโฟลเดอร์ `app/`

| ต้องการ | คำสั่ง |
| --- | --- |
| ติดตั้ง | `npm ci` |
| เปิดชุดทดลอง (ข้อมูลสมมติ สลับบัญชีได้) | `npm run dev` → `http://localhost:4173` |
| เปิดระบบเปล่า เข้าด้วย Google | `npm run start:fresh` (ต้องมี `.local/google.env` ตาม `google.env.example`) |
| ตรวจ type (`web/`, `shared/types/`, `worker/**/*.ts`) | `npm run typecheck` |
| ทดสอบเบราว์เซอร์กับหน้าเดิมของหน้าที่ย้ายแล้ว | `BAAI_TEST_LEGACY=1 node --test --test-concurrency=1 tests/views-browser.test.mjs tests/flex-browser.test.mjs` |
| build แล้วทดสอบ API และตรรกะ | `npm run build && npm test` (`npm test` ไม่ build ให้) |
| ทดสอบในเบราว์เซอร์ (ราว 10 นาที) | `npm run build && npm run test:ui` |
| ทดสอบกับ PostgreSQL จริง (ต้องมี Docker) | `npm run test:pg` |
| สร้างรุ่น UAT และตรวจว่าไม่มีของทดลอง | `npm run build:uat` → `dist-uat/` (Dockerfile ใช้คำสั่งนี้) |

อย่า build ขณะเทสต์กำลังรัน เพราะ build ลบโฟลเดอร์ผลลัพธ์ก่อน

## แผนที่โฟลเดอร์

ชื่อโฟลเดอร์ฟีเจอร์ตรงกันทั้ง `ui/` และ `worker/`

| โฟลเดอร์ | `ui/` (หน้าเว็บ) | `worker/` (API และสิทธิ์) |
| --- | --- | --- |
| `core` | โครงหน้า สถานะ คำขอ ฟอร์ม ปุ่มและ event กลาง Login | ตรวจข้อมูลเข้า ตัวตน สิทธิ์ การอ่านสถานะทีม ไฟล์ SAP Hub |
| `home` | หน้าภาพรวม | – |
| `knowledge` | คลังความรู้ ตัวเขียน ถูกใจ/ความคิดเห็น แผนที่หัวข้อ | ค้นและบันทึกโพสต์ ถูกใจ/ความคิดเห็น สรุป |
| `ctc` | รอบรายงาน ไซต์ ประวัติรอบ | บันทึกรายงานรอบ |
| `ndp` · `skills` | ข้อเสนอ · ทักษะ | บันทึกและกติกา |
| `calendar` | ปฏิทิน (อ่านจากข้อมูลทีมที่โหลดแล้ว) | – |
| `community` | กระทู้และตัวกรอง | กระทู้และคำตอบ |
| `collab` | พื้นที่ทำงานร่วม แจ้งเตือน ไฟล์แนบ | เหมือนกัน |
| `learning` | การเรียนรู้ พอร์ต โปรไฟล์ | เหมือนกัน |
| `help` | หาคนช่วย อันดับ | คำขอ ค้นคน คะแนน |
| `guide` | ศูนย์วิธีใช้ บทความรายปุ่ม และ “สอนฉันทำ” | – |
| `settings` | ตั้งค่าทีม ปรับมุมมอง | สมาชิก ไซต์ รอบ ค่าที่ปรับได้ |
| `admin` | Admin Center ถังขยะ Log | เหมือนกัน |
| `styles` | CSS กลาง (`spacing.css` ต้องอยู่ท้ายสุด) | – |

`web/` คือหน้าที่ย้ายเป็น React + TypeScript (ตอนนี้ `web/calendar/`) ใช้ `import` ตามปกติ Vite รวมเป็นไฟล์เดียว โครงหน้าเรียกผ่าน `ui/calendar/react.js` · `shared/types/` คือ types ของ API · ดู [การย้าย Tech Stack](stack-migration.md)

`worker/index.js` คือทางเข้า (ไฟล์สาธารณะ ตัวตน สมาชิก ข้อผิดพลาด) · `worker/routes.js` บอกว่าที่อยู่ไหนเรียกฟังก์ชันไหน ·
`shared/` ใช้ทั้งสองฝั่ง · `db/` การเชื่อมต่อและ migrations · `server.mjs` ตัวรันบน Azure

## กติกาของการ build ที่ต้องรู้ก่อนแก้

- `scripts/sources.mjs` คือรายการและ **ลำดับ** ของไฟล์ทั้งหมด ไฟล์ใหม่ต้องเพิ่มที่นี่ (`tests/structure.test.mjs` ล้มถ้าลืม)
- ไฟล์ `.ts` ใน `worker/` อยู่ใน scope เดียวกับ JavaScript (build ตัดเฉพาะ type) ใช้ได้แค่ `import type` ฟังก์ชัน JavaScript ที่เรียกต้องประกาศใน `types/worker-scope.d.ts`
- ไฟล์ฝั่งเดียวกันถูกต่อเป็น scope เดียว ไม่มี `import`/`export` ชื่อระดับบนสุดซ้ำกันจะทับกันเงียบ ๆ (`tests/uat.test.mjs` กันไว้ฝั่ง `ui/`)
- ค่า `const` ที่ใช้ตอนโหลดต้องอยู่ในไฟล์ที่มาก่อน และลำดับการผูก event เป็นไปตามลำดับไฟล์
- `core/modes-dev.js` มีเฉพาะรุ่นพัฒนา `core/modes-uat.js` เป็นตัวแทนในรุ่น UAT ฟังก์ชันต้องมีครบทั้งคู่
- CSP ห้าม `style="..."` ใน HTML ใช้ class

## จะแก้อะไร เริ่มตรงไหน

- **หน้าจอ:** `ui/<ฟีเจอร์>/` ปุ่มใช้ `data-action` ผูกใน `ui/core/events.js` ฟอร์มเปิดจากตาราง `forms` ใน `ui/core/dialogs.js` และส่งใน `ui/core/submit.js`
- **API ใหม่:** เพิ่มฟังก์ชันใน `worker/<ฟีเจอร์>/` แล้วเพิ่มที่อยู่ใน `worker/routes.js` ตรวจข้อมูลด้วย `worker/core/input.js` ตรวจสิทธิ์ด้วย `requireActor`/`isManager` (`worker/core/queries.js`) และจำกัด `team_id` ทุก query
- **หน้าใหม่ที่ต้องโหลดข้อมูล:** เพิ่มใน `render` (`ui/core/render.js`) และใช้ `loadExtra` จะได้การยกเลิกคำขอเก่าและข้อความผิดพลาด

## ตามเส้นทางจริง 3 งาน

**ค้นบทเรียน**
1. ฟอร์มค้นหาใน `ui/knowledge/knowledge.js` (`data-knowledge-search`)
2. `ui/core/events.js` (submit) เปลี่ยนที่อยู่เป็น `#knowledge?q=…`
3. `ui/core/render.js` → `knowledgeEndpoint` → `GET /api/knowledge`
4. `worker/index.js` ยืนยันตัวตนและสมาชิก → `worker/routes.js` → `listKnowledge` (`worker/knowledge/knowledge.js`) เห็นเฉพาะทีมตัวเองและโพสต์ที่มีสิทธิ์
5. เทสต์: `tests/knowledge.test.mjs`, `tests/ux-polish.test.mjs`

**ส่งอัปเดตไซต์ CTC**
1. ปุ่ม “เขียนอัปเดต” `ui/ctc/ctc.js` → `updateForm` (`ui/core/forms.js`)
2. ส่งใน `ui/core/submit.js` → `POST /api/periods/:id/update`
3. `worker/routes.js` → `saveUpdate` (`worker/ctc/updates.js`)
4. สิทธิ์: `readItem` และ `periodAccess` (`worker/core/queries.js`) ผู้ดูแลไซต์หรือผู้จัดการ, รอบที่ยกเว้นหรืออยู่ในถังขยะเขียนไม่ได้, `version` กันเขียนทับ
5. เทสต์: `tests/worker.test.mjs`, `tests/browser.test.mjs`, `tests/interaction-browser.test.mjs`

**ลบและกู้คืนโพสต์**
1. ปุ่มจาก `trashButton` (`ui/admin/trash.js`) → `trashDialog` แสดงผลกระทบ
2. `POST /api/trash/delete` · `POST /api/trash/restore`
3. `deleteItem` / `restoreItem` (`worker/admin/trash.js`) ผู้จัดการหรือเจ้าของ เจ้าของกู้คืนของที่ตัวเองลบได้ภายใน 30 วัน (`trashDays`) มีประวัติทุกครั้ง
4. เทสต์: `tests/trash.test.mjs`, `tests/trash-browser.test.mjs`

## จุดที่เคยทำให้แก้ยาก และที่ยังเหลือ

แก้แล้วรอบนี้ (5 ธ.ค. 2569):
- `app.js` ไฟล์เดียวรวมการเปลี่ยนหน้า การแสดงผล ฟอร์ม และการกดปุ่มของหลายฟีเจอร์ → แยกเป็น `state`, `notice`, `render`, `dialogs`, `events`, `submit`
- `views.js` และ `worker/actions.js` รวมหลายฟีเจอร์ → แยกตามฟีเจอร์
- ลำดับ build ซ่อนอยู่ในสคริปต์ build → รวมไว้ที่ `scripts/sources.mjs` พร้อมเทสต์

การตั้งค่า local กับ UAT แยกกันอยู่ก่อนแล้ว (`core/modes-*.js`, `dist/` กับ `dist-uat/`, `.local/`)

ยังเหลือ ควรทำเป็นงานแยก:
- **scope เดียวร่วมกัน:** `render.js`, `events.js`, `submit.js` ยังรู้จักทุกฟีเจอร์ การเปลี่ยนเป็น ES modules (`import`/`export`) จะเห็น dependency จริง แต่ต้องเปลี่ยนวิธีรวมไฟล์ฝั่งหน้าเว็บและ server และ build UAT ใหม่ทั้งชุด จึงต้องทดสอบ UAT ซ้ำ ไม่ควรทำคาบเกี่ยวกับรอบ UAT แรก
- **กติกาเขียนสองที่:** รายชื่อหน้าที่ปรับมุมมองได้ (`viewPageNames` ใน `ui/settings/flex.js` กับ `viewPages` ใน `worker/settings/preferences.js`) และบทบาทผู้จัดการ (`isManager` ใน `ui/core/common.js` กับ `worker/core/queries.js`) แก้ต้องแก้ทั้งคู่ ฝั่ง server เป็นตัวตัดสินสิทธิ์ ย้ายไป `shared/` ได้ทีละรายการ

## แก้ปุ่มแล้วต้องแก้คู่มือในงานเดียวกัน

| ไฟล์ใน `ui/guide/` | หน้าที่ |
| --- | --- |
| `topics-*.js` | บทความ หนึ่งเรื่องต่อหนึ่งงาน `buttons` คือชื่อตามที่เห็นบนจอ (`*` แทนส่วนที่เปลี่ยน) `hooks` ผูกกับ `data-action` และตัวอื่นในซอร์ส `who` คือ `manager`, `admin` หรือ `lead` |
| `lessons.js` | ทัวร์กดตาม ขั้นแรกต้องมี `go` ขั้นที่มีผลจริงชี้อย่างเดียว ไม่ใส่ `click` |
| `help-centre.js` | หน้า “วิธีใช้” และลิงก์ท้ายหน้า (`#guide?page=…`, `?tab=buttons`, `?topic=…`) |
| `coach.js` | กล่องผึ้ง |

รายการตรวจเมื่อเพิ่ม ลบ หรือเปลี่ยนชื่อปุ่ม ช่อง หรือหน้า:

1. แก้บทความใน `topics-*.js` (`buttons`, `hooks`, ขั้นตอน, ผลหลังทำ, เหตุที่ไม่เห็นปุ่ม) ตรวจพฤติกรรมจริงก่อนเขียน
2. ถ้าทัวร์ชี้ปุ่มนั้น แก้ `target` และข้อความใน `lessons.js`
3. `npm run build && npm test` (`tests/guide.test.mjs` ล้มเมื่อปุ่มในซอร์สไม่มีบทความ)
4. `node --test --test-concurrency=1 --test-timeout=300000 --test-force-exit tests/guide-browser.test.mjs tests/uat-browser.test.mjs` (ชื่อบนจอ เปิดคู่มือรายหน้า เดินทุกบทเรียน และทัวร์ไม่บันทึกแทนผู้ใช้)
5. `npm run guide:coverage` แล้วดู [ตารางความครอบคลุม](guide-coverage.md) หัวข้อท้ายต้องเป็น “ไม่มี”
6. หน้าใหม่: เพิ่มใน `guidePageNames` และ `topicRoutes`

คู่มือผู้ใช้เขียนเฉพาะสิ่งที่รุ่น UAT เปิดใช้ ปุ่มเฉพาะ local/test อยู่ใน `ui/core/modes-dev.js`: ตัวเลือก “บัญชีทดลอง” แถบข้อมูลทดลอง ปุ่มเข้าด้วยบัญชีทดลองหรือ Google

## อ่านต่อ

- สิทธิ์ตามบทบาท: [collaboration.md](collaboration.md), [admin-center.md](admin-center.md), [flexibility-roles.md](flexibility-roles.md)
- ฐานข้อมูล: หัวข้อ “ฐานข้อมูล” ใน [README](../README.md) และ `db/migrations/` (ไฟล์ที่รันแล้วห้ามแก้ ให้เพิ่มไฟล์ใหม่)
- Deploy UAT: [deploy-uat.md](deploy-uat.md), [ที่มาของข้อมูลแต่ละหน้า](uat-data-sources.md)
- ความเร็ว: [หน้าเว็บ](performance-ux.md), [API และฐานข้อมูล](backend-performance.md) · สถานะล่าสุด: [PROJECT_STATUS.md](PROJECT_STATUS.md)
