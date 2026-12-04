export const BAAI = '6ca3446a-a02b-48f8-b7c5-f19d77035307';
export const OTHER = 'da659729-7400-4ddc-8981-53fd0993b756';
export const demoRoles = {
  member: 'demo-member',
  lead: 'demo-lead',
  admin: 'demo-admin',
  colleague: 'demo-colleague',
};

const nowDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', dateStyle: 'short' });
const calendarOffset = (today, days) => {
  const date = new Date(today);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const rows = async (db, query, ...args) => (await db.prepare(query).bind(...args).all()).results;

export async function seedDemo(db, now = new Date()) {
  const users = await rows(db, 'SELECT id,identity_subject FROM users');
  if (users.some((user) => user.id === demoRoles.admin && user.identity_subject === demoRoles.admin)) return;
  if (users.length || (await rows(db, 'SELECT id FROM sites LIMIT 1')).length) {
    throw new Error('Use a new, separate demo database.');
  }
  const today = nowDate.format(now);
  const date = (days) => calendarOffset(today, days);
  const due = (days) => new Date(date(days) + 'T17:00:00+07:00').toISOString();
  const time = now.toISOString();
  await db.transaction(async (tx) => {
    const add = (query, ...args) => tx.prepare(query).bind(...args).run();
    await add('INSERT INTO teams(id,slug,name) VALUES (?,?,?)', OTHER, 'other', 'ทีมทดสอบแยกข้อมูล');
    const members = [
      [demoRoles.member, 'มินตรา ใจดี', 'member', BAAI],
      [demoRoles.colleague, 'ภัทร นที', 'member', BAAI],
      [demoRoles.lead, 'นที วัฒน์', 'lead', BAAI],
      [demoRoles.admin, 'ผู้ดูแลทดลอง', 'admin', BAAI],
      ['other-lead', 'หัวหน้าทีมทดสอบ', 'lead', OTHER],
      ['other-admin', 'ผู้ดูแลทีมทดสอบ', 'admin', OTHER],
    ];
    for (const [id, name, role, team] of members) {
      await add('INSERT INTO users VALUES (?,?,?)', id, id, name);
      await add('INSERT INTO memberships (team_id,user_id,role,active,can_propose) VALUES (?,?,?,1,?)',
        team, id, role, Number([demoRoles.member, demoRoles.colleague, 'other-lead'].includes(id)));
    }
    const sites = [
      ['atlas', BAAI, 'CTC-01', 'Atlas Retail Analytics', 'แอตลาส รีเทล', 'DEMO-1001', 'weekly'],
      ['sora', BAAI, 'CTC-02', 'Sora Operations', 'โซระ ซัพพลาย', 'DEMO-1002', 'weekly'],
      ['lumen', BAAI, 'CTC-03', 'Lumen Finance', 'ลูเมน ไฟแนนซ์', 'DEMO-1003', 'monthly'],
      ['other-site', OTHER, 'PRIVATE', 'Confidential other tenant', 'Other tenant', null, 'weekly'],
    ];
    for (const row of sites) await add('INSERT INTO sites VALUES (?,?,?,?,?,?,?,1)', ...row);
    await add('INSERT INTO site_assignments VALUES (?,?,?)', BAAI, 'atlas', demoRoles.member);
    await add('INSERT INTO site_assignments VALUES (?,?,?)', BAAI, 'sora', demoRoles.member);
    await add('INSERT INTO site_assignments VALUES (?,?,?)', BAAI, 'lumen', demoRoles.colleague);
    await add('INSERT INTO site_assignments VALUES (?,?,?)', OTHER, 'other-site', 'other-lead');
    const periods = [
      ['atlas-before', BAAI, 'atlas', -14, -8, -7, 0],
      ['atlas-open', BAAI, 'atlas', -7, -1, 3, 0],
      ['sora-late', BAAI, 'sora', -14, -8, -6, 0],
      ['lumen-waived', BAAI, 'lumen', -30, -3, -1, 1],
      ['other-period', OTHER, 'other-site', -7, -1, 3, 0],
    ];
    for (const [id, team, site, start, end, deadline, waived] of periods) {
      await add('INSERT INTO reporting_periods VALUES (?,?,?,?,?,?,?)', id, team, site, date(start), date(end), due(deadline), waived);
    }
    await add('INSERT INTO site_updates VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', 'atlas-update', BAAI,
      'atlas-before', demoRoles.member, 'ontrack', 'สรุปยอดขายรายสาขาได้ครบแล้วและส่งแดชบอร์ดให้ลูกค้าทบทวน',
      null, 'นัดทบทวนตัวชี้วัดกับทีมปฏิบัติการ', demoRoles.member, date(4), due(-7), due(-7));
    await add('INSERT INTO ndp_proposals VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', 'dbt-demo', BAAI, demoRoles.colleague,
      'technology', 'dbt สำหรับคลังข้อมูลทีม', 'ลดเวลาตรวจความถูกต้องของโมเดลข้อมูล',
      'เพิ่มชุดทดสอบให้โมเดลสรุปยอดขายก่อนนำขึ้นใช้งาน', null, null, null, null, time, time);
    await add('INSERT INTO ndp_proposals VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', 'other-proposal', OTHER, 'other-lead',
      'skill', 'Other proposal', 'Other problem', 'Other team use', null, null, null, null, time, time);
    const demands = [
      ['powerbi', BAAI, 'atlas', demoRoles.lead, 'Power BI DAX', 'ปรับสูตรยอดขายและตรวจผลกับข้อมูลรายสาขา', 'high', 10, 30, 'open'],
      ['pipeline', BAAI, 'sora', demoRoles.lead, 'Data Pipeline Monitoring', 'ติดตามและวิเคราะห์งานประมวลผลที่ล้มเหลว', 'medium', 20, 40, 'open'],
      ['archive', BAAI, 'atlas', demoRoles.lead, 'ออกแบบโมเดลข้อมูล', null, 'low', -45, -30, 'closed'],
      ['other-demand', OTHER, 'other-site', 'other-lead', 'Other team skill', null, 'high', 4, 20, 'open'],
    ];
    for (const [id, team, site, lead, title, details, priority, start, end, status] of demands) {
      await add('INSERT INTO skill_demands VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        id, team, site, lead, title, details, priority, date(start), date(end), status, time, time);
    }
    // Sample topics were opened by a lead, so they start as agreed.
    await add('UPDATE skill_demands SET confirmed_by=created_by, confirmed_at=created_at');
    await add('INSERT INTO skill_assessments VALUES (?,?,?,?,?,?)', BAAI, 'powerbi', demoRoles.colleague, 0, null, time);
    await add('INSERT INTO skill_assessments VALUES (?,?,?,?,?,?)', BAAI, 'archive', demoRoles.member, 3, 'เคยปรับโมเดลรายงาน', time);
  });
}

export async function seedDemoCommunity(db) {
  if ((await rows(db, "SELECT id FROM community_topics WHERE id='demo-community-sharing'")).length) return;
  const topics = [
    ['demo-community-sharing', 'demo-lead', 'knowledge', 'เช็กลิสต์ก่อนส่งรายงาน CTC',
      'ลองสรุปสิ่งที่เปลี่ยนไป สาเหตุที่ติดขัด และงานถัดไปไว้คนละบรรทัด เพื่อให้คนรับช่วงอ่านได้เร็วขึ้น'],
    ['demo-community-question', 'demo-member', 'question', 'ทีมมีวิธีตรวจความครบของข้อมูลก่อนทำแดชบอร์ดอย่างไรบ้าง',
      'กำลังทำตัวอย่างสรุปข้อมูลรายสัปดาห์ อยากแลกเปลี่ยนวิธีตรวจว่ามีข้อมูลขาดก่อนเผยแพร่'],
    ['demo-community-idea', 'demo-colleague', 'idea', 'ชวนแชร์วิธีจัดเอกสารที่ใช้บ่อยของทีม',
      'ลองรวมคู่มือเริ่มต้นและลิงก์ที่สมาชิกใหม่ต้องใช้ไว้จุดเดียว แล้วให้แต่ละคนช่วยเติมคนละหัวข้อ'],
  ];
  const now = Date.now();
  await db.transaction(async (tx) => {
    const add = (query, ...args) => tx.prepare(query).bind(...args).run();
    for (const [index, [id, author, category, title, body]] of topics.entries()) {
      const time = new Date(now - (index + 1) * 86400000).toISOString();
      await add(`INSERT INTO community_topics(id,team_id,author_id,category,title,body,created_at,last_activity_at)
        VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(team_id,id) DO NOTHING`, id, BAAI, author, category, title, body, time, time);
    }
    await add(`INSERT INTO community_replies(id,team_id,topic_id,author_id,body,created_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING`, 'demo-community-reply', BAAI, topics[0][0], 'demo-colleague',
    'ชอบที่มีงานถัดไปในบรรทัดเดียว เวลาอ่านรายงานหลายไซต์จะไล่ต่อได้ง่ายขึ้น', new Date(now - 3600000).toISOString());
    await add('INSERT INTO community_helpful_votes VALUES(?,?,?) ON CONFLICT DO NOTHING', BAAI, topics[0][0], 'demo-colleague');
  });
}

export async function seedKnowledge(db, now = new Date()) {
  const posts = [
    {
      id: 'demo-aar-power-bi', author: demoRoles.colleague, contact: demoRoles.colleague, type: 'aar',
      title: 'ตรวจยอดขายด้วย Power BI และ DAX', source: 'ctc', context: 'ไซต์สมมติ CTC-01',
      summary: 'บทเรียนการตรวจยอดขายก่อนส่ง dashboard ให้ไซต์ใหม่ พร้อมวิธีเทียบผลและข้อควรระวังเรื่องตัวกรอง',
      body: 'ตั้งใจให้ยอดขายรายสาขาบนแดชบอร์ดตรงกับยอดอ้างอิงจากต้นทาง\n\nพบว่ายอดรวมผ่าน แต่เมื่อกรองตามสาขา สูตร DAX ตัดรายการคืนสินค้าของบางวันออก\n\nวิธีแก้คือทดสอบทีละสาขาและช่วงวันที่ เทียบจำนวนรายการและยอดสุทธิกับตารางอ้างอิง แล้วทดสอบซ้ำเมื่อเปลี่ยนตัวกรองวันที่\n\nข้อควรระวัง: ชุดข้อมูลทดสอบควรมีรายการคืนและวันที่ไม่มีรายการขาย ครั้งต่อไปให้เพิ่มกรณีเหล่านี้ในเช็กลิสต์ก่อนส่ง dashboard',
      tags: ['Power BI', 'DAX', 'Dashboard'], links: ['https://example.com/baai/aar-power-bi'],
    },
    {
      id: 'demo-research-data-quality', author: demoRoles.lead, contact: null, type: 'research',
      title: 'กติกาตรวจความครบของข้อมูลก่อนทำรายงาน', source: 'ndp', context: null,
      summary: 'ศึกษาวิธีหาข้อมูลขาดโดยเปรียบเทียบจำนวนรายการตามวันที่ก่อนประมวลผล',
      body: 'เทียบจำนวนรายการรายวันกับแหล่งอ้างอิง ทดลองใช้กับข้อมูลตัวอย่างของทีมก่อนเปิดการแจ้งเตือน และเก็บตัวอย่างวันที่ไม่มียอดไว้ตรวจผล',
      tags: ['Data Quality', 'Dashboard'], links: [],
    },
    {
      id: 'demo-insight-report-handover', author: demoRoles.member, contact: null, type: 'insight',
      title: 'ส่งต่องาน CTC ด้วยเช็กลิสต์สั้น ๆ', source: 'ctc', context: 'ไซต์สมมติ CTC-02',
      summary: 'รายการสิ่งที่เปลี่ยน งานที่ติดขัด และผู้รับผิดชอบช่วยให้อ่านรายงานย้อนหลังได้เร็ว',
      body: 'จดสิ่งที่เปลี่ยนไปและผลกระทบแยกบรรทัด ระบุงานถัดไปกับคนรับผิดชอบหนึ่งคน และแนบรอบรายงานไว้เมื่อส่งต่องาน',
      tags: ['Reporting'], links: [],
    },
  ];
  await db.transaction(async (tx) => {
    const add = (query, ...args) => tx.prepare(query).bind(...args).run();
    for (const [index, post] of posts.entries()) {
      const when = new Date(+now - (index + 1) * 86400000).toISOString();
      const result = await add(`INSERT INTO knowledge_posts
        (id,team_id,author_id,contact_id,type,title,summary,body,source,context,status,created_at,published_at,updated_at,mutation_id)
        VALUES (?,?,?,?,?,?,?,?,?,?,'published',?,?,?,?)
        ON CONFLICT(id) DO NOTHING`, post.id, BAAI, post.author, post.contact, post.type, post.title, post.summary,
      post.body, post.source, post.context, when, when, when, post.id);
      if (!result.meta.changes) continue;
      for (const name of post.tags) {
        const key = name.toLowerCase();
        await add(`INSERT INTO tags(team_id,tag_key,name)
          SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM tag_aliases WHERE team_id=? AND alias_key=?)
          ON CONFLICT(team_id,tag_key) DO NOTHING`, BAAI, key, name, BAAI, key);
        await add(`INSERT INTO post_tags(team_id,post_id,tag_key)
          VALUES (?,?,COALESCE((SELECT tag_key FROM tag_aliases WHERE team_id=? AND alias_key=?),?))
          ON CONFLICT(team_id,post_id,tag_key) DO NOTHING`, BAAI, post.id, BAAI, key, key);
      }
      for (const [position, url] of post.links.entries()) {
        await add('INSERT INTO post_links (team_id,post_id,position,url) VALUES (?,?,?,?)', BAAI, post.id, position, url);
      }
    }
  });
}
