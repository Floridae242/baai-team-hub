// "วิธีใช้" help centre and the step-by-step coach. The coach only opens pages; every save is the person's own click.
const isAdmin = () => state.user.role === 'admin';
const isLead = () => state.user.role === 'lead';

// A step: where (go), what to point at (target), what to say, and what to say when it is not there.
const lessons = [
  { id: 'start', title: 'เริ่มใช้ Hub', about: 'เช็กโปรไฟล์ แล้วเลือกงานแรก',
    prepare: 'บัญชี ZyGen ที่ผู้ดูแลเพิ่มเข้าทีม BAAI แล้ว', result: 'ชื่อและคำแนะนำตัวของคุณแสดงถูกต้อง และรู้ว่าจะเริ่มงานที่ไหน',
    stuck: 'ถ้าชื่อหรือตำแหน่งผิด แจ้ง HR ถ้าสิทธิ์ผิด แจ้งผู้ดูแลทีม',
    steps: [
      { go: '#profile', target: '.profile-card', title: 'เช็กชื่อและสิทธิ์', text: 'ดูว่าชื่อ ทีม และสิทธิ์ตรงกับคุณ' },
      { go: '#profile', target: '#profile-ask', title: 'บอกว่าถามเรื่องอะไรได้', text: 'พิมพ์สั้น ๆ แล้วกด “บันทึกโปรไฟล์” หรือกด “ถัดไป” ไว้ทำทีหลัง' },
      { go: '#guide', target: '#first-tasks', title: 'เลือกงานแรก', text: 'กดงานที่อยากเริ่ม ระบบจะพาทำทีละขั้น' },
    ] },
  { id: 'find', title: 'ค้นบทเรียนและหาคนถาม', about: 'AAR คือบันทึกทบทวนหลังจบงาน ส่วน POC คือผลทดลองพิสูจน์แนวคิด',
    prepare: 'คำค้น เช่น ชื่อเครื่องมือหรือปัญหา', result: 'ได้บทเรียนที่ใกล้เคียง และรู้ว่าจะถามใคร',
    stuck: 'ถ้าไม่พบ ลองคำค้นสั้นลง หรือถามในหน้า “ชุมชน”',
    steps: [
      { go: '#knowledge', target: '.knowledge-query input, input[name=q]', title: 'พิมพ์เรื่องที่อยากรู้', text: 'พิมพ์คำค้นแล้วกด “ค้นหา”' },
      { go: '#knowledge', target: 'select[name=type]', title: 'เลือกประเภท', text: 'เลือก AAR (ทบทวนหลังจบงาน) หรือ POC (ผลทดลอง) แล้วกด “ใช้ตัวกรอง”' },
      { target: '#knowledge-content a[href*="knowledge?"][href*="id="]', click: true, title: 'เปิดบทเรียน', text: 'กดชื่อเรื่องที่ไฮไลต์',
        missing: 'ยังไม่มีบทเรียนในรายการ ล้างตัวกรอง หรือกด “แชร์ความรู้” เมื่อมีเรื่องจะแชร์' },
      { target: '[data-action="ask-author"]', title: 'ดูผู้แชร์แล้วถามต่อ', text: 'กด “ถามผู้แชร์ในความคิดเห็น” ถ้ามีข้อสงสัย',
        missing: 'เปิดบทเรียนสักเรื่องก่อน แล้วจะเห็นผู้แชร์' },
    ] },
  { id: 'ctc', title: 'อัปเดตไซต์ CTC', about: 'CTC คืองานดูแลไซต์ลูกค้าเดิม',
    prepare: 'ชื่อไซต์ ความคืบหน้า และแผนถัดไป', result: 'รอบรายงานขึ้นว่า “ส่งแล้ว” และวันติดตามขึ้นในปฏิทิน',
    stuck: 'ถ้าไม่มีปุ่ม “เขียนอัปเดต” แปลว่าคุณยังไม่ได้รับมอบหมายไซต์นั้น ขอให้ผู้ดูแลหรือหัวหน้าทีมมอบหมาย',
    steps: [
      { go: '#ctc', target: '#select-site', change: true, title: 'เลือกไซต์', text: 'เลือกไซต์ที่คุณดูแลจากช่อง “ไซต์”',
        needs: () => state.sites.length, missing: 'ยังไม่มีไซต์ในระบบ ผู้ดูแลหรือสมาชิกทีม BAAI เพิ่มได้ด้วยปุ่ม “เพิ่มไซต์”' },
      { target: '#search-results', title: 'ดูสถานะรอบ', text: 'แต่ละรอบบอกกำหนดส่งและสถานะ' },
      { target: '[data-action="update"]', click: true, title: 'เพิ่มอัปเดต', text: 'กด “เขียนอัปเดต” หรือ “แก้ไขรายงาน”',
        missing: 'ยังไม่มีรอบที่คุณส่งได้ ขอให้ผู้ดูแลหรือหัวหน้าทีมสร้างรอบหรือมอบหมายไซต์ให้คุณ' },
      { dialog: true, target: '[name="needs_followup"]', title: 'ระบุสิ่งที่ต้องติดตาม', text: 'ถ้ามีเรื่องค้างกับลูกค้า ให้ติ๊กช่องนี้ ใส่คนและวัน แล้วกด “บันทึก” เอง',
        missing: 'เปิดฟอร์ม “เขียนอัปเดต” ก่อน' },
    ] },
  { id: 'ndp', title: 'บันทึกผลทดลอง NDP', about: 'NDP คือข้อเสนอและการทดลองเพื่อพัฒนางานใหม่',
    prepare: 'ผลที่ทดลองได้ ข้อจำกัด และลิงก์หลักฐาน', result: 'ผลทดลองอยู่ใต้ข้อเสนอ พร้อมหลักฐานและขั้นต่อไป',
    stuck: 'ถ้ายังไม่มีข้อเสนอ กด “เพิ่มข้อเสนอ” ก่อน หรือถามหัวหน้าทีมเรื่องสิทธิ์',
    steps: [
      { go: '#ndp', target: 'a[href*="ndp?"][href*="id="]', click: true, title: 'เปิดข้อเสนอ', text: 'กด “อ่านข้อเสนอ”',
        missing: 'ยังไม่มีข้อเสนอ กด “เพิ่มข้อเสนอ” เมื่อมีเรื่องจะเสนอ' },
      { target: '[data-action="topic-entry"]', click: true, title: 'เพิ่มผลทดลอง', text: 'กด “+ เพิ่มข้อมูล”', missing: 'เปิดข้อเสนอสักรายการก่อน' },
      { dialog: true, target: 'select[name="type"]', title: 'เลือกประเภท “ผล POC”', text: 'แล้วเขียนหัวข้อ สิ่งที่พบ และข้อจำกัด', missing: 'กด “+ เพิ่มข้อมูล” ก่อน' },
      { dialog: true, target: '[data-evidence-editor]', title: 'แนบหลักฐาน', text: 'เพิ่มลิงก์ SharePoint หรือรายการใน Hub แล้วกด “บันทึก” เอง', missing: 'กด “+ เพิ่มข้อมูล” ก่อน' },
      { target: '[data-action="topic-entry"]', title: 'ระบุขั้นต่อไป', text: 'เพิ่มข้อมูลอีกรายการ เลือก “งานติดตาม” ใส่คนรับผิดชอบและวัน' },
    ] },
  { id: 'skills', title: 'ทักษะที่ทีมต้องการ', about: 'เสนอทักษะ หรือกรอกระดับของตัวเอง',
    prepare: 'ชื่อทักษะ หรือระดับที่คุณทำได้ตอนนี้', result: 'หัวหน้าทีมเห็นว่าทีมมีและขาดอะไร',
    stuck: 'ถ้ายังไม่มีหัวข้อ กด “เสนอทักษะที่ทีมต้องการ”',
    steps: [
      { go: '#skills', target: '[data-action="demand"]', title: 'เสนอทักษะที่ขาด', text: 'กดปุ่มนี้เมื่ออยากเสนอ หรือกด “ถัดไป” เพื่อประเมินตัวเอง' },
      { go: '#skills', target: 'a[href*="skills?"][href*="id="]', click: true, title: 'เปิดหัวข้อ', text: 'กด “เปิดหัวข้อ”', missing: 'ยังไม่มีหัวข้อทักษะให้ประเมิน' },
      { target: '[data-action="assessment"]', title: 'กรอกระดับของคุณ', text: 'กด “ประเมินทักษะของฉัน” เลือกระดับ แล้วบันทึกเอง', missing: 'เปิดหัวข้อทักษะก่อน' },
    ] },
  { id: 'help', title: 'หาคนช่วย', about: 'ค้นจากปัญหาและผลงานจริงของคนในทีม',
    prepare: 'อธิบายปัญหาสั้น ๆ และทักษะที่ต้องการ', result: 'คำขอปรึกษาไปอยู่ในกล่องของคนที่คุณเลือก',
    stuck: 'ถ้าไม่พบคน ลองใช้ชื่อเครื่องมือแทนคำอธิบายยาว',
    steps: [
      { go: '#help', target: '#finder-q', title: 'ระบุปัญหา', text: 'พิมพ์ปัญหาในช่องแรก หรือใส่ทักษะที่ต้องการ' },
      { go: '#help', target: '.finder-form [type=submit]', click: true, title: 'ค้นหา', text: 'กด “ค้นหาคน”' },
      { target: '.person-card', title: 'ดูผลงานที่เกี่ยวข้อง', text: 'การ์ดบอกว่าทำไมคนนี้ตรง และเปิดผลงานดูได้', missing: 'ยังไม่พบคนที่ตรง ลองคำค้นอื่น' },
      { target: '[data-action="help-consult"]', title: 'ขอคำปรึกษา', text: 'กด “ขอคำปรึกษา” กรอกเรื่อง แล้วกดส่งเอง', missing: 'ค้นให้พบคนก่อน' },
    ] },
  { id: 'assign', title: 'มอบหมายงาน', about: 'สำหรับหัวหน้าทีม', can: isLead,
    prepare: 'ขอบเขตงาน ทักษะที่ต้องใช้ และวันส่ง', result: 'งานขึ้นใน “คำขอเข้าและงานของฉัน” และปฏิทินของผู้รับ',
    stuck: 'ถ้าไม่เห็นปุ่ม “มอบหมายงาน” บัญชีของคุณไม่ใช่หัวหน้าทีม',
    steps: [
      { go: '#help', target: '#finder-must', title: 'ใส่ทักษะที่งานต้องใช้', text: 'แล้วกด “ค้นหาคน”' },
      { target: '.person-card', title: 'เลือกคนจากทักษะและผลงาน', text: 'ดูผลงานและความพร้อมก่อนเลือก', missing: 'ค้นหาคนก่อน' },
      { target: '[data-action="help-assign"]', click: true, title: 'เปิดแบบมอบหมาย', text: 'กด “มอบหมายงาน”', missing: 'ค้นให้พบคนก่อน' },
      { dialog: true, target: 'form', title: 'ตรวจขอบเขตและวันส่ง', text: 'เขียนขอบเขต กำหนดวันส่ง แล้วกดส่งเอง', missing: 'กด “มอบหมายงาน” ก่อน' },
    ] },
  { id: 'calendar', title: 'ปฏิทินงาน', about: 'ดูกำหนดส่งของตัวเองและของทีม',
    prepare: 'ไม่ต้องเตรียมอะไร', result: 'เห็นงานตามเดือน ตามคน และเปิดรายละเอียดได้',
    stuck: 'ถ้าเดือนนั้นว่าง กด “ดูงานทีมทั้งหมด” หรือ “ล้างตัวกรอง”',
    steps: [
      { go: '#calendar', target: '#jump-month', title: 'เลือกเดือน', text: 'เลือกเดือนและปีที่อยากดู' },
      { target: 'nav[aria-label="ขอบเขตงาน"]', title: 'สลับของฉันหรือตามสมาชิก', text: 'กด “ของฉัน” หรือ “ตามสมาชิก”' },
      { target: '.cal-event', title: 'เปิดงาน', text: 'กดรายการในปฏิทินเพื่อดูรายละเอียด', missing: 'เดือนนี้ยังไม่มีงาน' },
    ] },
  { id: 'talk', title: 'การสนทนาและแจ้งเตือน', about: 'ถาม ตอบ และ @mention คนในทีม',
    prepare: 'เรื่องที่อยากถามหรืออัปเดต', result: 'คนที่ถูก @mention ได้รับแจ้งเตือน และตอบในหัวข้อเดียวกัน',
    stuck: 'ถ้าไม่ได้รับแจ้งเตือน ตรวจการตั้งค่าในหน้าแจ้งเตือน',
    steps: [
      { go: '#community', target: '[data-action="topic"]', title: 'เขียนอัปเดต', text: 'กด “ตั้งกระทู้ใหม่” พิมพ์ @ ตามด้วยชื่อเพื่อเรียกคน แล้วโพสต์เอง' },
      { target: '.bell', click: true, title: 'เปิดแจ้งเตือน', text: 'กดปุ่ม “แจ้งเตือน” ด้านบน' },
      { go: '#notifications', target: '#notice-content', title: 'ตอบในหัวข้อ', text: 'กดรายการแจ้งเตือนเพื่อไปตอบที่หัวข้อนั้น' },
    ] },
  { id: 'portfolio', title: 'จัด Learning Portfolio', about: 'ผลงานและหลักฐานของคุณ',
    prepare: 'ชื่อผลงาน บทบาทของคุณ และหลักฐาน', result: 'หน้าพอร์ตแสดงผลงานเด่นตามที่คุณจัด',
    stuck: 'ถ้ายังไม่มีผลงาน กด “+ เพิ่มผลงาน” ก่อน',
    steps: [
      { go: '#learning', target: '[data-action="portfolio-card"]', title: 'เพิ่มผลงานและหลักฐาน', text: 'กด “+ เพิ่มผลงาน” แนบหลักฐาน แล้วบันทึกเอง' },
      { go: '#learning', target: 'a[href="#learning?edit=1"]', click: true, title: 'เปิดตัวแต่งพอร์ต', text: 'กด “แต่งพอร์ต”' },
      { target: '#pf-featured', title: 'เลือกผลงานเด่น', text: 'เลือกหนึ่งชิ้นให้ขึ้นบนสุด', missing: 'กด “แต่งพอร์ต” ก่อน' },
      { target: '#pf-preview', title: 'ดูตัวอย่าง', text: 'สลับ Desktop หรือ Mobile เพื่อดูหน้าจริง', missing: 'กด “แต่งพอร์ต” ก่อน' },
      { target: '[data-pf-act="save"]', title: 'บันทึกการจัดวาง', text: 'พอใจแล้วกด “บันทึกการจัดวาง” เอง', missing: 'กด “แต่งพอร์ต” ก่อน' },
    ] },
  { id: 'team', title: 'เริ่มดูแลทีม', about: 'สำหรับผู้ดูแล', can: isAdmin,
    prepare: 'รหัสบัญชีของสมาชิก ชื่อไซต์ และรอบรายงาน', result: 'สมาชิกเข้าระบบได้ตามสิทธิ์ ไซต์มีผู้รับผิดชอบ และมีรอบรายงานให้ส่ง',
    stuck: 'ถ้าสมาชิกยังเข้าไม่ได้ ตรวจรหัสบัญชีและช่อง “เปิดใช้งาน”',
    steps: [
      { go: '#admin', target: '.adm-cards, #admin-content .panel', title: 'ดูเรื่องที่ต้องจัดการ', text: 'การ์ดแต่ละใบกดเข้ารายการที่ต้องแก้ได้' },
      { go: '#admin?view=members', target: '[data-action="member"]', title: 'เพิ่มสมาชิก', text: 'กด “เพิ่มสมาชิก” ใช้รหัสบัญชีที่สมาชิกส่งให้' },
      { go: '#admin?view=members', target: '.adm-row', title: 'ตรวจสิทธิ์', text: 'ดูว่าแต่ละคนได้สิทธิ์สมาชิก หัวหน้าทีม หรือผู้ดูแลถูกต้อง' },
      { go: '#admin?view=sites', target: '[data-action="site"]', title: 'เพิ่มไซต์', text: 'กด “เพิ่มไซต์” กรอกข้อมูลลูกค้าและความถี่รายงาน' },
      { go: '#admin?view=sites', target: '.adm-row [data-name="site.owner"]', title: 'กำหนดผู้รับผิดชอบ', text: 'กด “เปลี่ยนผู้รับผิดชอบ” ดูผลกระทบ แล้วกด “ยืนยัน”', missing: 'เพิ่มไซต์ก่อน' },
      { go: '#overview?settings=1', target: '[data-action="next-period"], [data-action="period"]', title: 'เริ่มรอบงาน', text: 'กด “เพิ่มรอบรายงาน” กำหนดช่วงและวันส่ง', missing: 'เพิ่มไซต์ก่อน จึงจะเพิ่มรอบได้' },
    ] },
];

const myLessons = () => lessons.filter((lesson) => !lesson.can || lesson.can());
const tourPref = () => ({ welcomed: false, lesson: null, step: 0, done: [], ...mineSetting('tour') });

function saveTour(change) {
  const value = { ...tourPref(), ...change };
  state.preferences = { ...state.preferences, mine: { ...state.preferences.mine, tour: value } };
  return saveMine('tour', value).catch((error) => showNotice('บันทึกความคืบหน้าบทเรียนไม่สำเร็จ: ' + error.message, true));
}

const startButton = (id, title, kind = 'secondary') =>
  `<button type="button" class="btn ${kind}" data-tour="start" data-id="${id}">${esc(title)}</button>`;

// Only tasks this person can actually do right now.
function firstTasks() {
  const choices = [['find', 'ค้นบทเรียน']];
  if (state.periods.some((item) => item.can_edit && !item.waived)) choices.push(['ctc', 'อัปเดตไซต์']);
  choices.push(['start', 'จัดโปรไฟล์']);
  if (isAdmin()) choices.unshift(['team', 'เริ่มดูแลทีม']);
  if (isLead()) choices.push(['assign', 'มอบหมายงาน']);
  return `<div class="row-actions" id="first-tasks">${choices.map(([id, title], index) => startButton(id, title, index ? 'secondary' : 'primary')).join('')}</div>`;
}

const welcomeCard = () => tourPref().welcomed ? '' : `<section class="welcome-card" aria-labelledby="welcome-title">
  ${mascot('welcome', true)}<div><h2 id="welcome-title">เริ่มตรงนี้ อยากทำอะไรก่อน?</h2>${firstTasks()}
  <button type="button" class="textbtn" data-tour="later">ไว้ทำทีหลัง</button></div></section>`;

const guideButton = () => `<a class="btn primary guide-open" href="#guide">${icon('info')}สอนฉันทำ</a>`;

function guidePage() {
  const pref = tourPref();
  const resume = pref.lesson && myLessons().find((lesson) => lesson.id === pref.lesson);
  return heading('วิธีใช้', 'อ่านเอง หรือกด “สอนฉันทำ” ให้พาไปทีละขั้น', '', 'welcome') + teamHelpPanel() +
    (resume ? `<p class="work-permission">ค้างอยู่ที่ “${esc(resume.title)}” ขั้นที่ ${pref.step + 1}
      ${startButton(resume.id, 'กลับมาเรียนต่อ', 'primary').replace('data-tour="start"', 'data-tour="resume"')}</p>` : '') +
    panel('เริ่มจากงานไหนดี', `<div class="section-body">${firstTasks()}</div>`, '', 'info') +
    panel('บทเรียนทั้งหมด', myLessons().map((lesson) => `<details class="lesson" id="lesson-${lesson.id}">
      <summary><span>${esc(lesson.title)}</span>${pref.done.includes(lesson.id) ? pill('เรียนแล้ว', 'green', 'status-success') : ''}
        <small class="sub">${esc(lesson.about)}</small></summary>
      <div class="lesson-body"><p><b>ต้องเตรียม:</b> ${esc(lesson.prepare)}</p>
        <ol>${lesson.steps.map((step) => `<li><b>${esc(step.title)}</b> — ${esc(step.text)}</li>`).join('')}</ol>
        <p><b>ทำเสร็จจะเห็น:</b> ${esc(lesson.result)}</p><p><b>ไปต่อไม่ได้:</b> ${esc(lesson.stuck)}</p>
        ${startButton(lesson.id, 'สอนฉันทำ: ' + lesson.title, 'primary')}</div></details>`).join(''), '', 'document') +
    panel('คำที่เจอบ่อย', `<dl class="metadata section-body">${description('CTC', 'งานดูแลไซต์ลูกค้าเดิม')}
      ${description('NDP', 'ข้อเสนอและการทดลองเพื่อพัฒนางานใหม่')}${description('AAR', 'After Action Review — บันทึกทบทวนหลังจบงาน')}
      ${description('POC', 'Proof of Concept — การทดลองว่าแนวคิดใช้ได้จริงไหม')}</dl>`, '', 'info') +
    panel('ยังติดอยู่', `<div class="section-body"><p>ติดต่อ: ${esc(state.support || 'ผู้ดูแลทีม BAAI')}</p>
      ${buttonLink(link('report', { from: 'guide' }), 'แจ้งปัญหา')}</div>`, '', 'discussion');
}

// ---- Coach ----
let tour = null;
let coachTimer;
let coachSettled = false;
let coachFrame = 0;
let coachScrolled = false;
const coach = document.createElement('section');
coach.id = 'coach';
coach.setAttribute('role', 'region');
coach.setAttribute('aria-label', 'คำแนะนำทีละขั้น');

const visibleIn = (root, selector) => [...root.querySelectorAll(selector)]
  .find((element) => !coach.contains(element) && element.getClientRects().length);

function goStep(index, focus = true) {
  const { lesson } = tour;
  if (index >= lesson.steps.length) return finishTour();
  tour = { lesson, index: Math.max(0, index), focus };
  clearNotice();
  coachSettled = false;
  coachScrolled = false;
  coach.dataset.view = '';
  clearTimeout(coachTimer);
  coachTimer = setTimeout(() => { coachSettled = true; scheduleCoach(); }, 1500);
  const step = lesson.steps[tour.index];
  if (step.go && !modal.open && location.hash !== step.go) {
    // The page change moves focus to its own title, so the card is drawn after it.
    tour = { ...tour, turning: true };
    coach.remove();
    location.hash = step.go;
  }
  void saveTour({ welcomed: true, lesson: lesson.id, step: tour.index });
  scheduleCoach();
}

function startTour(id, index = 0) {
  const lesson = myLessons().find((item) => item.id === id);
  if (!lesson) return;
  tour = { lesson, index: 0 };
  const step = lesson.steps[index];
  // Picking up midway: open the nearest earlier page this step sits on.
  const page = lesson.steps.slice(0, index + 1).reverse().find((item) => item.go)?.go;
  if (!step?.go && page && !modal.open) location.hash = page;
  goStep(index);
}

function finishTour() {
  const { lesson } = tour;
  closeCoach();
  void saveTour({ lesson: null, step: 0, done: [...new Set([...tourPref().done, lesson.id])] });
  showNotice(`จบบทเรียน “${lesson.title}” แล้ว`);
  render();
}

function closeCoach() {
  tour = null;
  clearTimeout(coachTimer);
  coach.remove();
  document.querySelector('.tour-target')?.classList.remove('tour-target');
}

function scheduleCoach() {
  if (coachFrame || !tour) return;
  coachFrame = requestAnimationFrame(() => { coachFrame = 0; drawCoach(); });
}

function drawCoach() {
  if (!tour || tour.turning) return;
  if (!state) return closeCoach();
  const { lesson, index } = tour;
  const step = lesson.steps[index];
  // A form the step did not ask for gets the whole screen.
  // A form is open that this step does not use: the card stays inside it and says how to go on.
  const away = modal.open && !step.dialog;
  const root = step.dialog ? modal : app;
  const target = away || (step.dialog && !modal.open) || (step.needs && !step.needs()) ? null : visibleIn(root, step.target) ??
    (step.target === '.bell' ? visibleIn(document, step.target) : null);
  for (const marked of document.querySelectorAll('.tour-target')) if (marked !== target) marked.classList.remove('tour-target');
  const missing = !away && !target && coachSettled;
  const view = [lesson.id, index, away ? 'away' : target ? 'found' : missing ? 'missing' : 'waiting'].join();
  const host = modal.open ? modalContent.querySelector('.form-scroll') ?? modalContent : document.body;
  coach.classList.toggle('coach-inline', modal.open);
  if (coach.parentNode !== host) {
    if (modal.open) host.prepend(coach);
    else host.append(coach);
  }
  if (coach.dataset.view !== view) {
    coach.dataset.view = view;
    const text = away ? 'บันทึกหรือปิดฟอร์มนี้ก่อน แล้วค่อยทำขั้นนี้ต่อ' :
      missing ? step.missing ?? 'หน้านี้ยังไม่มีส่วนที่ต้องใช้ กด “ข้าม” ไปขั้นต่อไปได้' : step.text;
    coach.innerHTML = `${mascot('welcome', true)}<div class="coach-copy" aria-live="polite">
        <p class="coach-count">${esc(lesson.title)} · ขั้นที่ ${index + 1} จาก ${lesson.steps.length}</p>
        <h2 tabindex="-1">${esc(step.title)}</h2><p>${esc(text)}</p></div>
      <div class="coach-actions">
        ${index ? '<button type="button" class="textbtn" data-tour="back">ย้อนกลับ</button>' : ''}
        ${target ? '<button type="button" class="textbtn" data-tour="point">ไปที่จุดที่ชี้</button>' : ''}
        <button type="button" class="textbtn" data-tour="close">ปิด</button>
        ${step.click || missing || away ? '<button type="button" class="btn secondary" data-tour="next">ข้าม</button>' :
          `<button type="button" class="btn primary" data-tour="next">${index + 1 === lesson.steps.length ? 'จบบทเรียน' : 'ถัดไป'}</button>`}
      </div>`;
    if (tour.focus) {
      tour = { ...tour, focus: false };
      coach.querySelector('h2').focus({ preventScroll: true });
    }
  }
  if (target) {
    target.classList.add('tour-target');
    if (!coachScrolled) {
      coachScrolled = true;
      target.scrollIntoView({ block: 'center' });
    }
  }
  placeCoach(target);
}

// The card moves to the top when it would sit over what has to be pressed.
function placeCoach(target) {
  if (modal.open) return;
  coach.classList.remove('coach-top');
  if (!target) return;
  const card = coach.getBoundingClientRect();
  const spot = target.getBoundingClientRect();
  const covers = spot.bottom > card.top && spot.top < card.bottom && spot.right > card.left && spot.left < card.right;
  if (covers) coach.classList.add('coach-top');
}

new MutationObserver((changes) => {
  if (tour && changes.some((change) => !coach.contains(change.target))) scheduleCoach();
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
window.addEventListener('resize', scheduleCoach);
window.addEventListener('hashchange', () => {
  if (tour?.turning) tour = { ...tour, turning: false };
  coachScrolled = false;
  scheduleCoach();
});

const advanceFor = (kind) => (event) => {
  if (!tour) return;
  const step = tour.lesson.steps[tour.index];
  if (!step[kind] || !event.target.closest?.(step.target) || coach.contains(event.target)) return;
  const index = tour.index;
  // After the app has handled the same event.
  setTimeout(() => { if (tour?.index === index) goStep(index + 1, false); }, 0);
};
document.addEventListener('click', advanceFor('click'), true);
document.addEventListener('change', advanceFor('change'), true);

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-tour]');
  if (!button || !state) return;
  const { tour: act, id } = button.dataset;
  if (act === 'start') startTour(id);
  else if (act === 'resume') startTour(id, tourPref().step);
  else if (act === 'later') { void saveTour({ welcomed: true }); render(); }
  else if (!tour) return;
  else if (act === 'next') goStep(tour.index + 1);
  else if (act === 'back') {
    if (modal.open && !tour.lesson.steps[tour.index - 1].dialog) closeDialog();
    goStep(tour.index - 1);
  } else if (act === 'close') {
    closeCoach();
    showNotice('ปิดบทเรียนแล้ว กลับมาเรียนต่อได้ที่ “วิธีใช้”', false, '', false);
  } else if (act === 'point') {
    const marked = document.querySelector('.tour-target');
    const control = marked?.matches('a,button,input,select,textarea') ? marked : marked?.querySelector('a,button,input,select,textarea');
    marked?.scrollIntoView({ block: 'center' });
    control?.focus();
  }
});
