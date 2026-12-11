// "หาคนช่วย": search by problem, ask for advice or assign, and follow what happened.
const helpStatus = { waiting: ['รอตอบรับ', 'orange'], info: ['ขอรายละเอียดเพิ่ม', 'blue'], active: ['กำลังช่วย', 'blue'],
  done: ['เสร็จแล้ว', 'green'], declined: ['ปฏิเสธ', 'red'], cancelled: ['ยกเลิกแล้ว', ''] };
const helpKinds = { consult: 'ขอคำปรึกษา', assign: 'มอบหมายงาน' };
const readinessNames = { available: 'พร้อมช่วย', limited: 'ช่วยได้บางส่วน', busy: 'ไม่ว่าง' };
const openHelp = (item) => ['waiting', 'info', 'active'].includes(item.status);
const helpIncoming = () => state.requests.filter((item) => item.recipient_id === state.user.id && ['waiting', 'active'].includes(item.status));
const helpAnswers = () => state.requests.filter((item) => item.requester_id === state.user.id && item.status === 'info');
let finderResult;

const helpSourceUrl = (source) => !source ? '' : source.kind === 'ctc' ? link('ctc', { site: source.parent, id: source.id }) :
  link({ ndp: 'ndp', community: 'community', skill: 'skills' }[source.kind], { id: source.id });
const findHelpButton = (kind, id, label = 'หาคนช่วย') => buttonLink(link('help', { from: `${kind}:${id}` }), label);

// state.requests holds only this person's requests, so a source page shows nothing about anyone else's.
function sourceRequests(kind, id) {
  const items = state.requests.filter((item) => item.source?.kind === kind && item.source.id === id);
  if (!items.length) return '';
  return `<section class="source-requests" aria-label="คำขอของงานนี้"><h4>คำขอของงานนี้ที่เกี่ยวกับฉัน</h4><ul>${items.map((item) => {
    const received = item.recipient_id === state.user.id;
    return `<li>${textLink(link('help', { tab: received ? 'inbox' : 'sent' }), item.title)}
      <span class="sub">${helpKinds[item.kind]} · ${received ? 'จาก ' + esc(item.requester_name) : 'ถึง ' + esc(item.recipient_name)}</span>
      ${pill(...helpStatus[item.status])}</li>`;
  }).join('')}</ul></section>`;
}

function helpBanner() {
  const incoming = helpIncoming().length;
  const answers = helpAnswers().length;
  if (!incoming && !answers) return '';
  return `<p class="help-banner">${incoming ? textLink(link('help', { tab: 'inbox' }), `คำขอและงานที่รอคุณ ${incoming}`) : ''}
    ${answers ? textLink(link('help', { tab: 'sent' }), `ผู้รับขอรายละเอียดเพิ่ม ${answers}`) : ''}</p>`;
}

const helpStepButton = (item, move, title, css = 'btn secondary') =>
  `<button type="button" class="${css}" data-action="help-move" data-id="${esc(item.id + ':' + move)}">${title}</button>`;

function helpCard(item) {
  const received = item.recipient_id === state.user.id;
  const steps = received ? [
    ['waiting', 'info'].includes(item.status) ? helpStepButton(item, 'accept', 'รับเรื่อง', 'btn primary') + helpStepButton(item, 'decline', 'ปฏิเสธ') : '',
    item.status === 'waiting' ? helpStepButton(item, 'ask', 'ขอรายละเอียดเพิ่ม') : '',
    item.status === 'active' ? helpStepButton(item, 'finish', 'เสร็จแล้ว', 'btn primary') : '',
  ] : [
    item.status === 'info' ? helpStepButton(item, 'reply', 'ตอบรายละเอียด', 'btn primary') : '',
    openHelp(item) ? helpStepButton(item, 'cancel', 'ยกเลิกคำขอ') : '',
    item.status === 'done' && item.kind === 'consult' && !item.confirmed_at ? helpStepButton(item, 'confirm', 'ยืนยันว่าเสร็จตามที่ตกลง', 'btn primary') : '',
  ];
  return `<article class="compact-item help-item" data-request="${esc(item.id)}">
    <div class="itemtop"><h3>${esc(item.title)}</h3><div class="badges">${pill(helpKinds[item.kind])}${pill(...helpStatus[item.status])}</div></div>
    <p class="sub">${received ? 'จาก ' + esc(item.requester_name) : 'ถึง ' + esc(item.recipient_name)} · ${item.due_on ?
      (item.kind === 'assign' ? 'กำหนดส่ง ' : 'อยากได้คำตอบ ') + esc(longDay(item.due_on)) : 'ไม่ระบุวัน'}</p>
    <dl class="metadata">${description(item.kind === 'assign' ? 'เป้าหมาย' : 'ปัญหา', item.problem)}
      ${item.tried ? description('สิ่งที่ลองแล้ว', item.tried) : ''}${item.skills ? description('ทักษะที่ต้องการ', item.skills) : ''}${item.project ? description('โปรเจกต์หรือลูกค้า', item.project) : ''}${item.effort ? description('แรงที่ใช้', helpEfforts[item.effort]) : ''}${item.work_mode ? description('รูปแบบงาน', helpModes[item.work_mode]) : ''}${item.place ? description('สถานที่', item.place) : ''}</dl>
    ${item.source ? `<p>งานต้นทาง: ${textLink(helpSourceUrl(item.source), item.source.title)}</p>` : ''}
    <details><summary>ประวัติ ${item.events.length} รายการ</summary><ul class="help-history">${item.events.map((event) =>
      `<li><b>${helpStatus[event.status][0]}</b> · ${esc(event.actor_name)} · ${esc(timeLabel(event.created_at))}${event.note ? `<p>${esc(event.note)}</p>` : ''}</li>`).join('')}</ul></details>
    <div class="row-actions">${steps.join('')}</div></article>`;
}

function helpList(items, nothing) {
  const sorted = [...items].sort((a, b) => Number(openHelp(b)) - Number(openHelp(a)) || String(a.due_on || '9').localeCompare(String(b.due_on || '9')));
  return sorted.map(helpCard).join('') || empty(nothing);
}

function finderForm(params, result) {
  const value = (key, fallback = '') => esc(params.has(key) ? params.get(key) : fallback);
  const input = (key, title, current, type = 'text', hint = '') => `<div class="formgroup"><label for="finder-${key}">${title}</label>
    <input id="finder-${key}" name="${key}" type="${type}" value="${current}" maxlength="300" placeholder="${hint}"></div>`;
  return `<form class="finder-form" data-finder role="search">
    ${input('q', 'ปัญหาหรือคำค้น', value('q'), 'search', 'เช่น อ่านใบแจ้งหนี้สแกนไม่ครบ')}
    ${input('must', 'ทักษะที่จำเป็น (คั่นด้วยจุลภาค)', value('must', result?.skills.must.join(', ') ?? ''), 'text', 'เช่น OCR, SAP')}
    ${input('nice', 'ทักษะเสริม', value('nice'), 'text', 'เช่น Power Automate')}
    <div class="formrow">${input('start', 'ต้องการช่วยตั้งแต่', value('start', result?.start ?? ''), 'date')}${input('end', 'ถึง', value('end', result?.end ?? ''), 'date')}</div>
    <input type="hidden" name="from" value="${value('from')}">
    <button type="submit" class="btn primary">ค้นหาคน</button></form>`;
}

function readinessText(person) {
  const item = person.availability;
  if (!item) return 'ยังไม่ระบุความพร้อม';
  return `${readinessNames[item.status]}${item.until_on ? ' (ระบุถึง ' + longDay(item.until_on) + ')' : ''}${item.note ? ' · ' + item.note : ''}`;
}

const workUrl = (work, person) => work.kind === 'post' ? link('knowledge', { id: work.id }) :
  work.kind === 'community' ? link('community', { id: work.id }) : work.kind === 'ndp' ? link('ndp', { id: work.id }) :
    link('learning', { member: person.id });

function personCard(person) {
  const canSee = state.members.find((member) => member.id === person.id)?.portfolio_open;
  const lead = state.user.role === 'lead';
  const matched = [...person.matched_must, ...person.matched_nice];
  const reason = [matched.length ? 'ตรงทักษะ ' + matched.join(', ') : '', person.works[0] ? `${person.works[0].role}: ${person.works[0].title}` : ''].filter(Boolean).join(' · ');
  return `<article class="person-card" data-person="${esc(person.id)}">
    <header><h3>${esc(person.display_name)}</h3><p class="sub">${esc(person.team_name)} · ${labels.role[person.role]}</p></header>
    <p class="match-reason">${esc(reason)}</p>
    <p class="badges">${person.matched_must.map((name) => pill('ตรง ' + name, 'green')).join('')}
      ${person.matched_nice.map((name) => pill('เสริม ' + name, 'blue')).join('')}${person.missing.map((name) => pill('ยังไม่พบ ' + name, 'orange')).join('')}</p>
    ${person.works.length ? `<ul class="person-works">${person.works.map((work) => `<li><span class="sub">${esc(work.label)} · ${esc(work.role)}</span>
      ${textLink(workUrl(work, person), work.title)}${work.detail ? `<p class="excerpt">${esc(work.detail)}</p>` : ''}</li>`).join('')}</ul>` :
    '<p class="sub">ยังไม่มีผลงานที่ตรงซึ่งคุณเปิดได้</p>'}
    ${person.claims.length ? `<p class="sub">${person.claims.map((claim) => `${esc(claim.role)}: ${esc(claim.title)}`).join('<br>')}</p>` : ''}
    ${person.assessments.length ? `<p class="sub">ประเมินตนเอง (ไม่ใช่การรับรอง): ${person.assessments.map((item) =>
      `${esc(item.title)} ระดับ ${item.level} เมื่อ ${esc(dateLabel(item.date))}`).join(' · ')}</p>` : ''}
    <p>ความพร้อม: ${esc(readinessText(person))}</p>
    <div class="row-actions">${canSee ? buttonLink(link('learning', { member: person.id }), 'ดูพอร์ต') : buttonLink(link('knowledge', { author: person.id }), 'ดูโพสต์ที่แชร์')}
      ${action('help-consult', 'ขอคำปรึกษา', person.id, 'primary')}${lead ? action('help-assign', 'มอบหมายงาน', person.id) : ''}</div></article>`;
}

function finderResults(result, params) {
  finderResult = result;
  const searched = result.skills.must.length || result.skills.nice.length;
  const partial = result.people.length && !result.people.some((person) => !person.missing.length);
  return `${result.source ? `<p class="finder-source">ค้นสำหรับ ${textLink(helpSourceUrl(result.source), result.source.title)} ตรวจและแก้ทักษะก่อนส่งคำขอได้</p>` : ''}
    ${finderForm(params, result)}
    ${!searched ? `<p class="sub">${result.source ? 'ยังไม่พบชื่อทักษะในรายการต้นทาง ' : ''}พิมพ์ปัญหาหรือทักษะที่ต้องการเพื่อเริ่มค้น</p>` :
    `<p role="status" class="result-count">พบ ${result.people.length} คน</p>
    ${partial ? '<p class="work-permission">ยังไม่มีคนที่ตรงครบทุกทักษะ ด้านล่างคือคนที่ตรงบางส่วนและสิ่งที่ยังขาด</p>' : ''}
    <div class="person-grid">${result.people.map(personCard).join('') || empty('ไม่พบคนที่ตรงจากข้อมูลที่คุณมีสิทธิ์เห็น ลองใช้ชื่อเครื่องมือหรือแท็กอื่น', true)}</div>
    <p class="field-hint">เรียงตามจำนวนทักษะจำเป็นที่ตรง ผลงานที่เกี่ยวข้อง แล้วความพร้อมที่ระบุไว้ ไม่ใช้คะแนนจากหน้าอันดับ
    ${state.user.role === 'lead' ? '' : 'ผลของคุณใช้โพสต์ คำตอบที่ถูกเลือก ข้อเสนอ NDP พอร์ตที่เปิดให้ทีม และสิ่งที่เจ้าตัวระบุไว้'}</p>`}`;
}

const finderUrl = (params) => {
  const query = new URLSearchParams(params);
  query.delete('tab');
  return '/api/finder?' + query;
};

function help(params) {
  const tab = ['inbox', 'sent'].includes(params.get('tab')) ? params.get('tab') : '';
  const incoming = state.requests.filter((item) => item.recipient_id === state.user.id);
  const sent = state.requests.filter((item) => item.requester_id === state.user.id);
  const top = heading('หาคนช่วย', 'ค้นคนจากโจทย์งานและผลงานที่เกี่ยวข้อง แล้วติดตามคำขอได้ในที่เดียว',
    action('help-availability', 'ความพร้อมของฉัน')) +
    pageTabs('help', params, [['', 'ค้นหาคน'], ['inbox', `คำขอเข้าและงานของฉัน (${helpIncoming().length})`], ['sent', `คำขอที่ส่ง (${sent.length})`]], 'มุมมองคำขอ');
  if (tab === 'inbox') return top + panel('คำขอเข้าและงานของฉัน', helpList(incoming, 'ยังไม่มีคำขอหรืองานที่ส่งถึงคุณ'), '', 'team');
  if (tab === 'sent') return top + panel('คำขอที่ส่ง', helpList(sent, 'คุณยังไม่ได้ส่งคำขอ'), '', 'discussion');
  return top + '<div id="finder" aria-live="polite"><div class="loading-block" role="status"><span>กำลังค้นหา…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
}

const helpEfforts = { quick: 'ไม่เกิน 15 นาที', hours: 'ไม่กี่ชั่วโมง', day: 'ราวหนึ่งวัน', days: 'หลายวัน' };
const helpModes = { remote: 'ทำทางไกล', onsite: 'ต้องไปที่หน้างาน', either: 'ได้ทั้งสองแบบ' };

// The draft starts from the search and the source item; everything stays editable before sending.
function helpForm(kind, recipient, found = finderResult) {
  const person = found.people.find((item) => item.id === recipient);
  const source = found.source;
  const assign = kind === 'assign';
  const skills = [...found.skills.must, ...found.skills.nice].join(', ');
  formDialog(`${helpKinds[kind]} · ${person.display_name}`, 'ตรวจข้อมูลก่อนส่ง',
    hidden('request_key', crypto.randomUUID()) + hidden('kind', kind) + hidden('recipient_id', recipient) +
    hidden('source_kind', source?.kind) + hidden('source_id', source?.id) +
    field('title', 'หัวข้อ', source?.title ?? found.q, { max: 150 }) +
    area('problem', assign ? 'เป้าหมายของงาน' : 'ปัญหา', assign ? '' : found.q) +
    (assign ? '' : area('tried', 'สิ่งที่ลองแล้ว', '', false)) +
    field('skills', 'ทักษะที่ต้องการ', skills, { required: false, max: 300 }) +
    field('project', 'โปรเจกต์หรือลูกค้า', (source?.title ?? '').slice(0, 100), { required: false, max: 100 }) +
    select('effort', 'แรงที่ใช้โดยประมาณ', '', Object.entries(helpEfforts), { required: false, placeholder: 'ไม่ระบุ' }) +
    select('work_mode', 'รูปแบบงาน', '', Object.entries(helpModes), { required: false, placeholder: 'ไม่ระบุ' }) +
    field('place', 'สถานที่', '', { required: false, max: 100 }) +
    field('due_on', assign ? 'วันกำหนดส่ง' : 'วันที่อยากได้คำตอบ', found.end, { type: 'date', required: assign }) +
    `<div class="share-preview"><b>${esc(person.display_name)} จะเห็น:</b> ชื่อคุณ และทุกช่องด้านบน${source ?
      ` และลิงก์ “${esc(source.title)}” ซึ่งสมาชิกทีมเปิดได้ตามสิทธิ์เดิม` : ''} ผู้อื่นในทีมไม่เห็นคำขอนี้ เอกสารลูกค้าภายนอกยังใช้สิทธิ์ของต้นทาง
      อย่าใส่ข้อมูลลูกค้าที่ผู้รับไม่ควรเห็น${assign ? '<br>การมอบหมายไม่ได้ให้สิทธิ์แก้รายงานของไซต์' : ''}</div>`,
    '/api/help-requests', 'help-new', { submit: `<button type="submit" class="btn primary">${assign ? 'ยืนยันมอบหมาย' : 'ส่งคำขอ'}</button>` });
}

const helpMoveTitles = { accept: 'รับเรื่อง', decline: 'ปฏิเสธคำขอ', ask: 'ขอรายละเอียดเพิ่ม', reply: 'ตอบรายละเอียด', finish: 'ปิดงานว่าเสร็จแล้ว', cancel: 'ยกเลิกคำขอ', confirm: 'ยืนยันว่าเสร็จตามที่ตกลง' };
function helpMoveForm(target) {
  const [id, move] = target.split(':');
  const item = state.requests.find((request_) => request_.id === id);
  formDialog(helpMoveTitles[move], item.title, hidden('move', move) + hidden('version', item.updated_at) +
    area('note', move === 'ask' ? 'ต้องการรายละเอียดอะไร' : move === 'reply' ? 'รายละเอียด' : 'ข้อความถึงอีกฝ่าย', '', ['ask', 'reply'].includes(move)),
  `/api/help-requests/${encodeURIComponent(id)}/move`, 'help-move');
}

function availabilityForm() {
  const item = state.availability || {};
  formDialog('ความพร้อมของฉัน', 'สมาชิกทุกคนในทีมเห็นข้อมูลนี้ในหน้าหาคนช่วย',
    field('status', 'ความพร้อมช่วยงาน', item.status, { choices: Object.entries(readinessNames), placeholder: 'ยังไม่ระบุ', required: false }) +
    field('until_on', 'ข้อมูลนี้ใช้ถึงวันที่', item.until_on, { type: 'date', required: false }) +
    field('topics', 'เรื่องที่ฉันช่วยได้ (คั่นด้วยจุลภาค)', item.topics, { required: false, max: 300 }) +
    field('note', 'หมายเหตุ', item.note, { required: false, max: 300 }), '/api/help-availability', 'help-availability');
}

app.addEventListener('submit', (event) => {
  if (!event.target.matches('[data-finder]')) return;
  event.preventDefault();
  const params = new URLSearchParams();
  const data = new FormData(event.target);
  for (const [key, value] of data) {
    // An emptied skill box is an edit too; leaving it untouched on a first search keeps the suggestions.
    if (value.trim() || (key === 'must' && finderResult?.skills.must.length)) params.set(key, value.trim());
  }
  const destination = link('help', params);
  if (location.hash === destination) render(true);
  else location.hash = destination;
});

// Drawn by React (web/help); `help` above is the old screen. The people found for a search come from the finder request.
const helpView = (params) => statePageView('help', 'หาคนช่วย', help, params);
statePages.help = {
  label: 'หาคนช่วย',
  mount: (element, params, onError) => reactPages.mountHelp(element, { state, query: params.toString() }, onError),
};

const loadFinder = (params, sequence) => loadReactSection({
  name: 'finder', label: 'ผลการค้นหาคน', url: finderUrl(params), element: 'finder', sequence, holderId: 'react-finder',
  legacy: (data) => finderResults(data, params), loading: 'กำลังค้นหา…', taken: (data) => { finderResult = data; },
  mount: (element, data, onError) => reactPages.mountFinder(element, {
    result: data, query: params.toString(), role: state.user.role, portfolioOpen: state.members.filter((member) => member.portfolio_open).map((member) => member.id),
  }, onError),
});
