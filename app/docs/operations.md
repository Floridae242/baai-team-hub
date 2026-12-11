# คู่มือปฏิบัติการ Knowledge Hub

ขั้นตอน Deploy รุ่น UAT ล่าสุดและรายการค่าที่ต้องขออยู่ที่ [deploy-uat.md](deploy-uat.md)

ชุดส่งมอบเตรียมให้ทดสอบในเครื่องได้ การทดสอบ Entra, SAP และ Azure ด้วยบัญชีบริษัทต้องใช้สภาพแวดล้อมที่ ZyGen อนุมัติ ผู้ดูแลระบบของบริษัทเป็นผู้ดำเนินการกับ staging และ production

## ผู้รับผิดชอบ

| บทบาท | หน้าที่ |
| --- | --- |
| หัวหน้าทีม BAAI | ยืนยันขอบเขตและรายชื่อผู้นำร่อง กำหนดกติกาการเปิดเผยข้อมูลและผู้รับแจ้งปัญหา ตัดสินใจขยายการใช้งานจากผลนำร่อง |
| ผู้ดูแลเนื้อหาและสิทธิ์ BAAI | ตรวจคำขอเปิดหรือถอน membership จัดเก็บโพสต์พร้อมเหตุผล รวมแท็ก และส่งต่อปัญหาสิทธิ์หรือข้อมูล |
| IT และผู้ดูแลโฮสติ้ง | ดูแล Entra, HTTPS, Azure App Service หรือ Container Apps, Azure Database for PostgreSQL, secret store, health check, error logs, การสำรอง กู้คืน และ rollback |
| เจ้าของข้อมูล SAP และเอกสารต้นทาง | ออกคีย์ SAP สำหรับ Employee Master ตามขอบเขตที่อนุมัติ และจัดการสิทธิ์เปิด SharePoint หรือเอกสารต้นทาง |
| ผู้รับแจ้งปัญหา | รับเวลา บทบาท และขั้นตอนที่เกิดปัญหา ประสานงานกับผู้ดูแลและแจ้งผลให้ผู้รายงาน |

## เตรียม staging

1. สร้างแอป container, HTTPS origin และฐาน PostgreSQL 18 สำหรับ staging แยกจาก production จำกัดการเข้าฐานด้วย private access หรือ firewall และตั้ง `TEAM_SLUG=baai` ใช้บัญชีฐานข้อมูลแยกกันสำหรับ migration (สร้างตารางได้) และสำหรับแอป (อ่านเขียนข้อมูลเท่านั้น) ดูตัวแปรใน [README](../README.md#รันบน-azure)
   ก่อนรัน migration ครั้งแรก ให้ผู้ดูแลฐานสร้างบัญชี `baai_migrator` กับ `baai_app` (ตั้งรหัสผ่านผ่านช่องทางที่บริษัทอนุมัติ) แล้วรันคำสั่งนี้ในฐานของระบบ

   ```sql
   GRANT USAGE, CREATE ON SCHEMA public TO baai_migrator;
   GRANT USAGE ON SCHEMA public TO baai_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE baai_migrator IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO baai_app;
   ```

   ทดลองกับ PostgreSQL 18 ใน Docker แล้ว บน Azure ผู้ดูแลอาจต้องเป็นสมาชิกของ `baai_migrator` ก่อนจึงรันคำสั่งสุดท้ายได้ (ยังไม่ได้ตรวจ)
2. ให้ IT ตั้ง Entra single-tenant app registration พร้อม Web redirect `https://<โดเมนที่อนุมัติ>/auth/callback` ตรวจ assignment และ Conditional Access ตามกลุ่มที่อนุมัติ ดูชื่อค่าตั้งต้นและวิธี bootstrap ใน [README](../README.md#ตั้งค่า-microsoft-entra-id-และ-zg-sap-sync-hub-ก่อนนำร่อง)
3. ตั้งค่า secret ผ่านช่องทางที่บริษัทอนุมัติ ใช้คีย์ SAP ที่ออกใหม่ด้วย scope `employee:basic` และตั้ง `ZG_HUB_CM_ENABLED=false` ใช้ค่า secret และฐานข้อมูลของสภาพแวดล้อมนั้น
4. สร้าง artifact จาก `npm ci` และ `npm run build` รันชุดตรวจตาม [README](../README.md#ทดสอบและตรวจ-build) จดรุ่น image และรายการ migration ที่คาดว่าจะใช้ เก็บสำเนาฐานที่ได้รับอนุญาตก่อนซ้อมอัปเกรด เริ่มจากฐานว่างหรือแถวทดสอบที่ทำขึ้นเอง (migration ปฏิเสธฐานที่มีบัญชีทดลอง `demo-…`) หากต้องซ้อมกับข้อมูลเดิม ให้ใช้สำเนาที่เจ้าของข้อมูลอนุญาต
5. ให้ผู้ดูแลโฮสติ้งตรวจว่าเลือกฐานถูกตัว จากนั้นรัน `node scripts/migrate.mjs` จาก image รุ่นนั้น แล้วเปิด image เดียวกันเป็นแอป ใช้บัญชีและขั้นตอน deploy ที่ IT อนุมัติ
6. ตรวจจาก HTTPS ที่อนุมัติด้วย `GET /api/health` และ `npm run verify:production` ที่กำหนด origin เป็น staging ให้ IT ทดสอบลงชื่อเข้าจริงด้วยสมาชิกที่ได้รับอนุมัติ และกรณีบัญชีนอก tenant บัญชีที่ไม่มีหรือถูกถอน membership และบัญชีที่สถานะพนักงานเป็น inactive
7. ทดสอบสมาชิกแชร์ ค้น และเปิด AAR พร้อมลิงก์ต้นฉบับ ทดสอบหัวหน้าทีมและผู้ดูแลตามสิทธิ์ ตรวจการซ่อนฉบับร่างและรายการจัดเก็บทั้งผลค้น จำนวนผล และลิงก์ตรง รวมทั้งทดสอบงาน CTC, NDP, ทักษะ และชุมชนที่ยังเปิดอยู่ ซ้อม rollback และกู้คืนบน staging ก่อนปิดงาน

## เปิด production หลังอนุมัติ

1. บันทึกผู้อนุมัติ คนเฝ้าระบบ ช่วงเวลาเปลี่ยน และทางติดต่อ ตรวจค่าตั้งต้น production และยืนยันแอป ฐานข้อมูล HTTPS origin และ Entra callback ก่อนเริ่ม
2. ใช้ image เดียวกับที่ผ่าน staging จดรุ่น image ก่อนเปลี่ยนและเวลาที่จะใช้เป็นจุดกู้คืนฐาน ตรวจรายการ migration ที่ยังค้างและนำขึ้นตามลำดับที่ซ้อมไว้ ใช้ข้อมูลตั้งต้นจาก migrations และรายชื่อสมาชิกที่อนุมัติ
3. รัน health check และ `npm run verify:production` ด้วยค่าจริง แล้วให้สมาชิกที่อนุมัติลงชื่อเข้าใช้ ทดสอบสิทธิ์และเส้นทางค้นบทเรียนบนข้อมูลทดสอบที่อนุมัติ เฝ้าดูข้อผิดพลาดของแอปและฐานข้อมูลระหว่างเปิดใช้งาน
4. หลังตั้งผู้ดูแลคนแรกสำเร็จ ให้ลบ `BAAI_BOOTSTRAP_ADMIN_SUBJECT` แล้วตรวจว่าผู้ดูแลเปิด **ตั้งค่าทีม** และกำหนดสมาชิกได้

## ตรวจสุขภาพ รับเหตุ และย้อนรุ่น

- ตั้งมอนิเตอร์ให้เรียก `GET /api/health` จาก HTTPS ของสภาพแวดล้อมนั้น และแจ้งผู้ดูแลเมื่อได้รับสถานะนอกกลุ่ม 2xx หรือปลายทางไม่ตอบ ตรวจ Entra, SAP และสิทธิ์สมาชิกด้วยขั้นตอน smoke test แยก
- ตรวจ error logs โดยเริ่มจากเวลา เส้นทาง รหัส HTTP และรุ่น image เก็บเฉพาะข้อมูลที่จำเป็นต่อการวิเคราะห์ ปิดบังเนื้อหาโพสต์ ข้อมูลพนักงาน โทเคน คุกกี้ และคีย์
- หากรุ่นใหม่มีปัญหา ให้หยุดเปิดผู้ใช้เพิ่ม ตรวจว่ารุ่นก่อนหน้าใช้กับ schema ปัจจุบันได้ แล้วเปิด image รุ่นเดิม ทดสอบ health, การลงชื่อเข้าใช้, สิทธิ์ และการอ่านเขียนอีกครั้ง การย้อน image ไม่ได้ย้อนฐานข้อมูล
- ย้อน migration `015_achievements.sql` (ก่อน 014): **ลบประวัติแต้ม ตรา และกรอบทั้งหมด** สำรองฐานก่อน แล้วรัน `DELETE FROM notifications WHERE type='award' OR topic_kind='achievement'; ALTER TABLE notifications DROP CONSTRAINT notifications_type_check; ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('mention','reply','assigned','due','topic','help','applied','flag')); ALTER TABLE notifications DROP CONSTRAINT notifications_topic_kind_check; ALTER TABLE notifications ADD CONSTRAINT notifications_topic_kind_check CHECK (topic_kind IN ('site','ndp','skill','help','knowledge')); ALTER TABLE help_requests DROP COLUMN confirmed_at; ALTER TABLE knowledge_applied DROP COLUMN note; DROP TABLE aar_summary_cards; DROP TABLE achievement_profile; DROP TABLE achievement_awards; DELETE FROM team_settings WHERE setting_key='achievements'; DELETE FROM schema_migrations WHERE version='015_achievements.sql';` ข้อความ “เล่าว่านำไปใช้อย่างไร” ที่ผู้อ่านเขียนไว้และการยืนยันคำขอช่วยจะหายด้วย
- ย้อน migration `014_knowledge_notices.sql` (ก่อน 013): ลบแจ้งเตือนชนิดใหม่ก่อน แล้วคืนเงื่อนไข: `DELETE FROM notifications WHERE type IN ('applied','flag') OR topic_kind='knowledge'; ALTER TABLE notifications DROP CONSTRAINT notifications_type_check; ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('mention','reply','assigned','due','topic','help')); ALTER TABLE notifications DROP CONSTRAINT notifications_topic_kind_check; ALTER TABLE notifications ADD CONSTRAINT notifications_topic_kind_check CHECK (topic_kind IN ('site','ndp','skill','help')); DELETE FROM schema_migrations WHERE version='014_knowledge_notices.sql';` (น้ำหนักคะแนน “บทเรียนถูกนำไปใช้แล้ว” ไม่ใช่ migration: อยู่ใน team_settings และ image เก่าจะข้ามค่านี้)
- ย้อน migration `013_help_request_details.sql` (ก่อน 012): `ALTER TABLE help_requests DROP COLUMN effort, DROP COLUMN work_mode, DROP COLUMN place, DROP COLUMN project; DELETE FROM schema_migrations WHERE version='013_help_request_details.sql';` ข้อมูลโปรเจกต์ แรงที่ใช้ รูปแบบงาน และสถานที่ของคำขอเดิมจะหาย
- ย้อน migration `012_aar_formats.sql` (ก่อน 011): `DROP VIEW aar_cards; DROP VIEW aar_rounds; ALTER TABLE aar_rounds_all DROP COLUMN format; CREATE VIEW aar_rounds AS SELECT * FROM aar_rounds_all WHERE deleted_at IS NULL; CREATE VIEW aar_cards AS SELECT * FROM aar_cards_all c WHERE c.deleted_at IS NULL AND EXISTS (SELECT 1 FROM aar_rounds r WHERE r.team_id=c.team_id AND r.id=c.round_id); DELETE FROM schema_migrations WHERE version='012_aar_formats.sql';` รูปแบบของรอบจะหายและกลับเป็นแบบมาตรฐาน
- ย้อน migration `011_knowledge_flags.sql` (เฉพาะเมื่อจำเป็น): image รุ่นก่อนหน้าไม่อ่านตารางใหม่ ย้อนจริงจะ**ลบเหตุผล “ควรแก้” ทั้งหมด** สำรองฐานก่อน แล้วรัน `DROP TABLE knowledge_flags; DELETE FROM schema_migrations WHERE version='011_knowledge_flags.sql';` ย้อน 011 ก่อน 010 และ 009 เสมอ
- ย้อน migration `010_applied_reactions.sql` (เฉพาะเมื่อจำเป็น): image รุ่นก่อนหน้าไม่อ่านตารางใหม่ ย้อนจริงจะ**ลบจำนวน “นำไปใช้แล้ว” ทั้งหมด** สำรองฐานก่อน แล้วรัน `DROP TABLE knowledge_applied; DELETE FROM schema_migrations WHERE version='010_applied_reactions.sql';` ย้อน 010 ก่อน 009 เสมอ
- ย้อน migration `009_aar_rounds.sql` (เฉพาะเมื่อจำเป็น): ปกติย้อนเฉพาะ image รุ่นก่อนหน้าไม่อ่านตารางใหม่ (ห้ามรันคำสั่ง migrate จาก image เก่ากับฐานนี้ เพราะจะปฏิเสธฐานที่ใหม่กว่า และยังไม่ได้ทดสอบหน้าไฟล์ใน Admin Center ของรุ่นเก่ากับไฟล์ที่แนบบนการ์ด AAR) หากต้องลบจริง **รอบ การ์ด และไฟล์แนบบนการ์ดจะหาย** บทสรุปที่เผยแพร่แล้วยังอยู่ในคลัง สำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน (ซ้อมบน PGlite ในเครื่องแล้ว ยังไม่ได้ซ้อมบน Azure) รายละเอียด: [aar-rounds.md](aar-rounds.md)

  ```sql
  DROP VIEW aar_cards;
  DROP VIEW aar_rounds;
  DELETE FROM attachments_all WHERE target_kind='aar';
  ALTER TABLE attachments_all DROP CONSTRAINT attachments_target_kind_check;
  ALTER TABLE attachments_all ADD CONSTRAINT attachments_target_kind_check
    CHECK (target_kind IN ('card','knowledge','ctc','ndp','entry','comment','demand'));
  DROP TABLE aar_cards_all;
  DROP TABLE aar_participants;
  DROP TABLE aar_rounds_all;
  DELETE FROM schema_migrations WHERE version='009_aar_rounds.sql';
  ```
- ย้อน migration `008_team_policy.sql` (เฉพาะเมื่อจำเป็น): image รุ่นก่อนหน้าไม่อ่านคอลัมน์ `teams.members_may_add` จึงใช้ฐานนี้ได้โดยไม่ต้องย้อน หากต้องย้อนจริง `ALTER TABLE teams DROP COLUMN members_may_add; DELETE FROM schema_migrations WHERE version='008_team_policy.sql';` (นโยบาย “สมาชิกเพิ่มไซต์/ข้อเสนอ NDP ได้” ของทีมจะหายและต้องตั้งใหม่)
- ย้อน migration `007_logs.sql` (เฉพาะเมื่อจำเป็น): ปกติย้อนเฉพาะ image รุ่นก่อนหน้าใช้ฐานที่มีตารางใหม่ได้ การลบตารางจะ**ลบบันทึกผู้ดูแล ประวัติการแก้บันทึก และเหตุการณ์ทางเทคนิคทั้งหมด** สำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน หยุดแอปแล้วรันคำสั่งด้านล่าง จะย้อน `006` ต้องย้อน `007` ก่อน (ซ้อมบน PGlite ในเครื่องแล้ว 4 ธ.ค. 2569 ยังไม่ได้ซ้อมบน Azure) รายละเอียดเหตุการณ์: [admin-logs.md](admin-logs.md)

```sql
BEGIN;
DROP TABLE admin_note_revisions, admin_notes, system_events;
DELETE FROM schema_migrations WHERE version='007_logs.sql';
COMMIT;
```

- ย้อน migration `006_trash.sql` (เฉพาะเมื่อจำเป็น): **ทุกรายการในถังขยะจะกลับมาแสดงเหมือนไม่เคยถูกลบ** สำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน ถ้ามีรอบรายงานที่สร้างทับช่วงวันของรอบในถังขยะ รอบทั้งสองจะอยู่คู่กัน ให้ตรวจก่อนย้อน หยุดแอปแล้วรันคำสั่งด้านล่าง จะย้อน `005` ต้องย้อน `006` ก่อน (ซ้อมบน PGlite ในเครื่องแล้ว 4 ธ.ค. 2569 ยังไม่ได้ซ้อมบน Azure)

```sql
BEGIN;
DROP VIEW attachments, portfolio_cards, community_replies, community_topics, knowledge_comments, knowledge_posts,
  topic_comments, topic_entries, skill_demands, ndp_proposals, site_updates, reporting_periods, sites;
DROP TRIGGER reporting_period_no_overlap ON reporting_periods_all;
DO $$
DECLARE name TEXT;
BEGIN
  FOREACH name IN ARRAY ARRAY['sites','reporting_periods','site_updates','ndp_proposals','skill_demands','topic_entries','topic_comments',
    'knowledge_posts','knowledge_comments','community_topics','community_replies','portfolio_cards','attachments'] LOOP
    EXECUTE format('ALTER TABLE %I DROP COLUMN deleted_at, DROP COLUMN deleted_by, DROP COLUMN deleted_role, DROP COLUMN deleted_reason', name || '_all');
    EXECUTE format('ALTER TABLE %I RENAME TO %I', name || '_all', name);
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION reporting_period_no_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM reporting_periods p WHERE p.team_id = NEW.team_id AND p.site_id = NEW.site_id
      AND p.starts_on <= NEW.ends_on AND p.ends_on >= NEW.starts_on AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'reporting_period_overlap' USING ERRCODE = '23P01', CONSTRAINT = 'reporting_period_overlap';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER reporting_period_no_overlap AFTER INSERT OR UPDATE OF site_id, starts_on, ends_on ON reporting_periods
FOR EACH ROW EXECUTE FUNCTION reporting_period_no_overlap();
CREATE OR REPLACE FUNCTION community_reply_activity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE community_topics SET last_activity_at = GREATEST(last_activity_at, NEW.created_at)
  WHERE team_id = NEW.team_id AND id = NEW.topic_id;
  RETURN NULL;
END $$;
DELETE FROM schema_migrations WHERE version='006_trash.sql';
COMMIT;
```

- การเพิ่มคอลัมน์ในตารางที่มีถังขยะ: migration ใหม่ต้องแก้ตาราง `<ชื่อ>_all` แล้ว `CREATE OR REPLACE VIEW <ชื่อ>` ซ้ำ มิฉะนั้น view จะไม่เห็นคอลัมน์ใหม่
- ย้อน migration `005_admin_center.sql` (เฉพาะเมื่อจำเป็น): **หัวข้อและคำตอบที่ซ่อนจะกลับมาแสดง และข้อเสนอที่เก็บถาวรจะกลับมาเป็นรายการปกติ** สำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน ลบคอลัมน์ `sites.created_by, created_at, updated_by, updated_at`, `ndp_proposals.owner_id, archived_at, archived_by`, `community_topics.pinned_at, hidden_at, hidden_reason`, `community_replies.hidden_at, hidden_reason` แล้วลบแถว `005_admin_center.sql` จาก `schema_migrations` (ซ้อมบน PGlite ในเครื่องแล้ว 4 ธ.ค. 2569 ยังไม่ได้ซ้อมบน Azure) จะย้อน `004` ต้องย้อน `005` ก่อน
- ย้อน migration `004_collaboration.sql` (เฉพาะเมื่อจำเป็น): ปกติย้อนเฉพาะ image รุ่นก่อนหน้าใช้ฐานนี้ได้ แต่หัวข้อทักษะที่ไม่ระบุไซต์จะไม่แสดง และพอร์ตกลับไปเห็นเฉพาะเจ้าของกับหัวหน้าทีม การลบตารางจะ**ลบรายการร่วม ความคิดเห็น การติดตาม ประวัติ และการแจ้งเตือน** ต้องสำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน ลบ `notification_settings`, `notifications`, `topic_history`, `topic_follows`, `topic_comments`, `topic_entries`, `site_profiles` ลบแถว `attachments` ที่ `target_kind` เป็น `entry`, `comment`, `demand` แล้วคืน constraint `attachments_target_kind_check` เป็น `card, knowledge, ctc, ndp` ลบคอลัมน์ที่เพิ่มใน `skill_demands`, `ndp_proposals`, `portfolios.audience`, `skill_assessments.evidence_url` ก่อนคืน `skill_demands.site_id` เป็น `NOT NULL` ต้องกำหนดไซต์หรือลบหัวข้อที่ไม่มีไซต์ และลบแถว `004_collaboration.sql` จาก `schema_migrations` จะย้อน `003` หรือ `002` ต้องย้อน `004` ก่อน (ยังไม่ได้ซ้อม)
- ย้อน migration `003_help_and_scores.sql` (เฉพาะเมื่อจำเป็น): ปกติย้อนเฉพาะ image รุ่นก่อนหน้าใช้ฐานที่มีตารางใหม่ได้ การลบตารางจะ**ลบคำขอ การมอบหมาย ประวัติ ความพร้อม และวันเลือกคำตอบ** ต้องสำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน ลบตามลำดับ `help_request_events`, `help_requests`, `help_availability`, `community_solution_events` ลบค่า `team_settings` ที่ `setting_key='leaderboard'` และลบแถว `003_help_and_scores.sql` จาก `schema_migrations` ถ้าจะย้อน `002` ด้วยให้ย้อน `003` ก่อน
- ย้อน migration `002_preferences_files_portfolio.sql` (เฉพาะเมื่อจำเป็น): รุ่นก่อนหน้าใช้ฐานที่มีตารางใหม่ได้ จึงปกติย้อนเฉพาะ image การลบตารางจะ**ลบไฟล์แนบ พอร์ต และการตั้งค่าทั้งหมด** ต้องสำรองฐานและให้เจ้าของข้อมูลอนุมัติก่อน ย้อน image ก่อน แล้วลบตามลำดับ `attachments`, `portfolio_cards`, `portfolios`, `files`, `team_settings`, `user_preferences` และลบแถว `002_preferences_files_portfolio.sql` ออกจากตาราง `schema_migrations` เพื่อให้รันใหม่ได้ (ซ้อมบน PGlite ในเครื่องแล้ว ยังไม่ได้ซ้อมกับฐานบน Azure) ไฟล์แนบอยู่ในฐาน ทำให้ขนาดฐานและข้อมูลสำรองโตตามจำนวนไฟล์ สูงสุด 100 MB ต่อสมาชิก
- หากต้องกู้ข้อมูล ให้หยุดการเขียน ประเมินรายการที่อาจสูญหายหลังจุดกู้ บันทึกสถานะปัจจุบัน และให้เจ้าของข้อมูลอนุมัติจุดกู้ก่อน point-in-time restore ของ Azure Database for PostgreSQL ซึ่งสร้าง server ใหม่ ต้องเปลี่ยน `DATABASE_URL` ไปที่ server นั้น ตรวจจำนวนรายการ ความสัมพันธ์ และรายการเขียนล่าสุดก่อนเปิดใช้งาน [Backup and restore](https://learn.microsoft.com/en-us/azure/postgresql/backup-restore/concepts-backup-restore)
