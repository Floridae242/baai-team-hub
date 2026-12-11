// "ปรับมุมมอง": personal and team view settings, home layout, post templates and calendar editing.
const viewPageNames = ['calendar', 'ctc', 'knowledge', 'aar', 'ndp', 'community', 'learning', 'skills'];
const homeNames = { next: 'งานถัดไปของฉัน', recent: 'ความรู้ล่าสุด', community: 'ความเคลื่อนไหวในชุมชน', waiting: 'รอบรายงานที่ยังไม่ส่ง',
  skills: 'ทักษะที่ฉันยังไม่ประเมิน', updates: 'อัปเดตไซต์ล่าสุด', ndp: 'ข้อเสนอ NDP ล่าสุด' };
const defaultHome = () => ({ order: Object.keys(homeNames), hidden: [] });
const mineSetting = (key) => state.preferences?.mine[key];
const teamSetting = (key) => state.preferences?.team[key]?.value;
const canSetTeam = () => ['lead', 'admin'].includes(state.user.role);

// A personal default wins over the team's, and a link that already has settings wins over both.
const defaultQuery = (page) => mineSetting('views:' + page)?.default ?? teamSetting('views:' + page)?.default ?? '';
const pageHref = (page) => `#${page}${defaultQuery(page) ? '?' + defaultQuery(page) : ''}`;
function applyStartingView() {
  const { page } = route();
  if (!location.hash.includes('?') && defaultQuery(page)) history.replaceState(null, '', pageHref(page));
}
const homeLayout = () => mineSetting('home') ?? teamSetting('home') ?? null;

const viewButton = (kind, title, id = '', css = 'btn secondary') =>
  `<button type="button" class="${css}" data-view="${kind}" data-id="${esc(id)}">${esc(title)}</button>`;

function homeEditor(layout) {
  return `<ol class="home-order">${layout.order.map((key, index) => `<li data-key="${key}">
    <label class="check"><input type="checkbox" data-home-show${layout.hidden.includes(key) ? '' : ' checked'}>${homeNames[key]}</label>
    <span class="row-actions">${viewButton('home-up', 'ขึ้น', key, 'textbtn')}${viewButton('home-down', 'ลง', key, 'textbtn')}</span></li>`).join('')}</ol>
    <div class="row-actions">${viewButton('home-mine', 'บันทึกเฉพาะฉัน', '', 'btn primary')}${viewButton('home-reset', 'คืนค่าเริ่มต้น')}
    ${canSetTeam() ? viewButton('home-team', 'ตั้งเป็นค่าเริ่มต้นของทีม') + (teamSetting('home') ? viewButton('home-team-reset', 'ล้างค่าเริ่มต้นของทีม', '', 'textbtn') : '') : ''}</div>`;
}

function viewsEditor(page) {
  const mine = mineSetting('views:' + page);
  const saved = mine?.saved ?? [];
  const source = mine?.default != null ? 'ของฉัน' : teamSetting('views:' + page)?.default != null ? 'ของทีม' : 'ของระบบ';
  return `<p class="sub">ใช้ตัวกรองและมุมมองที่เปิดอยู่ตอนนี้ (ไม่รวมเดือนหรือรายการที่เลือก) · ค่าเริ่มต้นตอนนี้: ${source}</p>
    ${saved.length ? `<h3>มุมมองที่บันทึกไว้</h3><ul class="saved-views">${saved.map((item, index) => `<li>
      <a class="textbtn" href="#${page}${item.query ? '?' + esc(item.query) : ''}">${esc(item.name)}</a>${viewButton('delete', 'ลบ', index, 'textbtn')}</li>`).join('')}</ul>` : ''}
    <div class="formgroup"><label for="view-name">ชื่อมุมมอง</label><input id="view-name" maxlength="60" placeholder="เช่น CTC ที่ฉันดูแล"></div>
    <div class="row-actions">${viewButton('save', 'บันทึกเฉพาะฉัน', '', 'btn primary')}${viewButton('default', 'ใช้เป็นค่าเริ่มต้นของฉัน')}
      ${mine?.default != null ? viewButton('reset', 'คืนค่าเริ่มต้น', '', 'textbtn') : ''}</div>
    ${canSetTeam() ? `<h3>ค่าเริ่มต้นของทีม</h3><p class="sub">มีผลกับคนที่ยังไม่ได้ตั้งค่าเริ่มต้นของตัวเองในหน้านี้</p>
      <div class="row-actions">${viewButton('team', 'ตั้งเป็นค่าเริ่มต้นของทีม')}
      ${teamSetting('views:' + page) ? viewButton('team-reset', 'ล้างค่าเริ่มต้นของทีม', '', 'textbtn') : ''}</div>` : ''}`;
}

function templatesEditor() {
  const templates = teamSetting('templates') ?? {};
  return `<details><summary>เทมเพลตโพสต์และแท็กแนะนำของทีม</summary>
    <p class="sub">เทมเพลตเติมให้เฉพาะโพสต์ใหม่ โพสต์เดิมไม่เปลี่ยน</p>
    ${knowledgeTypeOptions.map(([type, name]) => `<div class="formgroup"><label for="template-${type}">เทมเพลต ${name}</label>
      <textarea id="template-${type}" data-template="${type}" maxlength="2000" rows="3">${esc(templates[type])}</textarea></div>`).join('')}
    <div class="formgroup"><label for="team-tags">แท็กแนะนำ (คั่นด้วยจุลภาค)</label><input id="team-tags" value="${esc((teamSetting('tags')?.tags ?? []).join(', '))}"></div>
    ${viewButton('templates', 'บันทึกเป็นค่าเริ่มต้นของทีม')}</details>`;
}

function viewDialog() {
  const { page } = route();
  const home = page === 'overview';
  if (!home && !viewPageNames.includes(page)) return showNotice('หน้านี้ยังไม่มีมุมมองให้ปรับ', false, '', false);
  modalContent.innerHTML = `<div class="modalhead"><div><h2 id="dialog-title" tabindex="-1" autofocus>ปรับมุมมอง${home ? 'หน้าแรก' : ''}</h2>
    <p>บันทึกกับบัญชีของคุณ</p></div><button type="button" class="close" data-action="close" aria-label="ปิดหน้าต่าง">${icon('close')}</button></div>
    <div class="form-scroll view-dialog">${home ? homeEditor(homeLayout() ?? defaultHome()) : viewsEditor(page)}
    ${['knowledge', 'aar'].includes(page) && canSetTeam() ? templatesEditor() : ''}
    <p class="field-error" id="view-error" role="alert"></p></div>`;
  if (!modal.open) modal.showModal();
}

function homeFromDialog() {
  const rows = [...modalContent.querySelectorAll('.home-order li')];
  return { order: rows.map((row) => row.dataset.key), hidden: rows.filter((row) => !row.querySelector('input').checked).map((row) => row.dataset.key) };
}

const saveMine = (key, value) => request('/api/preferences', { key, value });
const saveTeam = (key, value) => request('/api/team-settings', { key, value, version: state.preferences.team[key]?.updated_at ?? null });

async function viewAction(button) {
  const { view: kind, id } = button.dataset;
  if (kind === 'home-up' || kind === 'home-down') {
    const row = button.closest('li');
    const other = kind === 'home-up' ? row.previousElementSibling : row.nextElementSibling;
    if (other) other[kind === 'home-up' ? 'before' : 'after'](row);
    button.focus();
    return;
  }
  const { page, params } = route();
  const key = 'views:' + page;
  const current = params.toString();
  const mine = { default: null, saved: [], ...mineSetting(key) };
  const keep = (value) => value.default == null && !value.saved.length ? null : value;
  const name = document.getElementById('view-name')?.value.trim();
  const steps = {
    save: () => {
      if (!name) throw new Error('ใส่ชื่อมุมมองก่อนบันทึก');
      return [saveMine(key, { ...mine, saved: [...mine.saved.filter((item) => item.name !== name), { name, query: current }] }), `บันทึกมุมมอง “${name}” เฉพาะคุณแล้ว`];
    },
    delete: () => [saveMine(key, keep({ ...mine, saved: mine.saved.filter((_, index) => index !== Number(id)) })), 'ลบมุมมองแล้ว'],
    default: () => [saveMine(key, { ...mine, default: current }), 'ตั้งค่าเริ่มต้นของคุณแล้ว'],
    reset: () => [saveMine(key, keep({ ...mine, default: null })), 'คืนค่าเริ่มต้นแล้ว'],
    team: () => [saveTeam(key, { default: current }), 'ตั้งค่าเริ่มต้นของทีมแล้ว'],
    'team-reset': () => [saveTeam(key, null), 'ล้างค่าเริ่มต้นของทีมแล้ว'],
    'home-mine': () => [saveMine('home', homeFromDialog()), 'บันทึกหน้าแรกเฉพาะคุณแล้ว'],
    'home-reset': () => [saveMine('home', null), 'คืนค่าหน้าแรกแล้ว'],
    'home-team': () => [saveTeam('home', homeFromDialog()), 'ตั้งหน้าแรกเริ่มต้นของทีมแล้ว'],
    'home-team-reset': () => [saveTeam('home', null), 'ล้างหน้าแรกเริ่มต้นของทีมแล้ว'],
    templates: () => {
      const templates = Object.fromEntries([...modalContent.querySelectorAll('[data-template]')].map((box) => [box.dataset.template, box.value.trim()]));
      const tags = document.getElementById('team-tags').value.split(',').map((tag) => tag.trim()).filter(Boolean);
      return [saveTeam('templates', templates).then(() => saveTeam('tags', { tags })), 'บันทึกเทมเพลตและแท็กของทีมแล้ว'];
    },
  };
  button.disabled = true;
  try {
    const [saving_, message] = steps[kind]();
    await saving_;
    modal.close();
    await refresh();
    showNotice(message);
  } catch (error) {
    button.disabled = false;
    const box = document.getElementById('view-error');
    if (box) box.textContent = error.message;
    // Someone else changed a team value: load it so the next try starts from the latest.
    if (error.status === 409) await refresh();
  }
}

modal.addEventListener('click', (event) => {
  const button = event.target.closest('[data-view]');
  if (button) void viewAction(button);
  const saved = event.target.closest('.saved-views a');
  if (saved) modal.close();
});

function teamTagHint() {
  const tags = teamSetting('tags')?.tags ?? [];
  return tags.length ? ' แท็กที่ทีมแนะนำ: ' + tags.join(', ') : '';
}

// A template fills an empty new post, and is swapped only while it is still untouched.
function applyTemplate(form) {
  const body = form.elements.body;
  const templates = teamSetting('templates') ?? {};
  if (form.dataset.newPost === undefined) return;
  const type = form.elements.type.value;
  if (!body.value || Object.values(templates).includes(body.value) || knowledgeStarterValues().includes(body.value)) {
    body.value = templates[type] ?? knowledgeStarterText(type);
  }
}

// Calendar editing goes through the source forms, with their own permission checks.
function eventEditing(event) {
  const id = event.key.slice(event.key.indexOf(':') + 1);
  const period = state.periods.find((item) => item.id === id);
  const button = (name, title) => `<button type="button" class="btn secondary" data-action="${name}" data-id="${esc(id)}">${title}</button>`;
  if (event.kind === 'due') return isManager() ? button('period', 'แก้วันกำหนดส่ง') + button('shift', 'เลื่อนหลายรอบ') : '';
  if (event.kind === 'help' || event.kind === 'task') return '';
  if (event.kind === 'followup') return period?.can_edit ? button('followup-date', 'แก้วันติดตาม') : '';
  return isManager() ? button('demand-confirm', 'แก้ช่วงที่ต้องใช้ทักษะ') : '';
}

function calendarAdd(date) {
  const mine = state.sites.some((site) => site.can_edit);
  const buttons = [
    isManager() ? `<button type="button" class="btn secondary" data-action="add-demand" data-id="${date}">เพิ่มช่วงใช้ทักษะ</button>` : '',
    isManager() ? `<button type="button" class="btn secondary" data-action="add-period" data-id="${date}">เพิ่มรอบรายงาน CTC</button>` : '',
    mine ? textLink(link('ctc', { view: 'mine' }), 'เขียนอัปเดตและวันติดตามที่รอบรายงาน') : '',
  ].join('');
  return buttons ? `<div class="section-body row-actions" aria-label="เพิ่มรายการ">${buttons}</div>` : '';
}

function monthJump(month) {
  const [year, number] = month.split('-').map(Number);
  const nowYear = Number(today().slice(0, 4));
  const years = [...new Set([...Array.from({ length: 6 }, (_, index) => nowYear - 2 + index), year])].sort();
  const months = Array.from({ length: 12 }, (_, index) => [String(index + 1).padStart(2, '0'),
    new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(2001, index, 15)))]);
  return `<div class="cal-jump"><label class="sr-only" for="jump-month">ไปที่เดือน</label>
    <select id="jump-month" data-jump>${options(months, String(number).padStart(2, '0'))}</select>
    <label class="sr-only" for="jump-year">ไปที่ปี</label>
    <select id="jump-year" data-jump>${options(years.map((item) => [item, item + 543]), year)}</select></div>`;
}

const shiftRounds = (periodId, scope) => {
  const target = state.periods.find((item) => item.id === periodId);
  return state.periods.filter((item) => item.site_id === target.site_id && !item.waived && !item.update_id &&
    (scope === 'all' || (scope === 'one' ? item.id === periodId : item.starts_on >= target.starts_on)))
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
};

function shiftPreview(form) {
  const days = Number(form.elements.days.value) || 0;
  const rounds = shiftRounds(form.elements.period_id.value, form.elements.scope.value);
  form.elements.expected_json.value = JSON.stringify(rounds.map((item) => `${item.id}|${item.due_at}`));
  form.querySelector('[data-shift-preview]').innerHTML = `<p><b>มีผลกับ ${rounds.length} รอบที่ยังไม่ส่ง</b> รอบที่ส่งแล้วและวันส่งจริงไม่เปลี่ยน</p>
    <ul>${rounds.slice(0, 12).map((item) => `<li>${esc(timeLabel(item.due_at))} → <b>${esc(timeLabel(new Date(Date.parse(item.due_at) + days * 86400000).toISOString()))}</b></li>`).join('')}</ul>
    ${rounds.length > 12 ? `<p class="sub">และอีก ${rounds.length - 12} รอบ</p>` : ''}`;
}

function shiftForm(periodId) {
  const target = state.periods.find((item) => item.id === periodId);
  formDialog('เลื่อนวันกำหนดส่งหลายรอบ', target.site_name, hidden('period_id', periodId) + hidden('expected_json', '[]') +
    select('scope', 'ขอบเขต', 'one', [['one', 'รอบนี้'], ['following', 'รอบนี้และรอบถัดไป'], ['all', 'ทุกรอบที่ยังไม่ส่งของไซต์นี้']]) +
    field('days', 'เลื่อนกี่วัน (ใส่ค่าลบเพื่อเลื่อนเร็วขึ้น)', 7, { type: 'number' }) + '<div data-shift-preview aria-live="polite"></div>',
    '/api/period-shift', 'shift');
  const form = modal.querySelector('form');
  form.addEventListener('input', () => shiftPreview(form));
  shiftPreview(form);
}

document.addEventListener('change', (event) => {
  if (event.target.dataset.jump === undefined) return;
  const { page, params } = route();
  params.set('month', document.getElementById('jump-year').value + '-' + document.getElementById('jump-month').value);
  params.delete('day');
  pendingFocus = '#' + event.target.id;
  location.hash = link(page, params);
});
