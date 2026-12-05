// One workspace for a site, an NDP proposal or a skill topic: add, update, discuss and follow.
const entryLabels = {
  update: 'อัปเดตตามรอบงาน', issue: 'ปัญหาที่พบ', task: 'งานติดตาม', checklist: 'Checklist', note: 'หัวข้อย่อย / บันทึก',
  opportunity: 'ปัญหาหรือโอกาส', tools: 'เครื่องมือ ทักษะ หรือแนวทาง', experiment: 'แผนการทดลอง', result: 'ผล POC',
  decision: 'สิ่งที่ต้องตัดสินใจ', context: 'บริบทเพิ่มเติม', example: 'ตัวอย่างงานหรือไซต์',
};
const detailLabels = {
  impact: ['ผลกระทบ', 'issue'], tried: ['สิ่งที่ลองแล้ว', 'issue'], solution: ['วิธีแก้', 'issue'],
  audience: ['กลุ่มลูกค้าหรือกรณีใช้งาน', 'opportunity'], benefit: ['ประโยชน์ที่คาดหวัง', 'opportunity'],
  limits: ['ข้อจำกัด', 'result'], conclusion: ['ข้อสรุป', 'result'], next_step: ['ขั้นถัดไป', 'decision'],
  checklist: ['รายการ (บรรทัดละข้อ ขึ้นต้น [x] คือทำแล้ว)', 'checklist'],
};
const topicSections = [['', 'ภาพรวม'], ['updates', 'อัปเดต'], ['files', 'ไฟล์และลิงก์'], ['chat', 'การสนทนา']];
let topicData;

const topicBase = () => `/api/topics/${topicData.topic.kind}/${encodeURIComponent(topicData.topic.id)}`;
const topicSpace = (kind, id) => `<div id="topic-space" data-topic="${esc(kind + ':' + id)}"><div class="loading-block" role="status"><span>กำลังโหลดพื้นที่ทำงานของทีม…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>`;
const memberName = (id) => state.members.find((member) => member.id === id)?.display_name ?? 'สมาชิกที่ปิดใช้งาน';

function topicHref(changes) {
  const { page, params } = route();
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return link(page, params);
}

const anchorHref = (anchor) => topicHref({ section: anchor.startsWith('c-') ? 'chat' : 'updates', item: anchor });
const copyButton = (anchor) => `<button type="button" class="textbtn" data-action="topic-copy" data-id="${esc(anchor)}">คัดลอกลิงก์</button>`;

const checkLines = (text) => String(text ?? '').split('\n').map((line) => line.trim()).filter(Boolean)
  .map((line) => ({ done: /^\[x\]/i.test(line), text: line.replace(/^\[[ x]?\]\s*/i, '') }));

function entryCard(entry) {
  const details = Object.entries(entry.details).filter(([key]) => key !== 'checklist')
    .map(([key, value]) => description(detailLabels[key]?.[0] ?? key, value)).join('');
  const checks = entry.details.checklist ? `<ul class="check-lines">${checkLines(entry.details.checklist).map((line, index) =>
    `<li><button type="button" class="check-line" data-action="topic-check" data-id="${esc(entry.id)}" data-line="${index}"
      aria-pressed="${line.done}"><span aria-hidden="true">${line.done ? '☑' : '☐'}</span> ${esc(line.text)}</button></li>`).join('')}</ul>` : '';
  const state_ = entry.status === 'done' ? pill('เสร็จแล้ว', 'green', 'status-success') :
    entry.status === 'archived' ? pill('เก็บถาวร', 'blue') : '';
  return `<article class="topic-card" id="e-${esc(entry.id)}" tabindex="-1">
    <div class="itemtop"><h3>${esc(entry.title)}</h3><div class="badges">${pill(entryLabels[entry.type], 'blue')}${state_}</div></div>
    ${entry.body ? `<p class="topic-prose">${esc(entry.body)}</p>` : ''}
    ${details ? `<dl class="metadata">${details}</dl>` : ''}${checks}
    ${entry.owner_id || entry.due_on ? `<p><strong>ผู้รับผิดชอบ:</strong> ${entry.owner_id ? personLink(entry.owner_id, entry.owner_name) : 'ยังไม่มีผู้รับผิดชอบ'}
      · <strong>วันติดตาม:</strong> ${entry.due_on ? esc(dateLabel(entry.due_on)) : 'ยังไม่ระบุ'}</p>` : ''}
    ${entry.evidence.length ? evidenceList(entry.evidence) : ''}
    <p class="sub">สร้างโดย ${personLink(entry.created_by, entry.created_by_name)} · ${esc(timeLabel(entry.created_at))}
      ${entry.updated_at === entry.created_at ? '' : ` · แก้ล่าสุดโดย ${esc(entry.updated_by_name)} · ${esc(timeLabel(entry.updated_at))}`}</p>
    <div class="row-actions">${entry.source_comment_id ? textLink(anchorHref('c-' + entry.source_comment_id), 'ความคิดเห็นต้นทาง') : ''}
      ${topicData.can.write ? action('topic-entry-edit', 'แก้ไข', entry.id) : ''}${copyButton('e-' + entry.id)}${managerTrash('entry', entry.id)}</div>
  </article>`;
}

function commentBody(comment) {
  let text = esc(comment.body);
  for (const id of comment.mentions) {
    const name = esc('@' + memberName(id));
    text = text.split(name).join(state.members.find((member) => member.id === id)?.portfolio_open ?
      `<a class="mention" href="${esc(personHref(id))}">${name}</a>` : `<b class="mention">${name}</b>`);
  }
  return text;
}

function topicComment(comment, reply = false) {
  return `<li class="topic-comment${reply ? ' topic-reply' : ''}" id="c-${esc(comment.id)}" tabindex="-1">
    <p class="knowledge-meta"><strong>${personLink(comment.author_id, comment.author_name)}</strong> · ${esc(timeLabel(comment.created_at))}
      ${comment.updated_at === comment.created_at ? '' : ' · แก้ไขแล้ว'} ${comment.pinned_by ? pill('ปักหมุดข้อสรุป', 'green', 'status-success') : ''}</p>
    <p class="topic-prose">${commentBody(comment)}</p>
    ${comment.evidence.length ? evidenceList(comment.evidence) : ''}
    <div class="row-actions">
      ${topicData.can.write ? action('topic-reply', 'ตอบกลับ', comment.id) + action('topic-task', 'สร้างงานติดตาม', comment.id) : ''}
      ${comment.can_edit ? action('topic-comment-edit', 'แก้ไข', comment.id) : ''}
      ${topicData.can.manage ? action('topic-pin', comment.pinned_by ? 'เลิกปักหมุด' : 'ปักหมุด', comment.id) : ''}
      ${copyButton('c-' + comment.id)}${managerTrash('comment', comment.id)}</div>
  </li>`;
}

function topicThread() {
  const roots = topicData.comments.filter((comment) => !comment.parent_id);
  const replies = (id) => topicData.comments.filter((comment) => comment.parent_id === id);
  return `<div class="section-body">
    ${topicData.can.write ? action('topic-comment', 'เขียนความคิดเห็น', '', 'primary') : ''}
    ${roots.length ? `<ul class="topic-thread">${roots.map((root) => topicComment(root) +
      replies(root.id).map((reply) => topicComment(reply, true)).join('')).join('')}</ul>` :
      empty('ยังไม่มีการสนทนา ถามหรือกล่าวถึงเพื่อนร่วมทีมได้เลย')}</div>`;
}

const historyList = (rows) => rows.length ? `<ul class="topic-history">${rows.map((row) => `<li>
  <p><strong>${esc(row.summary)}</strong></p><p class="sub">${esc(row.actor_name)} · ${esc(timeLabel(row.created_at))}</p>
  ${row.before && row.after ? changeDetails(row.before, row.after) : ''}</li>`).join('')}</ul>` : '<p class="sub">ยังไม่มีความเคลื่อนไหว</p>';

const fieldNames = {
  title: 'หัวข้อ', body: 'รายละเอียด', owner_id: 'ผู้รับผิดชอบ', due_on: 'วันติดตาม', status: 'สถานะ', details: 'ข้อมูลเฉพาะประเภท',
  services: 'บริการที่ใช้', notes: 'ข้อมูลไซต์', problem: 'ปัญหา', team_use: 'วิธีใช้กับทีม', next_action: 'สิ่งที่จะทดลอง',
  reference_url: 'ลิงก์อ้างอิง', target_customers: 'กลุ่มลูกค้า', sales_note: 'ไอเดียต่อยอด', type: 'ประเภท', priority: 'ระดับความต้องการ',
  starts_on: 'เริ่ม', ends_on: 'สิ้นสุด', description: 'เหตุผล', work_example: 'ตัวอย่างงาน', link_url: 'ลิงก์', site_id: 'ไซต์',
};

function changeDetails(before, after) {
  const shown = (key, value) => {
    if (value === null || value === undefined || value === '') return 'ว่าง';
    if (key === 'owner_id') return memberName(value);
    if (key === 'site_id') return state.sites.find((site) => site.id === value)?.name ?? value;
    return typeof value === 'object' ? Object.values(value).join(' / ') || 'ว่าง' : String(value);
  };
  const changed = Object.keys(after).filter((key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null));
  return changed.length ? `<details class="optional"><summary>ดูสิ่งที่แก้</summary><div><dl class="metadata">${changed.map((key) =>
    description(fieldNames[key] ?? key, `${shown(key, before[key])} → ${shown(key, after[key])}`)).join('')}</dl></div></details>` : '';
}

function topicOverview() {
  const { topic, profile, entries, comments } = topicData;
  const open = entries.filter((entry) => entry.status === 'open' && (entry.due_on || entry.owner_id))
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'));
  const site = topic.kind === 'site' && state.sites.find((item) => item.id === topic.id);
  const owners = site ? site.assignees : [...new Set(open.map((entry) => entry.owner_id).filter(Boolean))];
  const pinned = comments.filter((comment) => comment.pinned_by);
  return `<div class="section-body"><dl class="metadata">
      ${topic.created_by_name ? description('สร้างโดย', topic.created_by_name) : ''}
      <div><dt>ผู้รับผิดชอบ</dt><dd>${owners.length ? owners.map((id) => personLink(id, memberName(id))).join(', ') : 'ยังไม่มีผู้รับผิดชอบ'}</dd></div>
      ${description('แก้เนื้อหาล่าสุดโดย', topic.updated_by_name ?? profile?.updated_by_name)}</dl>
    ${site ? `<h3>ข้อมูลไซต์และบริการที่ใช้</h3>
      ${profile ? `<dl class="metadata">${description('บริการที่ใช้', profile.services)}${description('ข้อมูลไซต์', profile.notes)}</dl>` :
        '<p class="sub">ยังไม่ได้เพิ่มข้อมูลไซต์</p>'}
      ${topicData.can.write ? action('topic-profile', 'แก้ข้อมูลไซต์และบริการ') : ''}` : ''}
    ${pinned.length ? `<h3>ข้อสรุปที่ปักหมุด</h3><ul class="topic-history">${pinned.map((comment) =>
      `<li><p class="topic-prose">${esc(comment.body)}</p>${textLink(anchorHref('c-' + comment.id), 'เปิดในการสนทนา')}</li>`).join('')}</ul>` : ''}
    <h3>งานถัดไป</h3>${open.length ? `<ul class="topic-history">${open.slice(0, 5).map((entry) => `<li>
      <p>${textLink(anchorHref('e-' + entry.id), entry.title)}</p>
      <p class="sub">${entry.owner_id ? esc(entry.owner_name) : 'ยังไม่มีผู้รับผิดชอบ'} · ${entry.due_on ? esc(dateLabel(entry.due_on)) : 'ยังไม่ระบุวัน'}</p></li>`).join('')}</ul>` :
      '<p class="sub">ยังไม่มีงานติดตามที่เปิดอยู่</p>'}
    <h3>ความเคลื่อนไหวล่าสุด</h3>${historyList(topicData.history.slice(0, 5))}</div>`;
}

function topicFiles() {
  const rows = [...topicData.entries.map((entry) => ['e-' + entry.id, entry.title, entry.evidence]),
    ...topicData.comments.map((comment) => ['c-' + comment.id, 'ความคิดเห็นของ ' + comment.author_name, comment.evidence])]
    .filter(([, , items]) => items.length);
  return `<div class="section-body">${rows.length ? rows.map(([anchor, title, items]) =>
    `<h3>${textLink(anchorHref(anchor), title)}</h3>${evidenceList(items)}`).join('') :
    '<p class="sub">ไฟล์และลิงก์ที่แนบกับอัปเดตหรือความคิดเห็นจะรวมที่นี่</p>'}
    ${topicData.can.write ? '<p class="sub">แนบไฟล์ รูป หรือลิงก์ได้จาก “+ เพิ่มข้อมูล” หรือความคิดเห็น</p>' : ''}</div>`;
}

function topicView(data) {
  topicData = data;
  const { params } = route();
  const section = params.get('section') || '';
  const count = { updates: data.entries.length, chat: data.comments.length };
  const body = section === 'updates' ? `<div class="section-body">${data.entries.length ? data.entries.map(entryCard).join('') :
      empty('ยังไม่มีอัปเดต กด “+ เพิ่มข้อมูล” เพื่อเริ่มได้เลย')}
      ${data.history.length ? `<details class="optional"><summary>Timeline และประวัติการแก้ไข</summary><div>${historyList(data.history)}</div></details>` : ''}</div>` :
    section === 'chat' ? topicThread() : section === 'files' ? topicFiles() : topicOverview();
  return `<section class="panel topic-space" aria-label="พื้นที่ทำงานของทีม">
    <header class="panelhead"><h2>พื้นที่ทำงานของทีม</h2><div class="row-actions">
      <button type="button" class="btn secondary" data-action="topic-follow" aria-pressed="${data.following}">
        ${data.following ? 'กำลังติดตาม · เลิกติดตาม' : 'ติดตามหัวข้อนี้'}</button>
      ${data.can.write ? action('topic-entry', '+ เพิ่มข้อมูล', '', 'primary') : ''}</div></header>
    <nav class="filter-links topic-tabs" aria-label="ส่วนของหัวข้อ">${topicSections.map(([key, title]) =>
      `<a href="${esc(topicHref({ section: key, item: '' }))}"${section === key ? ' aria-current="true"' : ''}>${esc(title)}${count[key] ? ` (${count[key]})` : ''}</a>`).join('')}</nav>
    ${data.can.write ? '' : '<p class="work-permission sub">รายการนี้ปิดใช้งานแล้ว อ่านได้อย่างเดียว</p>'}
    ${body}</section>`;
}

async function loadTopic(sequence) {
  const holder = document.getElementById('topic-space');
  if (!holder) return;
  const [kind, id] = holder.dataset.topic.split(':');
  const element = await loadExtra(`/api/topics/${kind}/${encodeURIComponent(id)}`, 'topic-space', topicView, sequence);
  if (!element || sequence !== routeRender) return;
  restoreFocus();
  const item = route().params.get('item');
  const target = item && document.getElementById(item);
  if (target) {
    target.classList.add('is-target');
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center' });
  }
}

const mentionPicker = (chosen = []) => `<div class="formgroup" data-mention-ids="${esc(chosen.join(','))}">
  <label for="field-mention">@ กล่าวถึงเพื่อนร่วมทีม</label>
  <select id="field-mention" data-mention-add>${options(state.members.filter((member) => member.id !== state.user.id)
    .map((member) => [member.id, member.display_name]), '', 'เลือกชื่อเพื่อแทรกในข้อความ')}</select>
  <p class="field-hint">ผู้ที่ถูกกล่าวถึงจะได้รับการแจ้งเตือน ลบ @ชื่อ ออกจากข้อความถ้าไม่ต้องการแจ้ง</p></div>`;

// Only the names still written in the message are notified.
function mentionsIn(form, text) {
  const holder = form.querySelector('[data-mention-ids]');
  return holder.dataset.mentionIds.split(',').filter((id) => id && text.includes('@' + memberName(id)));
}

function commentForm({ parent = '', comment } = {}) {
  const answered = parent && topicData.comments.find((item) => item.id === parent);
  const body = (comment ? hidden('version', comment.updated_at) : hidden('request_key', crypto.randomUUID()) + hidden('parent_id', parent)) +
    area('body', comment || !answered ? 'ความคิดเห็น' : 'คำตอบ', comment?.body) + mentionPicker(comment?.mentions) +
    (comment ? '' : evidenceFields(false));
  formDialog(comment ? 'แก้ไขความคิดเห็น' : answered ? 'ตอบกลับ ' + answered.author_name : 'เขียนความคิดเห็น', topicData.topic.title, body,
    comment ? '/api/comments/' + encodeURIComponent(comment.id) : topicBase() + '/comments', 'topic-comment-save');
  if (!comment) startEvidence(modal.querySelector('form'), []);
}

function syncEntryType(form) {
  const type = form.elements.type.value;
  for (const group of form.querySelectorAll('[data-for]')) {
    const shown = group.dataset.for === type;
    group.hidden = !shown;
    group.querySelector('textarea').disabled = !shown;
  }
}

// A member may choose only themselves; a lead or admin may choose anyone.
function ownerChoices(current) {
  const people = state.members.filter((member) => topicData.can.manage || member.id === state.user.id || member.id === current);
  return people.map((member) => [member.id, member.display_name]);
}

function entryForm({ entry, source } = {}) {
  const types = topicData.types.map((type) => [type, entryLabels[type]]);
  const type = entry?.type ?? (source ? 'task' : types[0][0]);
  const extras = Object.entries(detailLabels).filter(([, [, of]]) => topicData.types.includes(of))
    .map(([key, [title, of]]) => `<div data-for="${of}">${area(key, title, entry?.details[key], false)}</div>`).join('');
  const body = (entry ? hidden('version', entry.updated_at) + hidden('type', entry.type) :
      hidden('request_key', crypto.randomUUID()) + (source ? hidden('source_comment_id', source.id) : '') +
      select('type', 'ประเภทข้อมูล', type, types)) +
    field('title', 'หัวข้อ', entry?.title ?? source?.body.slice(0, 150), { max: 150 }) +
    area('body', 'รายละเอียด', entry?.body ?? source?.body, false) + extras +
    pair(select('owner_id', 'ผู้รับผิดชอบ', entry?.owner_id, ownerChoices(entry?.owner_id), { required: false, placeholder: 'ยังไม่มีผู้รับผิดชอบ' }),
      field('due_on', 'วันติดตาม', entry?.due_on, { type: 'date', required: false })) +
    (topicData.can.manage ? '' : '<p class="field-hint">การมอบหมายให้คนอื่นทำได้เฉพาะหัวหน้าทีมหรือผู้ดูแล</p>') +
    (entry ? select('status', 'สถานะ', entry.status, [['open', 'เปิดอยู่'], ['done', 'เสร็จแล้ว'],
      ...(topicData.can.manage || entry.status === 'archived' ? [['archived', 'เก็บถาวร']] : [])]) : '') +
    evidenceFields(false);
  formDialog(entry ? 'แก้ไข' + entryLabels[entry.type] : source ? 'สร้างงานติดตาม' : 'เพิ่มข้อมูล', topicData.topic.title, body,
    entry ? '/api/entries/' + encodeURIComponent(entry.id) : topicBase() + '/entries', 'topic-entry-save');
  const form = modal.querySelector('form');
  if (entry) {
    for (const group of form.querySelectorAll('[data-for]')) {
      group.hidden = group.dataset.for !== entry.type;
      group.querySelector('textarea').disabled = group.hidden;
    }
  } else syncEntryType(form);
  startEvidence(form, entry?.evidence ?? []);
}

function profileForm() {
  const profile = topicData.profile ?? {};
  formDialog('ข้อมูลไซต์และบริการ', topicData.topic.title, hidden('version', profile.updated_at ?? '') +
    area('services', 'บริการที่ใช้', profile.services, false) + area('notes', 'ข้อมูลไซต์ที่ทีมควรรู้', profile.notes, false),
  topicBase() + '/profile', 'topic-profile-save');
}

async function topicPost(button, url, body) {
  button.disabled = true;
  try {
    await request(url, body);
    pendingFocus = `[data-action="${button.dataset.action}"]` + (button.dataset.id ? `[data-id="${CSS.escape(button.dataset.id)}"]` : '') +
      (button.dataset.line ? `[data-line="${button.dataset.line}"]` : '');
    await loadTopic(routeRender);
  } catch (error) {
    button.disabled = false;
    showNotice(error.message, true);
  }
}

async function copyTopicLink(anchor) {
  const url = location.origin + location.pathname + anchorHref(anchor);
  try {
    await navigator.clipboard.writeText(url);
    showNotice('คัดลอกลิงก์แล้ว เปิดได้เฉพาะสมาชิกทีม', false, '', false);
  } catch {
    showNotice('คัดลอกอัตโนมัติไม่ได้ ลิงก์คือ ' + url, true);
  }
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action^="topic-"]');
  if (!button) return;
  const { action: name, id } = button.dataset;
  const comment = () => topicData.comments.find((item) => item.id === id);
  const entry = () => topicData.entries.find((item) => item.id === id);
  if (name === 'topic-entry') entryForm();
  else if (name === 'topic-entry-edit') entryForm({ entry: entry() });
  else if (name === 'topic-task') entryForm({ source: comment() });
  else if (name === 'topic-comment') commentForm();
  else if (name === 'topic-reply') commentForm({ parent: id });
  else if (name === 'topic-comment-edit') commentForm({ comment: comment() });
  else if (name === 'topic-profile') profileForm();
  else if (name === 'topic-copy') void copyTopicLink(id);
  else if (name === 'topic-follow') void topicPost(button, topicBase() + '/follow', { following: !topicData.following });
  else if (name === 'topic-pin') void topicPost(button, `/api/comments/${encodeURIComponent(id)}/pin`, { pinned: !comment().pinned_by });
  else if (name === 'topic-check') {
    const item = entry();
    const lines = checkLines(item.details.checklist).map((line, index) =>
      (index === Number(button.dataset.line) ? { ...line, done: !line.done } : line));
    void topicPost(button, '/api/entries/' + encodeURIComponent(id), {
      ...item.details, title: item.title, body: item.body, owner_id: item.owner_id, due_on: item.due_on, status: item.status,
      version: item.updated_at, checklist: lines.map((line) => `[${line.done ? 'x' : ' '}] ${line.text}`).join('\n'),
    });
  }
});

modal.addEventListener('change', (event) => {
  const control = event.target;
  if (control.matches('[data-mention-add]') && control.value) {
    const holder = control.closest('[data-mention-ids]');
    const box = control.form.elements.body;
    box.value += `${box.value && !box.value.endsWith(' ') ? ' ' : ''}@${memberName(control.value)} `;
    holder.dataset.mentionIds = [...new Set([...holder.dataset.mentionIds.split(','), control.value])].filter(Boolean).join(',');
    control.value = '';
    draftChanged = true;
    box.focus();
  } else if (control.name === 'type' && control.form.querySelector('[data-for]')) syncEntryType(control.form);
});
