# BAAI Team Hub

Knowledge Hub ให้สมาชิก BAAI ของ ZyGen แชร์ Insight, Research, POC และ AAR ค้นบทเรียน เปิดเอกสารต้นฉบับ และรู้ว่าควรถามใคร เริ่มจาก **ภาพรวม**, **คลังความรู้**, **AAR** และ **รายการของฉัน** งานชุมชน รายงานไซต์ CTC ข้อเสนอ NDP และการประเมินทักษะยังเปิดได้ตามสิทธิ์ โหมดทดลองเปิดเมนูเหล่านี้ไว้ ทีม BAAI กำหนดลำดับการนำไปใช้ในรอบนำร่อง

แอปใช้ JavaScript รันบน Node.js (กำลังย้ายเป็น TypeScript และ React ทีละหน้า เริ่มที่ปฏิทินงาน) และเก็บข้อมูลใน PostgreSQL (โหมดทดลองและชุดทดสอบใช้ PGlite ซึ่งเป็น PostgreSQL ที่รันในโปรเซสเดียวกัน) ปลายทางที่เตรียมไว้คือ Azure ยังไม่ได้ deploy จริง ยังไม่ได้เชื่อมต่อ SQL Server ข้อมูลอยู่ในขอบเขต membership และใช้ทีม `baai` เป็นค่าเริ่มต้น

## สถานะส่งมอบ

ชุดส่งมอบรวมซอร์สโค้ด migration ข้อมูลสมมติ และค่าตั้งต้นสำหรับโฮสติ้ง ใช้การทดลองในเครื่องตรวจเส้นทางสมาชิกก่อนนำร่อง การเปิดใช้ด้วยบัญชีบริษัทต้องให้ IT อนุมัติ tenant, HTTPS, ฐาน PostgreSQL, คีย์ SAP และรายชื่อสมาชิก แล้วทดสอบการลงชื่อเข้าใช้กับบริการจริง

- [สถานะโปรเจกต์และประวัติการเปลี่ยนแปลง](docs/PROJECT_STATUS.md)
- [คู่มือ Deploy รุ่น UAT สำหรับ DevSecOps](docs/deploy-uat.md) และชื่อตัวแปรใน `deploy.env.example`
- [เริ่มใช้ Hub สำหรับสมาชิก Team Lead และผู้ดูแล](docs/getting-started.md)
- [คู่มือนำร่องสำหรับสมาชิก หัวหน้า และผู้ดูแล](docs/pilot-guide.md)
- คู่มือผู้ใช้อยู่ในเว็บที่เมนู **วิธีใช้** และลิงก์ “วิธีใช้หน้านี้” ท้ายทุกหน้า สำหรับ Dev ดู [ตารางความครอบคลุมปุ่ม](docs/guide-coverage.md)
- [Admin Center: หน้าที่ใช้ได้และตารางสิทธิ์](docs/admin-center.md)
- [คู่มือปฏิบัติการ staging, production และ rollback](docs/operations.md)
- [ผลตรวจ UX/UI ก่อนและหลังปรับ](docs/ux-review.md)
- [แผนเก็บ baseline และขยายการใช้งาน](docs/scale.md)

## ทดลองในเครื่อง

ต้องใช้ Node.js 24 ขึ้นไป รันจากโฟลเดอร์แอป `app/` ใน workspace หรือ `baai-team-hub/` หลังแตกไฟล์ ZIP

```sh
npm ci
npm run dev
```

เปิด [http://localhost:4173](http://localhost:4173) เลือกบัญชีจากตัวเลือก **บัญชีทดลอง** เพื่อดูสิทธิ์ของสมาชิก หัวหน้า ผู้ดูแล หรือสมาชิกคนที่สอง ชื่อลูกค้า ไซต์ และสมาชิกทั้งหมดเป็นข้อมูลสมมติ ข้อมูลที่บันทึกจะอยู่ในโฟลเดอร์ `.local/demo-pg` และคงอยู่หลังรีเฟรชหรือเปิดโปรแกรมใหม่ หากต้องการเริ่มชุดข้อมูลทดลองใหม่ ใช้โฟลเดอร์ชื่ออื่น โฟลเดอร์หนึ่งเปิดได้ทีละโปรเซส (มีไฟล์ `.lock` กันไว้) และให้หยุดด้วย Ctrl+C

```sh
BAAI_DEMO_DB=.local/second-demo-pg PORT=4174 npm run dev
```

- **สมาชิก** อ่านความรู้ที่เผยแพร่ จัดการโพสต์ของตัวเอง เพิ่มไซต์และข้อเสนอ NDP ได้ทุกบทบาทเมื่อเป็นสมาชิก BAAI ที่เปิดใช้งาน และประเมินทักษะตามหัวข้อที่เปิด
- **ผู้รับผิดชอบไซต์** ใช้บัญชีสมาชิกที่ได้รับมอบหมายเพื่อส่งหรือแก้รายงานของไซต์นั้น ผู้ดูแลและหัวหน้าทีมส่งหรือแก้แทนได้ทุกไซต์ที่เปิดใช้งาน เปิดหน้า CTC เลือกไซต์ แล้วเลือกรอบในรายการประวัติ
- **หัวหน้าทีม** ดูภาพรวมการแชร์ของทีม จัดการหัวข้อทักษะ และดูผลรายคนในรายละเอียดหัวข้อ
- **ผู้ดูแลและหัวหน้าทีม** ดูแลเนื้อหาและแท็กจาก **Admin Center** เรื่องสมาชิก ประวัติ ส่งออก และระบบเป็นของผู้ดูแล เซิร์ฟเวอร์ทดลองรับคำขอบน loopback

ทดลองค้น `Power BI` หรือ `DAX` ใน **คลังความรู้** แล้วกรองเป็น **AAR** เปิดบทเรียนตรวจยอดขายเพื่ออ่านวิธีตรวจ ดูผู้ติดต่อ และเปิดเอกสาร AAR สมมติในแท็บใหม่ที่ `/demo-sources/aar-power-bi` ตัวอย่างเก็บ URL บน `example.com` แล้วแปลงเป็นเส้นทางนี้เฉพาะโหมดทดลอง ทดสอบสุขภาพเซิร์ฟเวอร์ด้วย `curl -fsS http://localhost:4173/api/health`

สำหรับงานเดิม เริ่มจาก **งานที่ฉันต้องทำ** ในหน้าภาพรวมเพื่อเปิดรอบของไซต์ที่รับผิดชอบหรือทักษะที่ยังไม่ได้ประเมิน หน้า CTC, NDP และทักษะมีช่องค้นหา เมื่อกลับจากรายละเอียดหรือรีเฟรช ระบบเก็บคำค้นและตัวกรองไว้ด้วย

ฟอร์มสร้างรอบใช้เวลา Asia/Bangkok กำหนดส่งและเวลาบันทึกเก็บเป็น UTC โดยคงวันเริ่ม–สิ้นสุดรอบและวันติดตามเป็นวันตามปฏิทิน หัวข้อที่ปิดแล้วเปิดดูย้อนหลังได้ตามสิทธิ์ และสิ้นสุดการรับหรือแก้คำตอบ เมื่อส่งรายงาน CTC ซ้ำด้วยข้อมูลเดียวกัน ระบบคืนรายการเดิม การแก้รายงาน ข้อเสนอ และหัวข้อใช้เวลาแก้ไขล่าสุดตรวจความขัดแย้งก่อนบันทึก

## build สำหรับ UAT

`npm run build:uat` สร้าง `dist-uat/` ที่เข้าใช้ได้ด้วย Microsoft Entra เท่านั้น ไม่มีบัญชีทดลอง Google หรือหน้าตัวอย่าง และรันตัวตรวจต่อท้าย Dockerfile ใช้คำสั่งนี้ `npm run build` และ `npm run dev` ยังเป็นรุ่นสำหรับพัฒนา ดู[ที่มาของข้อมูลแต่ละหน้า](docs/uat-data-sources.md)

## TypeScript และ React (กำลังย้ายทีละหน้า)

หน้า **ปฏิทินงาน** เป็น React + TypeScript (`web/`) และโค้ดฝั่ง server ของปฏิทินเป็น TypeScript (`worker/calendar/`) หน้าอื่นยังเป็น JavaScript เดิม `npm run build`, `npm run dev` และ `npm run build:uat` สร้างทั้งสองส่วนด้วยคำสั่งเดียว ตรวจ type ด้วย `npm run typecheck` (`build:uat` รันให้ `build` และ `dev` ไม่รัน) อ่านสถานะ แผนที่ระบบ วิธีกลับหน้าเดิม และลำดับถัดไปที่ [docs/stack-migration.md](docs/stack-migration.md)

## ทดสอบและตรวจ build

```sh
npm run build
node scripts/validate-artifact.mjs
npm test
npm run test:pg   # ต้องเปิด Docker: ทดสอบ API และการเขียนพร้อมกันบน PostgreSQL 18
npx playwright install chromium
npm run test:ui
```

`npm test` ทดสอบ API กับ PostgreSQL (PGlite) เช็กสิทธิ์รายทีม การเขียนข้ามทีม การส่งซ้ำ ระดับ 0 รอบทับกัน เวลาไทย migration และการคงข้อมูลหลังเปิดฐานข้อมูลใหม่ และเส้นทาง Knowledge Hub เช่น ฉบับร่าง การเผยแพร่ การค้น การจัดเก็บ และการแยกสิทธิ์ รวมถึงการนับการแชร์รายคนตามเดือนเวลาไทยและสิทธิ์พอร์ตการเรียนรู้ รวมถึง `tests/social.test.mjs`, `tests/google.test.mjs` และบนเบราว์เซอร์ `tests/social-browser.test.mjs`, `tests/google-browser.test.mjs` ส่วน `npm run test:ui` ใช้ Chromium ทดสอบบนจอเดสก์ท็อปและมือถือ รวมถึงการรีเฟรชหลังบันทึกและการคงค่าฟอร์มเมื่อเซิร์ฟเวอร์ปฏิเสธข้อมูล ถ้าใช้ Chrome ที่ติดตั้งไว้แล้ว สามารถตั้ง `BAAI_CHROME_PATH` เป็นพาธโปรแกรมได้

## สัญญา API และสิทธิ์

เว็บเรียก API แบบ JSON จาก origin เดียวกัน โดยใช้เซสชัน Entra ID และ membership ของทีม การเขียนข้อมูลตรวจสถานะสมาชิกและบทบาทซ้ำในคำสั่งฐานข้อมูล หากถอนสิทธิ์ก่อนบันทึก คำสั่งจะไม่เปลี่ยนข้อมูล การเพิ่มสมาชิกพร้อมกันให้คำขอที่บันทึกภายหลังได้ `409` โดยคงบทบาทจากคำขอที่บันทึกสำเร็จ

| API | ผู้มีสิทธิ์และการใช้งาน |
| --- | --- |
| `GET /api/health` | ตรวจว่าแอปอ่านตาราง `knowledge_posts`, `learning_records`, `knowledge_comments` และ `portfolio_cards` ได้ ตอบ `200` เมื่อพร้อมและ `503` เมื่ออ่านไม่ได้ |
| `GET /api/knowledge`, `GET /api/knowledge/:id` | สมาชิกค้นหรืออ่านโพสต์ในทีมตามสิทธิ์ ฉบับร่างจำกัดที่เจ้าของและรายการจัดเก็บอยู่ในขอบเขตผู้ดูแลและหัวหน้าทีม |
| `POST /api/knowledge`, `POST /api/knowledge/:id` | สมาชิกสร้าง บันทึกฉบับร่าง หรือเผยแพร่และแก้โพสต์ของตัวเอง การเปลี่ยนโพสต์เดิมใช้ `version` |
| `POST /api/knowledge/:id/archive` | ผู้ดูแลหรือหัวหน้าทีมจัดเก็บโพสต์พร้อมเหตุผลและ `version` |
| `GET /api/knowledge/metrics` | หัวหน้าและผู้ดูแลดูภาพรวมการแชร์ในทีม |
| `GET /api/knowledge/contributions?month=YYYY-MM` | หัวหน้าและผู้ดูแลดูจำนวนโพสต์ที่เผยแพร่อยู่ต่อสมาชิกที่เปิดใช้งาน แยกประเภท นับเดือนตามเวลาไทย ไม่ระบุเดือนคือเดือนปัจจุบัน |
| `GET /api/learning` | สมาชิกอ่านหลักสูตรและใบรับรองของตัวเอง หัวหน้าทีมได้รายการของสมาชิกที่เปิดใช้งานทุกคนเพิ่ม |
| `POST /api/learning`, `POST /api/learning/:id` | สมาชิกเพิ่มและแก้รายการของตัวเอง ฟิลด์ `title`, `issuer`, `completed_on` และ `evidence_url` (ไม่บังคับ) การแก้ใช้ `version` |
| `POST /api/files` | สมาชิกอัปโหลดหนึ่งไฟล์ต่อคำขอ เนื้อไฟล์เป็น `application/octet-stream` พร้อม `X-File-Name` (encodeURIComponent) และ `X-Upload-Key` ส่งซ้ำด้วยคีย์เดิมได้ไฟล์เดิม |
| `GET /api/files/:id` | เปิดได้เมื่อเปิดรายการที่แนบไฟล์ได้ |
| `GET`, `POST /api/attachments/:kind/:id` | หลักฐานของ `knowledge`, `ctc`, `ndp` ตามสิทธิ์ของรายการ การบันทึกส่ง `expected` เป็นรหัสรายการที่เห็นตอนเปิด (`card` อ่านได้ บันทึกผ่านการ์ด) |
| `GET /api/portfolio?member=`, `POST /api/portfolio`, `POST /api/portfolio/reset`, `POST /api/portfolio-cards[/:id[/delete]]` | เจ้าของแก้ ทีมอ่านได้ตามค่าเริ่มต้น หรือเฉพาะหัวหน้าทีมถ้าเจ้าของเลือก |
| `GET /api/finder?must=&nice=&q=&start=&end=&from=kind:id` | สมาชิกค้นคนในทีม ผลต่างกันตามสิทธิ์ ดู `docs/help-and-leaderboard.md` |
| `POST /api/help-requests`, `POST /api/help-requests/:id/move` | ขอคำปรึกษา (ทุกคน) มอบหมาย (หัวหน้าทีม) เปลี่ยนสถานะ (ผู้ส่ง/ผู้รับ ใช้ `version`) คำขอของตัวเองอยู่ใน `/api/state` |
| `POST /api/help-availability` | สมาชิกระบุความพร้อมของตัวเอง ทีมเห็น |
| `GET /api/leaderboard?period=week\|month&back=0..52`, `POST /api/score-rules` | อันดับของทีม ผู้ดูแลปรับกติกา |
| `GET /api/topics/:kind/:id` (`kind` = `site`, `ndp`, `skill`) | สมาชิกในทีมอ่านพื้นที่ทำงานร่วม สิทธิ์เต็มดู `docs/collaboration.md` |
| `POST /api/topics/:kind/:id/(entries\|comments\|follow\|profile)` | เพิ่มรายการ ความคิดเห็น ติดตาม หรือข้อมูลไซต์ (`profile` เฉพาะไซต์) ใช้ `request_key` กันส่งซ้ำ |
| `POST /api/entries/:id`, `POST /api/comments/:id[/pin]` | แก้รายการ (ใช้ `version`) แก้ความคิดเห็นของตัวเอง ปักหมุด (หัวหน้าหรือผู้ดูแล) |
| `GET /api/notifications`, `POST /api/notifications/(read\|clear\|settings)` | การแจ้งเตือนของตัวเอง |
| `GET /api/skills-similar`, `POST /api/skills/:id/confirm` | หาหัวข้อชื่อใกล้เคียง และหัวหน้าทีมหรือผู้ดูแลยืนยันช่วง |
| `GET /api/directory` | รายชื่อสมาชิก พร้อมทักษะและแท็กตามสิทธิ์ดูพอร์ต |
| `POST /api/preferences` | ค่ามุมมองของตัวเอง ส่ง `value: null` เพื่อคืนค่า |
| `POST /api/team-settings` | หัวหน้าหรือผู้ดูแล ใช้ `version` และบันทึกประวัติ |
| `POST /api/period-shift` | ผู้ดูแลหรือหัวหน้าทีมเลื่อนกำหนดส่งของรอบที่ยังไม่ส่ง |
| `POST /api/knowledge/tags/merge` | ผู้ดูแลหรือหัวหน้าทีมรวมแท็กของทีมเข้าชื่อมาตรฐาน |
| `GET /api/state` | สมาชิกที่เปิดใช้งาน อ่านงานของทีม สถานะประเมินของตัวเอง และกระทู้ล่าสุด |
| `GET /api/community`, `GET /api/community/:id`, `POST /api/community` | สมาชิกในทีมค้นหา อ่าน และตั้งกระทู้ |
| `POST /api/community/:id/reply`, `POST /api/community/:id/helpful` | สมาชิกในทีมตอบกระทู้ที่เปิด และเพิ่มหรือนำการกดว่าเป็นประโยชน์ของตัวเองออก |
| `POST /api/community/:id/solution` | เจ้าของกระทู้ถาม–ตอบเลือกหรือยกเลิกคำตอบที่ช่วยได้หนึ่งคำตอบ ใช้ `reply_id` และ `accepted` |
| `POST /api/community/:id/status` | หัวหน้าหรือผู้ดูแลปิดหรือเปิดรับคำตอบอีกครั้ง |
| `GET /api/me/cm-stats` | สมาชิกที่ผ่าน Entra และตรวจข้อมูลพนักงานแล้ว อ่านสถิติ Coach & Mentor ของตัวเอง หากเปิดใช้ในโฮสติ้ง |
| `GET /api/periods/:id`, `POST /api/periods/:id/update` | สมาชิกอ่านรอบในทีม ผู้รับผิดชอบไซต์ ผู้ดูแล และหัวหน้าทีมส่งและแก้รายงาน |
| `GET /api/proposals/:id`, `POST /api/proposals`, `POST /api/proposals/:id` | สมาชิก BAAI ที่เปิดใช้งานอ่าน สร้าง และร่วมแก้ข้อเสนอ ระบบเก็บผู้สร้าง ผู้แก้ล่าสุด และประวัติ |
| `GET /api/skills/:id`, `POST /api/skills`, `POST /api/skills/:id` | สมาชิกอ่าน เสนอ และแก้หัวข้อ อ่านคำตอบของตัวเอง หัวหน้ายืนยันช่วง ปิดหัวข้อ และดูผลรายคน |
| `POST /api/skills/:id/assessment` | สมาชิกส่งหรือแก้คำตอบของตัวเองในหัวข้อที่เปิด |
| `POST /api/settings/sites` | สมาชิก BAAI ที่เปิดใช้งานทุกบทบาทเพิ่มไซต์ใหม่ได้ |
| `GET /api/settings`, `POST /api/settings/members`, `POST /api/settings/sites/:id`, `POST /api/settings/assignments`, `POST /api/settings/periods` | ผู้ดูแลและหัวหน้าทีมแก้ไซต์เดิม มอบหมายผู้รับผิดชอบ และจัดรอบรายงาน (หัวหน้าทีมไม่เห็นรหัสบัญชี) จัดการสมาชิกได้เฉพาะผู้ดูแล |
| `POST /api/bootstrap` | บัญชีตามค่าตั้งต้นที่โฮสติ้งกำหนด และใช้เฉพาะเมื่อยังไม่มีผู้ดูแลที่เปิดใช้งาน |

ส่ง `Content-Type: application/json` สำหรับ POST (ยกเว้น `/api/files`) การแก้โพสต์ความรู้ จัดเก็บโพสต์ แก้รายงาน CTC ข้อเสนอ NDP และหัวข้อทักษะส่ง `version` จากค่า `updated_at` ที่อ่านล่าสุด คำตอบผิดพลาดมี `error` เป็นข้อความภาษาไทย ข้อมูลไม่ผ่านตรวจใช้ `400` สิทธิ์ไม่เพียงพอใช้ `403` และรายการซ้ำหรือเวอร์ชันที่เปลี่ยนใช้ `409` การเขียนหลายขั้นตอนใช้ธุรกรรมเดียวระดับ `SERIALIZABLE` และลองใหม่เมื่อชนกัน ถ้ายังชนอยู่ตอบ `409`

## ตั้งค่า Microsoft Entra ID และ ZG SAP Sync Hub ก่อนนำร่อง

`npm run dev` เปิดบัญชีทดลองและฐานข้อมูล PGlite ในเครื่อง สำหรับระบบจริงให้ทีม IT ใช้ Entra tenant ของ ZyGen และกำหนดคนหรือกลุ่มที่ได้รับสิทธิ์ ภายในแอปยังต้องมี membership ของ BAAI ที่เปิดใช้งาน บัญชีที่ลงชื่อเข้าใช้แล้วต้องมี membership ที่เปิดใช้งานเพื่ออ่านคลังความรู้และข้อมูลทีม

1. ใน Microsoft Entra admin center สร้าง App registration แบบ **Single tenant** และเพิ่ม Redirect URI ชนิด **Web** เป็น `https://<โดเมนที่อนุมัติ>/auth/callback` ใช้ tenant ID และ client ID จากหน้า Overview และเก็บ client secret เฉพาะใน secret store ของโฮสติ้ง ให้ IT ยืนยัน Assignment และ Conditional Access ของกลุ่มนำร่อง [คู่มือ Microsoft Entra App registration](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) · [คู่มือ Redirect URI](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-redirect-uri)
2. เลือกโฮสติ้งที่ให้เบราว์เซอร์เปิด callback ได้โดยตรง server บน Azure (`server.mjs`) รับเฉพาะ `BAAI_AUTH_MODE` เป็น `entra` (ค่าเริ่มต้น) และไม่รับ identity header จาก client
3. สร้างฐาน PostgreSQL และ image ตามหัวข้อ [รันบน Azure](#รันบน-azure)
4. ตั้งค่าตัวแปรด้านล่างในโฮสติ้ง แล้วให้ผู้ดูแลคนแรกลงชื่อเข้าใช้ด้วยบัญชีที่ยังมีสถานะทำงานใน SAP ผู้ที่ผ่านบัญชีแล้วแต่ยังไม่เป็นสมาชิกจะเห็นรหัส `entra:<tenant-id>:<object-id>` ให้ IT ตรวจรหัสกับบัญชีที่อนุมัติแล้วกำหนดใน `BAAI_BOOTSTRAP_ADMIN_SUBJECT` ผู้ดูแลจึงกด **ตั้งค่าบัญชีผู้ดูแล** ได้เมื่อทีมยังไม่มีผู้ดูแลที่เปิดใช้งาน ให้ลบตัวแปรเริ่มต้นหลังตั้งค่าสำเร็จ ผู้ดูแลเพิ่มบัญชีและบทบาทที่เหลือจาก **Admin Center** → **เพิ่มสมาชิก**
5. หากฐานเดิมมีสมาชิกที่ใช้ Sites ให้เจ้าของข้อมูลยืนยันแผนจับคู่รหัส `users.id` เดิมกับ `tid` และ `oid` ของ Entra ในสำเนาก่อนเปลี่ยน `identity_subject` เพื่อคงประวัติและบทบาทเดิม การจับคู่นี้แยกจากการเทียบอีเมลกับ SAP สำหรับตรวจสถานะพนักงาน ขอให้ IT ทดลองบัญชีที่ได้รับอนุมัติ บัญชี Microsoft นอก tenant บัญชีที่ไม่มี membership และบัญชีที่ SAP ระบุว่าลาออก

| ตัวแปร | ค่า |
| --- | --- |
| `BAAI_PUBLIC_ORIGIN` | HTTPS origin ที่จดทะเบียนใน Entra เช่น `https://baai.example.com` |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` | Tenant ID ของบริษัทและ Application (client) ID |
| `ENTRA_CLIENT_SECRET` | ค่า secret จาก App registration เก็บใน secret store |
| `BAAI_SESSION_SECRET` | ค่าสุ่ม 32 bytes รูปแบบ base64url ที่ไม่มี padding สร้างด้วย `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"` แล้วส่งเข้า secret store |
| `ZG_HUB_API_KEY` | คีย์ใหม่จากเจ้าของ ZG SAP Sync Hub ด้วย scope `employee:basic` สำหรับนำร่อง เก็บใน secret store ฝั่ง server |
| `ZG_HUB_CM_ENABLED` | ตั้งเป็น `false` สำหรับนำร่อง Knowledge Hub การเปิดในอนาคตให้เจ้าของข้อมูลอนุมัติและออกคีย์ที่มี `cmstat:read` ตามขอบเขต |
| `BAAI_BOOTSTRAP_ADMIN_SUBJECT` | รหัส Entra ของผู้ดูแลที่ตรวจสอบแล้ว ใช้ระหว่างตั้งค่าทีมเท่านั้น |
| `BAAI_ENVIRONMENT` | ชื่อสภาพแวดล้อมที่แสดงในหน้าสถานะระบบ เช่น `UAT`, `PRD` (ไม่บังคับ) |

การลงชื่อเข้าใช้ใช้ Authorization Code + PKCE และตรวจ token, tenant และ nonce ก่อนสร้างคุกกี้เซสชันเข้ารหัส อายุสูงสุด 4 ชั่วโมง ใช้คู่ `tid` และ `oid` ระบุตัวตนใน membership [Microsoft identity platform OAuth](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow) · [Microsoft ID token claims](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference)

Worker อ่าน Employee Master จาก `GET /api/v1/employees` แล้ว cache เฉพาะข้อมูลที่ใช้ในหน่วยความจำของแต่ละ instance 1 ชั่วโมง ค้นด้วยอีเมลจาก token ที่ตรวจแล้วแบบไม่สนตัวพิมพ์และรับเฉพาะรายการ active รายการอีเมลซ้ำจะต้องให้ HR ตรวจสอบ เซสชันเก็บรหัสพนักงาน ชื่อ กลุ่มและทีม และตำแหน่ง ชื่อและทีมแสดงมุมขวาบน เมื่อไม่มีข้อมูลพนักงานที่ใช้งานได้ ระบบแสดง “ไม่พบข้อมูลพนักงาน กรุณาติดต่อ HR” หาก Hub ขัดข้องหลัง cache หมดอายุ ระบบให้ลองใหม่พร้อมตรวจสิทธิ์อีกครั้ง

เมื่อเปิด Coach & Mentor ระบบเรียก `GET /api/v1/cm-stats/{employeeId}` จากรหัสพนักงานในเซสชัน ใช้ช่วงวันที่จาก Hub และแยก coverage 0 ออกจากค่า null ข้อมูล CM ใช้ในหน้าส่วนตัว ไม่มีการใช้เป็นคะแนนจัดอันดับในชุมชน

## ลงชื่อเข้าใช้ด้วย Google (ทดลองบนเครื่องเท่านั้น)

เลือกด้วย `BAAI_AUTH_MODE=google` เข้าได้เฉพาะบัญชีที่ผู้ดูแลเพิ่มเป็นสมาชิกทีม (`identity_subject` รูปแบบ `google:<อีเมลตัวพิมพ์เล็ก>`) โหมดนี้ไม่ตรวจสถานะพนักงานกับ SAP เมื่อพนักงานออกต้องปิดสมาชิกจาก **Admin Center** → **สมาชิกและบทบาท**

### สร้าง OAuth client

1. ใน [Google Cloud Console](https://console.cloud.google.com/apis/credentials) ตั้งค่า OAuth consent screen แล้วสร้าง **OAuth client ID** ชนิด **Web application**
2. เพิ่ม Authorized redirect URI: `http://localhost:4173/auth/callback` สำหรับเครื่องตัวเอง หรือ `https://<โดเมน>/auth/callback` สำหรับระบบจริง
3. หากแอปอยู่สถานะ Testing ให้เพิ่มอีเมลผู้ทดลองใน Test users

### ลองบนเครื่อง

```sh
cp google.env.example .local/google.env   # กรอกค่าในไฟล์นี้เอง ห้ามส่งในแชตหรือ commit
npm run dev:google                        # หยุด npm run dev ที่ใช้พอร์ต 4173 ก่อน
```

เปิด `http://localhost:4173` อีเมลใน `BAAI_LOCAL_ADMIN_EMAIL` เป็นผู้ดูแล ข้อมูลเป็นข้อมูลสมมติในโฟลเดอร์ `.local/google-pg` แยกจากโหมดทดลอง การเริ่มโปรแกรมใหม่จะให้ลงชื่อเข้าใช้อีกครั้ง

server ที่ deploy (`server.mjs`) **ไม่รับโหมด Google** ตั้งแต่รุ่น UAT 4 ธ.ค. 2569 เพราะโหมดนี้ไม่ตรวจสถานะพนักงานกับ SAP ใช้ได้เฉพาะ `npm run dev:google`

## เริ่มระบบเปล่าบนเครื่อง

```sh
npm run start:fresh   # หยุด npm run dev ที่ใช้พอร์ต 4173 ก่อน
```

ใช้ค่าใน `.local/google.env` ฐานอยู่ที่ `.local/fresh-pg` ไม่มีข้อมูลสมมติ

- บัญชี `BAAI_LOCAL_ADMIN_EMAIL` เป็นผู้ดูแล ชื่อที่แสดงมาจาก `BAAI_LOCAL_ADMIN_NAME` (ใช้ตอนสร้างบัญชีครั้งแรก)
- บัญชี Google อื่นที่ลงชื่อเข้าใช้จะเป็น**สมาชิก**ทันที บัญชีที่ผู้ดูแลปิดแล้วเข้าไม่ได้
- การรับสมาชิกอัตโนมัตินี้มีเฉพาะโหมดระบบเปล่าบนเครื่อง รุ่น UAT/production ผู้ดูแลต้องเพิ่มสมาชิกก่อน

เปิด `http://localhost:4173` แล้วเข้าสู่ระบบด้วย Google ข้อมูลอยู่ต่อหลังเริ่มโปรแกรมใหม่ (ต้องลงชื่อเข้าใช้อีกครั้ง) ถ้าต้องการเริ่มเปล่าอีกรอบ กำหนด `BAAI_FRESH_DB` เป็นโฟลเดอร์ใหม่

## ถูกใจ บันทึกไว้อ่าน และความคิดเห็น

สมาชิกทุกบทบาทกดถูกใจ บันทึกไว้อ่าน คัดลอกลิงก์ และแสดงความคิดเห็นในโพสต์ความรู้ที่เผยแพร่แล้ว แก้ความคิดเห็นได้เฉพาะของตัวเอง ผู้เขียนหรือผู้ดูแลลบได้ รายการที่บันทึกเห็นเฉพาะเจ้าของ ลิงก์ที่คัดลอกเปิดได้เฉพาะสมาชิกที่ลงชื่อเข้าใช้ ตารางเหล่านี้อยู่ใน schema ตั้งต้นแล้ว

| คำสั่ง | Body |
| --- | --- |
| `POST /api/knowledge/:id/like`, `.../bookmark` | `{ "enabled": true }` |
| `POST /api/knowledge/:id/comments` | `{ "body": "…" }` ไม่เกิน 2000 ตัวอักษร |
| `POST /api/knowledge-comments/:id` | `{ "body": "…", "version": "<updated_at>" }` |
| `POST /api/knowledge-comments/:id/delete` | `{}` |
| `GET /api/knowledge?saved=1` | รายการที่ผู้เรียกบันทึกไว้ |

หน้าโพสต์แสดงความคิดเห็นล่าสุดสูงสุด 200 รายการ ยังไม่มีการจำกัดความถี่คำขอและการแจ้งเตือน

## หน้าเข้าสู่ระบบ

`/login` เป็นหน้าที่ผู้ใช้เปิดได้โดยตรง ในโหมดทดลองแสดงปุ่มเข้าพื้นที่ทดลอง และในระบบจริงส่งไป Microsoft เมื่อเข้าผ่านลิงก์ลึก เช่น หน้าชุมชนหรือทักษะ ระบบจะเก็บปลายทางไว้ในธุรกรรม OIDC แล้วพากลับหลังเข้าสู่ระบบ รองรับเฉพาะเส้นทางภายใน BAAI เมื่อกดออกจากระบบ แอปล้างเซสชัน BAAI แล้วกลับหน้า Login บัญชี Microsoft ในเบราว์เซอร์ยังใช้ต่อได้ตามปกติ

## ตรวจ HTTPS ปลายทางจริง

หลัง IT ผูกโฮสติ้งและลงทะเบียน Entra แล้ว รันคำสั่งนี้จากเครื่องที่เข้าถึงโดเมนจริงได้ กำหนด `BAAI_PUBLIC_ORIGIN`, `ENTRA_TENANT_ID` และ `ENTRA_CLIENT_ID` ตามค่าที่อนุมัติก่อนรัน

```sh
npm run verify:production
```

คำสั่งใช้ GET เพื่อตรวจข้อมูล tenant จาก Microsoft การปฏิเสธคำขอที่ไม่มี Entra session และการส่งต่อจาก `/auth/login` ไปยัง client และ HTTPS callback ที่กำหนด รวมถึง PKCE และคุกกี้ OIDC ขั้นนี้ยังไม่แลก authorization code และยังไม่ยืนยัน client secret, ฐานข้อมูล หรือสิทธิ์ผู้ใช้จริง

หาก IT ต้องการตรวจ SAP Employee Master ด้วย ให้กำหนด `ZG_HUB_VERIFY_EMPLOYEE_ID` เป็นรหัสพนักงานทดสอบที่อนุมัติ แล้วส่งคีย์ใหม่ `ZG_HUB_API_KEY` จาก secret store เข้าสู่ environment ของคำสั่ง ตัวตรวจขอเฉพาะพนักงานคนนั้นและแสดงเพียงผลผ่านหรือไม่ผ่าน

ตรวจว่า migration รันแล้ว (`GET /api/health` ตอบ 200) แล้วให้สมาชิกนำร่องลงชื่อเข้าใช้ด้วยบัญชี ZyGen จริง ดูชื่อและทีมจาก SAP เปิด Knowledge Hub และทดสอบแชร์ ค้น และเปิด AAR ตามสิทธิ์ ใช้บัญชีที่ยังไม่มีสิทธิ์ BAAI และบัญชีที่ถูกถอนสิทธิ์ตรวจผลค้นและลิงก์ตรงด้วย ดูรายการตรวจที่ [คู่มือปฏิบัติการ](docs/operations.md)

## รันบน Azure

เตรียมไว้สำหรับ Azure App Service (container) หรือ Azure Container Apps คู่กับ Azure Database for PostgreSQL (Flexible Server) รุ่น 18 **ยังไม่ได้ทดลองบน Azure จริง** ตรวจแล้วเฉพาะ image กับ PostgreSQL 18 ใน Docker บนเครื่อง

```sh
docker build --platform linux/amd64 -t baai-team-hub:<รุ่น> .
# รันก่อนเปิดรุ่นใหม่ทุกครั้ง ด้วยบัญชีฐานข้อมูลที่สร้างตารางได้
docker run --rm -e DATABASE_URL baai-team-hub:<รุ่น> node scripts/migrate.mjs
```

| ตัวแปร | ค่า |
| --- | --- |
| `DATABASE_URL` | `postgres://<ผู้ใช้>:<รหัสผ่าน>@<server>.postgres.database.azure.com:5432/<ฐาน>` เก็บใน Key Vault หรือ App Settings การเชื่อมต่อใช้ TLS และตรวจใบรับรองเสมอ ต่อท้าย URL ได้เฉพาะ `sslmode`, `application_name`, `connect_timeout` ตัวอื่น server จะไม่เริ่มทำงาน |
| `BAAI_PUBLIC_ORIGIN` | HTTPS origin ของระบบ ไม่มี path |
| `BAAI_AUTH_MODE` | เว้นว่างหรือ `entra` |
| `BAAI_WRITE_LIMIT_PER_MINUTE` | จำนวนคำสั่งเขียนต่อคนต่อนาที ค่าเริ่มต้น `60` เกินแล้วตอบ `429` |
| `PORT` | ค่าเริ่มต้น `8080` (App Service แบบ container ตั้ง `WEBSITES_PORT=8080`) |
| ตัวแปรการลงชื่อเข้าใช้ | ตามตารางของ Entra ด้านบน รายการตัวแปรครบอยู่ใน `deploy.env.example` |
| `BAAI_DB_INSECURE_LOCAL` | ใช้ทดลองบนเครื่องเท่านั้น ปิด TLS ได้เฉพาะฐานที่ `localhost`, `127.0.0.1` หรือ `host.docker.internal` ห้ามตั้งบน Azure |

- แอปไม่รัน migration เอง ถ้ายังไม่ได้รัน `GET /api/health` จะตอบ `503`
- แอปส่งค่า isolation, `jit=off` และ `statement_timeout` (15 วินาที) ตอนเปิดการเชื่อมต่อ อย่าวาง PgBouncer (transaction pooling) คั่นโดยยังไม่ได้ทดสอบ เหตุผลและผลวัดอยู่ใน [docs/backend-performance.md](docs/backend-performance.md)
- จำกัดความถี่เฉพาะคำสั่งเขียนของผู้ที่ลงชื่อเข้าใช้แล้ว นับแยกในแต่ละ instance หน้าลงชื่อเข้าใช้ การอ่าน และผู้ที่ยังไม่ลงชื่อเข้าใช้ไม่ถูกจำกัดในแอป ควรให้ Azure Front Door หรือ WAF จัดการ

## ฐานข้อมูล

- schema อยู่ใน `db/migrations/` และจดรุ่นที่รันแล้วในตาราง `schema_migrations` ไฟล์ที่รันไปแล้วห้ามแก้ ให้เพิ่มไฟล์ใหม่
- `001_schema.sql` รวมตารางของรุ่น SQLite เดิม ยกเว้น `members` และ `records` ของต้นแบบ เพราะไม่มีข้อมูลจริง ฐานเดิมและไฟล์ migration เดิมสำรองไว้นอกชุดแอป
- วันเวลาเก็บเป็นข้อความ ISO และค่าจริงเท็จเป็น 0/1
- ผู้ดูแลสร้างรอบแรกหรือรอบกำหนดเองด้วย **เพิ่มรอบรายงาน** เมื่อมีรอบแล้วให้ใช้ **สร้างรอบถัดไป** ที่ไซต์ ระบบเสนอช่วงรายสัปดาห์ ทุก 2 สัปดาห์ หรือจนถึงสิ้นเดือนตามความถี่ และคงเวลาส่งกับจำนวนวันเทียบวันสิ้นรอบเดิม ปรับวันก่อนบันทึกได้
- `scripts/seed.mjs` เติมข้อมูลสมมติเฉพาะฐานทดลองและชุดทดสอบ ฐานใช้งานจริงเริ่มด้วยรายการทีม BAAI และรอผู้ดูแลเพิ่มข้อมูล

## โครงสร้างโค้ด

เริ่มที่ **[คู่มือเริ่มพัฒนา](docs/developer-guide.md)**: คำสั่ง แผนที่โฟลเดอร์ จุดเริ่มแก้ และเส้นทางตัวอย่าง

- `ui/<ฟีเจอร์>/` หน้าเว็บและ CSS ของฟีเจอร์ · `ui/core/` ส่วนกลาง · `ui/styles/` CSS กลาง · `ui/assets/` ภาพและสีชุด Pixel Manhwa
- `worker/<ฟีเจอร์>/` API กติกาและสิทธิ์ · `worker/routes.js` ตารางที่อยู่ · `worker/index.js` ทางเข้า
- `web/<ฟีเจอร์>/` หน้าที่ย้ายเป็น React + TypeScript · `shared/types/` types ของ API · `types/` ประกาศฟังก์ชัน JavaScript ที่ TypeScript เรียก
- `shared/` ใช้ทั้งสองฝั่ง · `db/` PostgreSQL/PGlite และ migrations · `server.mjs`, `Dockerfile` ตัวรันบน Azure
- `scripts/` build (`sources.mjs` คือลำดับไฟล์) server ในเครื่อง migrate และ seed
- `tests/` ทดสอบตามฟีเจอร์และเส้นทางในเบราว์เซอร์
