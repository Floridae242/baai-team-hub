// The bell's page: what happened that concerns me, and where to go for it.
const noticeLabels = {
  mention: 'กล่าวถึงคุณ', reply: 'ตอบความคิดเห็นของคุณ', assigned: 'มอบหมายงานให้คุณ', due: 'เปลี่ยนวันติดตามงานของคุณ',
  topic: 'มีความเคลื่อนไหวในหัวข้อที่ติดตาม', help: 'อัปเดตคำขอความช่วยเหลือ',
  applied: 'นำบทเรียนของคุณไปใช้แล้ว', flag: 'แจ้งว่าบทเรียนของคุณควรแก้',
  award: 'ให้รางวัลคุณ',
};
let notices;

function noticeHref(item) {
  const anchor = item.anchor ?? '';
  const spot = anchor.startsWith('c-') ? { section: 'chat', item: anchor } : anchor.startsWith('e-') ? { section: 'updates', item: anchor } : {};
  if (item.topic_kind === 'achievement') return link('profile');
  if (item.topic_kind === 'knowledge') return link('knowledge', { id: item.topic_id });
  if (item.topic_kind === 'help') return link('help', { tab: item.received ? 'inbox' : 'sent' });
  if (item.topic_kind === 'site') {
    return link('ctc', anchor.startsWith('p-') ? { site: item.topic_id, id: anchor.slice(2) } : { site: item.topic_id, ...spot });
  }
  return link(item.topic_kind === 'ndp' ? 'ndp' : 'skills', { id: item.topic_id, ...spot });
}

// Nothing schedules reminders, so work that is nearly due is read from today's data.
function nearDue() {
  const limit = addDays(today(), 3);
  return myTasks().filter((task) => task.due_on && task.due_on <= limit);
}

function notificationsPage() {
  const due = nearDue();
  return heading('การแจ้งเตือน', 'เรื่องที่เกี่ยวกับคุณ เปิดแล้วไปยังหัวข้อหรือความคิดเห็นนั้นได้ทันที') +
    (due.length ? panel('ใกล้ครบกำหนดใน 3 วันและเลยกำหนด', `<ul class="notice-list">${due.map((task) => `<li>
      <a href="${esc(task.href)}"><strong>${esc(task.title)}</strong></a>
      <p class="sub">${esc(task.context)} · ${task.due_on < today() ? 'เลยกำหนด ' : 'ครบกำหนด '}${esc(dateLabel(task.due_on))}</p></li>`).join('')}</ul>`) : '') +
    '<div id="notice-content" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดการแจ้งเตือน…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
}

function noticeContent(data) {
  notices = data;
  const row = (item) => `<li class="${item.read_at ? '' : 'unread'}">
    <a href="${esc(noticeHref(item))}" data-notice="${esc(item.id)}"><strong>${esc(item.actor_name)} ${noticeLabels[item.type]}</strong>
      <span>${esc(item.title)}</span></a>
    <p class="sub">${item.read_at ? 'อ่านแล้ว' : 'ยังไม่อ่าน'} · ${esc(timeLabel(item.created_at))}
      ${item.events > 1 ? ` · รวม ${item.events} ความเคลื่อนไหว` : ''}</p></li>`;
  const toggles = Object.entries(noticeLabels).map(([type, title]) => `<label class="check">
    <input type="checkbox" name="on_${type}"${data.muted.includes(type) ? '' : ' checked'}>${esc(title)}</label>`).join('');
  return panel('รายการแจ้งเตือน', `<div class="section-body"><div class="row-actions">
      <button type="button" class="btn secondary" data-action="notice-read">ทำเครื่องหมายว่าอ่านแล้วทั้งหมด</button>
      <button type="button" class="btn secondary" data-action="notice-clear">ล้างรายการที่อ่านแล้ว</button></div>
    ${data.items.length ? `<ul class="notice-list">${data.items.map(row).join('')}</ul>` : empty('ยังไม่มีการแจ้งเตือน')}</div>`) +
    panel('เลือกประเภทที่ต้องการรับ', `<form id="notice-settings" class="section-body">${toggles}
      <button type="submit" class="btn secondary">บันทึกการตั้งค่า</button></form>`);
}

async function noticeWrite(operation, body, message) {
  try {
    await request('/api/notifications/' + operation, body);
    await refresh();
    if (message) showNotice(message, false, '', false);
  } catch (error) {
    showNotice(error.message, true);
  }
}

app.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[data-notice]');
  if (anchor) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const href = anchor.getAttribute('href');
    void request('/api/notifications/read', { id: anchor.dataset.notice }).catch((error) => showNotice(error.message, true))
      .then(async () => {
        state = await request('/api/state');
        location.hash = href;
      }).catch((error) => showNotice(error.message, true));
    return;
  }
  const button = event.target.closest('[data-action^="notice-"]');
  if (!button) return;
  if (button.dataset.action === 'notice-read') void noticeWrite('read', {});
  else void noticeWrite('clear', {});
});

app.addEventListener('submit', (event) => {
  if (event.target.id !== 'notice-settings') return;
  event.preventDefault();
  const body = Object.fromEntries([...event.target.querySelectorAll('input')].map((input) => [input.name, input.checked]));
  void noticeWrite('settings', body, 'บันทึกการตั้งค่าการแจ้งเตือนแล้ว');
});

const membersPage = (params) => heading('สมาชิกและพอร์ต', 'ค้นชื่อ ทักษะ หรือแท็กผลงาน แล้วเปิดพอร์ตของเพื่อนร่วมทีม') +
  `<div class="page-tools">${searchBox('ค้นหาสมาชิก', 'ชื่อ ทักษะ หรือแท็ก', params.get('q'))}</div>
  <div id="member-content" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดรายชื่อ…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>`;

function directory(data) {
  return panel('สมาชิกในทีม', searchableRows(data.members, (person) => `<article class="compact-item"
    data-search-text="${searchTerms(person.display_name, person.skills, person.ask_me, ...person.tags, ...person.works)}">
    <div class="itemtop"><h3>${esc(person.display_name)}</h3>${pill(labels.role[person.role])}</div>
    ${person.skills ? `<p>ทักษะ: ${esc(person.skills)}</p>` : ''}${person.ask_me ? `<p>ถามได้เรื่อง: ${esc(person.ask_me)}</p>` : ''}
    ${person.tags.length ? `<p class="badges">${person.tags.map((tag) => pill(tag, 'blue')).join('')}</p>` : ''}
    <div class="row-actions">${person.portfolio_open ? buttonLink(personHref(person.id), 'เปิดพอร์ต') : '<span class="sub">พอร์ตจำกัดผู้ชม</span>'}
      ${textLink(link('profile', { member: person.id }), 'โปรไฟล์')}
      ${textLink(link('knowledge', { author: person.id }), 'โพสต์ที่แชร์')}</div></article>`, 'ยังไม่มีสมาชิก'));
}

app.addEventListener('change', (event) => {
  if (!event.target.matches('[data-cal-who]')) return;
  const { params } = route();
  const who = [...app.querySelectorAll('[data-cal-who]:checked')].map((box) => box.value);
  params.set('scope', 'members');
  params.delete('owner');
  if (who.length) params.set('who', who.join(','));
  else params.delete('who');
  pendingFocus = `[data-cal-who][value="${CSS.escape(event.target.value)}"]`;
  location.hash = link('calendar', params);
});

// Drawn by React (web/members); `directory` above is the old screen.
const loadMembers = (sequence) => loadReactSection({
  name: 'members', label: 'รายชื่อสมาชิก', url: '/api/directory', element: 'member-content', sequence,
  legacy: directory, loading: 'กำลังโหลดรายชื่อ…',
  mount: (element, data, onError) => reactPages.mountMembers(element, { data, personHref }, onError),
}).then(() => applySearch());

// Drawn by React (web/notifications); `noticeContent` above is the old screen.
const loadNotices = (sequence) => loadReactSection({
  name: 'notifications', label: 'การแจ้งเตือน', url: '/api/notifications', element: 'notice-content', sequence,
  legacy: noticeContent, loading: 'กำลังโหลดการแจ้งเตือน…',
  taken: (data) => { notices = data; },
  mount: (element, data, onError) => reactPages.mountNotices(element, { data, href: noticeHref, time: timeLabel }, onError),
});
