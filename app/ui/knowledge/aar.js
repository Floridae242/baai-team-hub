// Shared AAR rounds: the forms and buttons. The list and the board are drawn by React (web/aar); the summary is written
// in the ordinary post editor, so preview, drafts, publishing and search are the ones every post has.
// The kinds of review a round can be. The sections are always the same five; only their titles change.
// web/aar/formats.ts holds the table the board is drawn from, with the hints.
const aarFormatList = [
  ['debrief', 'ทบทวนสั้นหลังจบงาน', 'จบงานหรือจบรอบแล้ว ทุกคนเติมการ์ดตามหัวข้อมาตรฐาน',
    ['สิ่งที่คาดหวังไว้', 'สิ่งที่เกิดขึ้นจริง', 'สิ่งที่ทำได้ดี และเพราะอะไร', 'สิ่งที่ควรปรับปรุง', 'บทเรียนและสิ่งที่จะทำต่อ']],
  ['working', 'Working session', 'หลังประชุมหรือ session ที่ทำงานร่วมกัน เน้นสิ่งที่ตกลงและงานที่ต้องทำต่อ',
    ['เป้าหมายของ session', 'สิ่งที่ตกลงและทำได้จริง', 'สิ่งที่ช่วยให้ session ไปได้ดี', 'อุปสรรคและข้อควรระวัง', 'งานต่อและผู้รับผิดชอบ']],
  ['interview', 'สัมภาษณ์แล้วตรวจทาน', 'คนหนึ่งสัมภาษณ์ แล้วผู้ให้ข้อมูลตรวจทานสิ่งที่จดไว้ก่อนเผยแพร่',
    ['ประเด็นที่ตั้งใจถาม', 'สิ่งที่ผู้ให้ข้อมูลเล่า', 'สิ่งที่ยืนยันแล้วว่าใช้ได้', 'สิ่งที่ยังไม่ชัดหรือต้องตรวจทาน', 'สิ่งที่ต้องตามต่อ']],
];
const aarSectionKeys = ['expected', 'actual', 'well', 'improve', 'next'];
// The section choices of the round on screen, titled by its format.
const aarSectionOptions = () => {
  const titles = (aarFormatList.find(([id]) => id === shownRound?.format) ?? aarFormatList[0])[3];
  return aarSectionKeys.map((key, index) => [key, titles[index]]);
};
// Headings of the published summary. The last one is the paragraph an AAR post highlights as next time's action.
const aarSummaryHeads = { expected: '## ตั้งใจไว้', actual: '## เกิดอะไรจริง', well: '## ทำได้ดี และเพราะอะไร', improve: '## ข้อควรระวัง' };
const aarWritingHint = 'พิมพ์ได้อิสระ ขึ้นต้นบรรทัดด้วย "- " เป็นรายการ "## " เป็นหัวข้อย่อย และครอบด้วย ** เพื่อเน้น';
let shownRound = null;

const aarUnavailable = () => '<p role="alert">หน้า AAR ร่วมกันใช้ได้กับหน้าแบบใหม่เท่านั้น ลองโหลดหน้านี้ใหม่ ถ้ายังไม่ได้ให้แจ้งผู้ดูแล</p>' +
  action('render', 'ลองอีกครั้ง') + textLink(link('aar'), 'ไปหน้า AAR');

function aarRoundView(params) {
  return `${params.has('id') ? textLink(link('aar-round'), '← รอบ AAR ของฉัน') : textLink(link('aar'), '← บทเรียน AAR')}
    <div id="aar-content">${knowledgeLoading('กำลังโหลดรอบ AAR…')}</div>`;
}

function loadAar(params, sequence) {
  const id = params.get('id');
  shownRound = null;
  return loadReactSection({
    name: 'aar', label: 'AAR ร่วมกัน', url: '/api/aar-rounds' + (id ? '/' + encodeURIComponent(id) : ''), element: 'aar-content', sequence,
    legacy: aarUnavailable, loading: 'กำลังโหลดรอบ AAR…', taken: (data) => { shownRound = id ? data : null; },
    mount: (element, data, onError) => reactPages.mountAar(element, { data, userId: state.user.id }, onError),
  });
}

const aarList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);

function aarRoundForm(round = {}) {
  const members = state.members.map((person) => [person.id, person.display_name]);
  const chosen = new Set(round.participants?.map((person) => person.id) ?? [state.user.id]);
  const siteId = round.site?.id ?? round.site_id ?? '';
  formDialog(round.id ? 'แก้รายละเอียดรอบ AAR' : 'สร้าง AAR ร่วมกัน',
    'กระดานระหว่างทบทวนเห็นเฉพาะผู้ร่วมรอบ บทสรุปจะเห็นทั้งทีมเมื่อเจ้าของรอบเผยแพร่',
    hidden('version', round.updated_at ?? '') + hidden('request_key', crypto.randomUUID()) +
    field('title', 'ชื่อรอบ', round.title, { max: 150, hint: 'เช่น ทบทวนการส่งแดชบอร์ดยอดขาย' }) +
    field('project', 'ชื่อโปรเจกต์', round.project, { max: 100 }) +
    select('format', 'รูปแบบการทบทวน', round.format ?? 'debrief', aarFormatList.map(([id, name, about]) => [id, `${name} · ${about}`])) +
    `<fieldset class="aar-people"><legend>ผู้ร่วมทบทวน</legend>${members.map(([id, name]) =>
      toggle('p:' + id, name, chosen.has(id))).join('')}</fieldset>` +
    `<details class="optional"${round.id || siteId ? ' open' : ''}><summary>ข้อมูลเพิ่มเติม (เติมภายหลังได้)</summary><div>` +
    select('site_id', 'ไซต์', siteId, siteOptions(state.sites), { required: false, placeholder: 'ไม่ระบุ' }) +
    field('company', 'บริษัทหรือลูกค้า', round.company, { max: 80, required: false }) +
    field('period', 'ช่วงเวลา', round.period, { max: 60, required: false, hint: 'เช่น 2–4 ธ.ค.' }) +
    field('technologies', 'เทคโนโลยี', round.technologies?.join(', '), { max: 414, required: false, hint: 'คั่นด้วยจุลภาค เช่น Power BI, DAX' }) +
    field('skills', 'ทักษะ', round.skills?.join(', '), { max: 414, required: false, hint: 'คั่นด้วยจุลภาค รวมกับเทคโนโลยีได้ไม่เกิน 8 รายการ' }) +
    select('owner_id', 'ผู้รับผิดชอบรอบ', round.owner_id ?? state.user.id, members) + '</div></details>',
    '/api/aar-rounds' + (round.id ? '/' + encodeURIComponent(round.id) : ''), 'aar-round',
    { submit: `<button type="submit" class="btn primary">${round.id ? 'บันทึก' : 'เปิดรอบ และคัดลอกลิงก์'}</button>` });
}

// Checkboxes become the participant list; the comma fields become arrays.
function aarRoundBody(body) {
  const entries = Object.entries(body);
  return {
    ...Object.fromEntries(entries.filter(([key]) => !key.startsWith('p:'))),
    participants: entries.filter(([key, checked]) => key.startsWith('p:') && checked).map(([key]) => key.slice(2)),
    technologies: aarList(body.technologies), skills: aarList(body.skills),
  };
}

const aarFollowFields = (card, hiddenAtFirst) => {
  const members = state.members.map((person) => [person.id, person.display_name]);
  if (card.owner_id && !members.some(([id]) => id === card.owner_id)) members.push([card.owner_id, card.owner_name]);
  return `<div data-aar-follow${hiddenAtFirst ? ' hidden' : ''}>${pair(
    select('owner_id', 'ผู้รับผิดชอบ', card.owner_id, members, { required: false, placeholder: 'ยังไม่ระบุ' }),
    field('due_on', 'กำหนดเวลา', card.due_on, { type: 'date', required: false }))}</div>`;
};

// A new card starts in a section; an existing one opens with its text, files and version.
function aarCardForm(card) {
  const editing = Boolean(card.id);
  formDialog(editing ? 'แก้การ์ด' : 'เพิ่มการ์ด', shownRound.title,
    hidden('version', card.updated_at ?? '') + (editing ? '' : hidden('request_key', crypto.randomUUID())) +
    select('section', 'หัวข้อ', card.section, aarSectionOptions()) +
    field('body', 'ข้อความ', card.body, { type: 'textarea', max: 2000, hint: aarWritingHint }) +
    aarFollowFields(card, card.section !== 'next') + evidenceFields(false),
    editing ? '/api/aar-cards/' + encodeURIComponent(card.id) : `/api/aar-rounds/${encodeURIComponent(shownRound.id)}/cards`, 'aar-card');
  startEvidence(modal.querySelector('form'), card.items ?? []);
}

// Moving keeps the words as they are, so the round owner may move another person's card.
function aarMoveForm(card) {
  formDialog('ย้ายการ์ด', card.body.slice(0, 80),
    hidden('version', card.updated_at) + hidden('body', card.body) + select('section', 'ย้ายไปหัวข้อ', card.section, aarSectionOptions()) +
    aarFollowFields(card, card.section !== 'next'),
    '/api/aar-cards/' + encodeURIComponent(card.id), 'aar-card', { submit: '<button type="submit" class="btn primary">ย้าย</button>' });
}

document.addEventListener('change', (event) => {
  if (event.target.name !== 'section') return;
  const follow = event.target.form?.querySelector('[data-aar-follow]');
  if (follow) follow.hidden = event.target.value !== 'next';
});

const aarCardById = (id) => shownRound?.cards.find((card) => card.id === id);

// A card as list lines; blank lines are dropped so each section stays one block.
function aarBullet(card) {
  const lines = card.body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const first = /^(- |## )/.test(lines[0]) ? lines[0] : '- ' + lines[0];
  const follow = [card.owner_id && 'ผู้รับผิดชอบ ' + card.owner_name, card.due_on && 'ภายใน ' + dateLabel(card.due_on)].filter(Boolean).join(' · ');
  return [first, ...lines.slice(1)].join('\n') + (follow ? ` (${follow})` : '');
}

function aarSummaryDraft(round, cards) {
  const blocks = aarSectionKeys.map((section) => {
    const chosen = cards.filter((card) => card.section === section);
    if (!chosen.length) return '';
    return (section === 'next' ? 'สิ่งที่ควรทำครั้งหน้า:' : aarSummaryHeads[section]) + '\n' + chosen.map(aarBullet).join('\n');
  }).filter(Boolean);
  // Links travel with the summary; uploaded files stay on the board with its restricted audience.
  const links = [...new Set(cards.flatMap((card) => card.items.filter((item) => item.kind === 'link').map((item) => item.url)))].slice(0, 5);
  return {
    title: round.title, type: 'aar', source: round.site ? 'ctc' : '',
    context: [round.project, round.site && 'ไซต์ ' + round.site.site_code, round.company, round.period].filter(Boolean).join(' · '),
    tags: [...new Set([...round.technologies, ...round.skills])], body: blocks.join('\n\n'), links, contact_id: round.owner_id,
    contact_name: round.owner_name,
  };
}

function aarSummarize() {
  const picked = [...app.querySelectorAll('[data-aar-pick]:checked')].map((box) => aarCardById(box.dataset.aarPick)).filter(Boolean);
  if (!picked.length) {
    showNotice('เลือกการ์ดที่จะนำเข้าบทสรุปอย่างน้อย 1 ใบ');
    return;
  }
  knowledgeEditor(aarSummaryDraft(shownRound, picked), 'aar');
  modal.querySelector('form').dataset.aarRound = shownRound.id;
  modal.querySelector('form').dataset.aarCards = picked.map((card) => card.id).join(',');
}

// Returns whether the link reached the clipboard.
async function aarCopyLink(id) {
  try {
    await navigator.clipboard.writeText(location.origin + '/' + link('aar-round', { id }));
    return true;
  } catch {
    return false;
  }
}

async function aarShare(id) {
  if (await aarCopyLink(id)) showNotice('คัดลอกลิงก์แล้ว เปิดได้เฉพาะผู้ร่วมรอบ');
  else showNotice('คัดลอกไม่สำเร็จ คัดลอกจากแถบที่อยู่ของเบราว์เซอร์แทน', true);
}
