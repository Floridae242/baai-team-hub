function field(key, title, value = '', config = {}) {
  const { type = 'text', choices, required = true, max = 2000, placeholder = '', hint = '', inlineError = false } = config;
  let input;
  const id = 'field-' + key;
  const description = hint ? `aria-describedby="${id}-hint"` : '';
  if (choices) {
    input = `<select id="${id}" name="${key}"${required ? ' required' : ''} ${description}>${options(choices, value, placeholder)}</select>`;
  } else if (type === 'textarea') {
    input = `<textarea id="${id}" name="${key}" maxlength="${max}"${required ? ' required' : ''}
      ${description}>${esc(value)}</textarea>`;
  } else {
    input = `<input id="${id}" name="${key}" type="${type}" value="${esc(value)}" maxlength="${max}"${required ? ' required' : ''}
      ${description}>`;
  }
  return `<div class="formgroup"><label for="${id}">${esc(title)}${required ? ' <span aria-hidden="true" class="required">*</span>' : ''}</label>${input}
    ${hint ? `<p id="${id}-hint" class="field-hint">${esc(hint)}</p>` : ''}
    ${inlineError ? `<p id="${id}-error" class="field-error" hidden></p>` : ''}</div>`;
}

const area = (key, title, value, required = true, hint = '') => field(key, title, value, { type: 'textarea', required, hint });
const select = (key, title, value, choices, config = {}) => field(key, title, value, { ...config, choices });
const pair = (first, second) => `<div class="formrow">${first}${second}</div>`;
const toggle = (key, title, value) =>
  `<label class="check"><input type="checkbox" name="${key}"${value ? ' checked' : ''}>${esc(title)}</label>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${esc(value)}">`;
const dates = (item) => pair(field('starts_on', 'วันเริ่มต้น', item.starts_on, { type: 'date' }),
  field('ends_on', 'วันสิ้นสุด', item.ends_on, { type: 'date' }));
const badgeChoices = (group) => Object.entries(labels[group]).map(([key, [label]]) => [key, label]);

function formDialog(title, context, body, endpoint, kind, controls = {}) {
  const {
    requiredNote = 'ช่องที่ต้องกรอก',
    submit = '<button type="submit" class="btn primary">บันทึก</button>',
    cancel = '<button type="button" class="btn secondary" data-action="close">ยกเลิก</button>',
    additionalContent = '',
    additionalActions = '',
    customValidation = false,
  } = controls;
  modalContent.innerHTML = `<div class="modalhead"><div><h2 id="dialog-title" tabindex="-1" autofocus>${esc(title)}</h2>
    ${context ? `<p>${esc(context)}</p>` : ''}</div><button type="button" class="close" data-action="close" aria-label="ปิดหน้าต่าง">${icon('close')}</button></div>
    <form class="formbody" data-kind="${kind}" data-endpoint="${esc(endpoint)}"${customValidation ? ' novalidate' : ''}>
      <div class="form-scroll"><p class="field-hint form-note"><span class="required">*</span> ${esc(requiredNote)}</p>${body}</div>
      ${additionalContent}
      <div class="formfooter"><div class="formerror" role="alert" tabindex="-1" hidden></div>
        <div class="row-actions">${cancel}${submit}</div>${additionalActions}</div>
    </form>`;
  modal.showModal();
}

function updateForm(item) {
  const owners = state.members.map((m) => [m.id, m.display_name]);
  if (item.followup_owner_id && !owners.some(([id]) => id === item.followup_owner_id)) {
    owners.push([item.followup_owner_id, `${item.followup_owner_name} (ปิดใช้งาน)`]);
  }
  formDialog(item.update_id ? 'แก้ไขรายงาน CTC' : 'เขียนอัปเดต CTC',
    `${item.site_name} · ลูกค้า ${item.customer_name}`, periodContext(item) +
    hidden('version', item.updated_at) + select('work_status', 'สถานะงาน', item.work_status, badgeChoices('work'), { placeholder: 'เลือกสถานะ' }) +
    area('summary', 'ความคืบหน้า', item.summary, true, 'ระบุสิ่งที่ทำในรอบนี้และผลที่ได้') +
    area('impact', 'ปัญหาหรือผลกระทบ', item.impact, false) +
    area('next_action', 'แผนถัดไป', item.next_action, true, 'ระบุสิ่งที่จะทำต่อให้ทีมติดตามได้') +
    `<div class="followup-box">${toggle('needs_followup', 'มีเรื่องต้องติดตามลูกค้า', item.followup_owner_id)}
    <div data-followup>${pair(select('followup_owner_id', 'ผู้รับผิดชอบติดตาม', item.followup_owner_id, owners,
      { placeholder: 'เลือกสมาชิก' }), field('followup_on', 'วันติดตามลูกค้า', item.followup_on, { type: 'date' }))}</div></div>`,
    '/api/periods/' + encodeURIComponent(item.id) + '/update', 'update');
  syncFollowup(modal.querySelector('form'));
}

function syncFollowup(form) {
  const enabled = form.elements.needs_followup.checked;
  form.querySelector('[data-followup]').hidden = !enabled;
  form.elements.followup_owner_id.disabled = !enabled;
  form.elements.followup_on.disabled = !enabled;
}

function proposalForm(item = {}) {
  const extra = area('next_action', 'สิ่งที่จะทดลอง', item.next_action, false) +
    field('reference_url', 'ลิงก์อ้างอิง', item.reference_url, { type: 'url', required: false, max: 1000 }) +
    field('target_customers', 'กลุ่มลูกค้าเป้าหมาย', item.target_customers, { required: false, max: 1000 }) +
    area('sales_note', 'ไอเดียต่อยอดขาย', item.sales_note, false);
  formDialog(item.id ? 'แก้ไขข้อเสนอ NDP' : 'เพิ่มข้อเสนอ NDP', '',
    hidden('version', item.updated_at) + select('type', 'ประเภทข้อเสนอ', item.type, Object.entries(labels.type), { placeholder: 'เลือกประเภท' }) +
    field('title', 'ชื่อข้อเสนอ', item.title, { max: 150 }) +
    area('problem', 'สิ่งที่ช่วยแก้หรือปรับปรุง', item.problem) +
    area('team_use', 'วิธีนำมาใช้กับทีม', item.team_use) +
    `<details class="optional" ${item.id ? 'open' : ''}><summary>ข้อมูลเพิ่มเติม (ไม่บังคับ)</summary><div>${extra}</div></details>`,
    '/api/proposals' + (item.id ? '/' + encodeURIComponent(item.id) : ''), 'proposal');
}

function demandForm(item = {}) {
  const lead = isManager();
  const sites = state.sites.filter((site) => site.active || site.id === item.site_id);
  // Once the lead has agreed the period and level, only the lead moves them.
  const locked = !lead && Boolean(item.confirmed_at);
  const agreed = locked ? hidden('priority', item.priority) + hidden('starts_on', item.starts_on) + hidden('ends_on', item.ends_on) +
    '<p class="field-hint">ช่วงและระดับที่ยืนยันแล้วแก้ได้เฉพาะหัวหน้าทีมหรือผู้ดูแล</p>' :
    select('priority', 'ระดับความต้องการ', item.priority, badgeChoices('priority'), { placeholder: 'เลือกระดับความต้องการ' }) +
    pair(field('starts_on', 'คาดว่าเริ่มใช้', item.starts_on, { type: 'date' }), field('ends_on', 'ถึง', item.ends_on, { type: 'date' }));
  formDialog(item.id ? 'แก้ไขหัวข้อทักษะ' : 'เสนอทักษะที่ทีมต้องการ', '',
    hidden('version', item.updated_at) + field('title', 'ชื่อทักษะ', item.title, { max: 150 }) + '<div data-similar aria-live="polite"></div>' +
    area('description', 'เหตุผลที่ทีมต้องการ', item.description, false) + area('work_example', 'ตัวอย่างงานหรือไซต์', item.work_example, false) +
    select('site_id', 'ไซต์ที่เกี่ยวข้อง', item.site_id, siteOptions(sites), { placeholder: 'ไม่ระบุไซต์', required: false }) + agreed +
    field('link_url', 'ลิงก์ประกอบ', item.link_url, { type: 'url', required: false, max: 1000 }) +
    '<p class="field-hint">แนบไฟล์ได้ในหน้าหัวข้อหลังบันทึก</p>' +
    (lead && item.id ? select('status', 'สถานะหัวข้อ', item.status, [['open', 'เปิดรับคำตอบ'], ['closed', 'ปิดรับคำตอบ']]) : ''),
    '/api/skills' + (item.id ? '/' + encodeURIComponent(item.id) : ''), 'demand');
}

function confirmForm(item) {
  formDialog('ยืนยันช่วงใช้จริง', item.title, hidden('version', item.updated_at) +
    select('priority', 'ระดับความต้องการที่ทีมตกลง', item.priority, badgeChoices('priority')) + dates(item) +
    '<p class="field-hint">ช่วงที่ยืนยันจะแสดงในปฏิทินงาน</p>', `/api/skills/${encodeURIComponent(item.id)}/confirm`, 'demand-confirm');
}

// Offers the existing topic when the name means the same thing; a new one is still allowed.
async function suggestSimilar(input) {
  const holder = input.form.querySelector('[data-similar]');
  const title = input.value.trim();
  if (!title) return holder.replaceChildren();
  try {
    const { similar } = await request('/api/skills-similar?' + new URLSearchParams({ title }));
    // The name changed while this was on its way: its own answer is coming.
    if (input.value.trim() !== title) return;
    holder.innerHTML = similar.length ? `<div class="latest-version"><p>มีหัวข้อชื่อใกล้เคียง ใช้หัวข้อเดิมแล้วเพิ่มความต้องการของคุณในหัวข้อนั้นได้</p>
      ${similar.map((item) => `<p>${textLink(link('skills', { id: item.id }), `${item.title} · ${range(item)}`)}</p>`).join('')}</div>` : '';
  } catch (error) {
    if (input.value.trim() !== title) return;
    holder.textContent = 'ตรวจชื่อใกล้เคียงไม่สำเร็จ: ' + error.message;
  }
}

function assessmentForm(item) {
  const criteria = `<fieldset class="rating"><legend>เกณฑ์ประเมินระดับปัจจุบัน <span class="required" aria-hidden="true">*</span></legend>
    <p class="field-hint">เลือกระดับที่ตรงกับสิ่งที่คุณทำได้ในตอนนี้</p>
    <div class="rating-options">${rubric.map((text, value) => `<label class="rating-option">
      <input type="radio" name="level" value="${value}"${value === item.my_level ? ' checked' : ''} required>
      <span class="rating-number">ระดับ ${value}</span><span>${esc(text)}</span>
    </label>`).join('')}</div></fieldset>`;
  formDialog('ประเมินทักษะของฉัน', item.title, criteria +
    area('evidence', 'ตัวอย่างงานที่เคยทำ', item.my_evidence, false) +
    field('evidence_url', 'ลิงก์หลักฐาน', item.my_evidence_url, { type: 'url', required: false, max: 1000 }),
    '/api/skills/' + encodeURIComponent(item.id) + '/assessment', 'assessment');
}

function siteForm(item = {}, detailsOnly = false) {
  formDialog(item.id ? 'แก้ไขไซต์' : 'เพิ่มไซต์', '',
    pair(field('site_code', 'รหัสไซต์', item.site_code, { max: 50 }), field('name', 'ชื่อไซต์', item.name, { max: 150 })) +
    pair(field('customer_name', 'ชื่อลูกค้า', item.customer_name, { max: 150 }),
      field('customer_code', 'รหัสลูกค้า', item.customer_code, { max: 50, required: false })) +
    select('cadence', 'ความถี่รายงาน', item.cadence, Object.entries(labels.cadence), { placeholder: 'เลือกความถี่' }) +
    (detailsOnly ? `<input type="checkbox" name="active" hidden${item.active ? ' checked' : ''}>
      <p class="field-hint">เก็บถาวรหรือกู้คืนที่ Admin Center → ไซต์และลูกค้า CTC ซึ่งแสดงผลกระทบก่อนยืนยัน</p>` : toggle('active', 'เปิดใช้งานไซต์', item.active ?? true)),
    '/api/settings/sites' + (item.id ? '/' + encodeURIComponent(item.id) : ''), 'site');
}

function memberForm(item = {}, detailsOnly = false) {
  const developer = memberSignInFields();
  formDialog(item.id ? 'แก้ไขสมาชิก' : 'เพิ่มสมาชิก',
    developer?.note ?? 'ใช้รหัสบัญชีจากระบบลงชื่อเข้าใช้ที่ผู้ดูแลยืนยันแล้ว',
    (item.id ? hidden('member_id', item.id) + hidden('identity_subject', item.identity_subject) :
      developer?.input ??
      field('identity_subject', 'รหัสบัญชีผู้ใช้', '', { max: 250 })) +
    field('display_name', 'ชื่อสมาชิก', item.display_name, { max: 100 }) +
    (detailsOnly ? hidden('role', item.role) + `<input type="checkbox" name="active" hidden${item.active ? ' checked' : ''}>
      <p class="field-hint">เปลี่ยนบทบาท เปิดหรือปิดสมาชิกที่ Admin Center → สมาชิกและบทบาท ซึ่งแสดงผลกระทบก่อนยืนยัน</p>` :
      select('role', 'บทบาท', item.role || 'member', Object.entries(labels.role)) + toggle('active', 'เปิดใช้งานสมาชิก', item.active ?? true)) +
    (state.user.team_slug === 'baai' ? '' : toggle('can_propose', 'ให้สิทธิ์ส่งข้อเสนอ NDP', item.can_propose)),
    '/api/settings/members', 'member');
}

function assignmentForm(site) {
  const members = config.members.filter((m) => m.active || config.assignments.some((a) => a.site_id === site.id && a.user_id === m.id));
  const assigned = members.filter((m) => config.assignments.some((a) => a.site_id === site.id && a.user_id === m.id));
  formDialog('จัดการผู้รับผิดชอบ', site.name,
    `<p class="sub">ผู้รับผิดชอบปัจจุบัน · ${assigned.map((m) => esc(m.display_name)).join(', ') || 'ยังไม่มี'}</p>` +
    hidden('site_id', site.id) +
    select('user_id', 'สมาชิก', '', members.map((m) => [m.id, m.display_name + (m.active ? '' : ' (ปิดใช้งาน)')]), { placeholder: 'เลือกสมาชิก' }) +
    select('assignment', 'การมอบหมาย', 'add', [['add','มอบหมาย'],['remove','ยกเลิกการมอบหมาย']]),
    '/api/settings/assignments', 'assignment');
}

function nextPeriodForm(siteId) {
  const site = state.sites.find((item) => item.id === siteId && item.active);
  const previous = state.periods.find((item) => item.site_id === siteId);
  if (!site || !previous || site.cadence === 'custom') return;

  const dayMs = 24 * 60 * 60 * 1000;
  const shiftDays = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
  const startsOn = shiftDays(previous.ends_on, 1);
  const start = new Date(startsOn);
  const endsOn = site.cadence === 'monthly'
    ? new Date(start.setUTCMonth(start.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
    : shiftDays(startsOn, site.cadence === 'weekly' ? 6 : 13);
  const [previousDueDay, previousDueTime] = localInput(previous.due_at).split('T');
  const daysAfterEnd = (Date.parse(previousDueDay) - Date.parse(previous.ends_on)) / dayMs;
  const dueLocal = shiftDays(endsOn, daysAfterEnd) + 'T' + previousDueTime;
  periodForm({ site_id: site.id, starts_on: startsOn, ends_on: endsOn }, dueLocal);
}

function periodForm(item = {}, suggestedDeadline = '') {
  const sites = state.sites.filter((site) => site.active);
  const title = suggestedDeadline ? 'สร้างรอบรายงานถัดไป' : item.id ? 'แก้ไขรอบรายงาน' : 'เพิ่มรอบรายงาน';
  const context = suggestedDeadline ? 'ระบบเสนอช่วงวันที่และกำหนดส่งจากรอบล่าสุด ตรวจหรือแก้ไขก่อนบันทึกได้' : item.site_name;
  formDialog(title, context,
    (item.id ? hidden('previous', [item.starts_on, item.ends_on, item.due_at, item.waived].join('|')) : '') +
    (item.id ? hidden('site_id', item.site_id) : select('site_id', 'ไซต์', item.site_id, siteOptions(sites), { placeholder: 'เลือกไซต์' })) +
    dates(item) + field('due_local', 'วันและเวลากำหนดส่ง (เวลาไทย)', suggestedDeadline || localInput(item.due_at), { type: 'datetime-local' }) +
    toggle('waived', 'ยกเว้นการส่งรอบนี้', item.waived),
    '/api/settings/periods' + (item.id ? '/' + encodeURIComponent(item.id) : ''), 'period');
}
