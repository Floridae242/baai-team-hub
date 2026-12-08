// Month and agenda views built from /api/state. All-day dates stay 'YYYY-MM-DD' strings;
// only report deadlines are instants, shown on their Thai date and time.
const dayMs = 86400000;
const bangkokDay = (value) => localInput(value).slice(0, 10);
const today = () => bangkokDay(new Date().toISOString());
const addDays = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
const addMonths = (month, count) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
};
const monthTitle = (month) => new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'long', year: 'numeric' })
  .format(new Date(month + '-15'));
const longDay = (date) => new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
  .format(new Date(date));
const clock = (value) => localInput(value).slice(11);
// Address parameters are typed by anyone, so only real months and days are used.
const validMonth = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '') ? value : '';
const validDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value) ? value : '';

const eventKinds = { due: ['กำหนดส่ง CTC', 'reporting-period'], followup: ['วันติดตาม', 'team'], skill: ['ช่วงใช้ทักษะ', 'skill-demand'], help: ['งานช่วยเหลือ', 'discussion'], task: ['งานติดตาม', 'team'] };
const topicHome = { site: 'ctc', ndp: 'ndp', skill: 'skills' };
const taskHref = (task) => link(topicHome[task.topic_kind], task.topic_kind === 'site' ?
  { site: task.topic_id, section: 'updates', item: 'e-' + task.id } : { id: task.topic_id, section: 'updates', item: 'e-' + task.id });

function workEvents() {
  const me = state.user.id;
  const mySites = new Set(state.sites.filter((site) => site.can_edit).map((site) => site.id));
  const people = new Map(state.members.map((member) => [member.id, member.display_name]));
  const assignees = (siteId) => state.sites.find((site) => site.id === siteId)?.assignees ?? [];
  const names = (ids) => ids.map((id) => people.get(id)).filter(Boolean).join(', ');
  const periods = state.periods.flatMap((item) => {
    const source = link('ctc', { site: item.site_id, id: item.id });
    const base = { site: item.site_id, siteCode: item.site_code, title: `${item.site_code} · ${item.site_name}`, source };
    const list = [];
    if (item.report_status !== 'waived') {
      list.push({ ...base, key: 'due:' + item.id, kind: 'due', from: bangkokDay(item.due_at), to: bangkokDay(item.due_at),
        time: clock(item.due_at), status: labels.reports[item.report_status][0], mine: Boolean(item.assigned),
        owners: assignees(item.site_id), ownerName: names(assignees(item.site_id)), ownerRole: 'ผู้รับผิดชอบ',
        detail: 'รอบ ' + range(item) });
    }
    if (item.followup_on) {
      list.push({ ...base, key: 'followup:' + item.id, kind: 'followup', from: item.followup_on, to: item.followup_on, time: '',
        status: '', mine: item.followup_owner_id === me, owners: [item.followup_owner_id],
        ownerName: item.followup_owner_name, ownerRole: 'ผู้รับผิดชอบติดตาม', detail: item.next_action });
    }
    return list;
  });
  // Only requests this person sent or received are in state, so only they see these dates.
  const helps = state.requests.filter((item) => item.due_on && !['declined', 'cancelled'].includes(item.status)).map((item) => ({
    key: 'help:' + item.id, kind: 'help', site: item.source?.kind === 'ctc' ? item.source.parent : '', siteCode: '', title: item.title,
    source: link('help', { tab: item.recipient_id === me ? 'inbox' : 'sent' }), from: item.due_on, to: item.due_on, time: '',
    status: helpStatus[item.status][0], mine: true, owners: [item.recipient_id], ownerName: item.recipient_name, ownerRole: 'ผู้รับผิดชอบ',
    detail: `${helpKinds[item.kind]} จาก ${item.requester_name}` }));
  // Only agreed periods are shown; a proposal has no confirmed dates yet.
  const skills = state.demands.filter((item) => item.confirmed_at).map((item) => ({
    key: 'skill:' + item.id, kind: 'skill', site: item.site_id, siteCode: '', title: item.title,
    source: link('skills', { id: item.id }), from: item.starts_on, to: item.ends_on, time: '',
    status: item.status === 'open' ? 'ยืนยันแล้ว' : 'ปิดแล้ว',
    mine: item.status === 'open' && (item.my_level === null || mySites.has(item.site_id)),
    owners: assignees(item.site_id), ownerName: names(assignees(item.site_id)), ownerRole: 'ผู้ดูแลไซต์',
    detail: `${item.site_name ?? 'ไม่ระบุไซต์'} · ระดับความต้องการ${labels.priority[item.priority][0]}`,
  }));
  const tasks = state.tasks.filter((item) => item.due_on).map((item) => ({
    key: 'task:' + item.id, kind: 'task', site: item.topic_kind === 'site' ? item.topic_id : '', siteCode: '', title: item.title,
    source: taskHref(item), from: item.due_on, to: item.due_on, time: '', status: item.status === 'done' ? 'เสร็จแล้ว' : 'เปิดอยู่',
    mine: item.owner_id === me, owners: item.owner_id ? [item.owner_id] : [], ownerName: item.owner_name || '', ownerRole: 'ผู้รับผิดชอบ',
    detail: `${item.topic_title} · ${entryLabels[item.type]}` }));
  return [...periods, ...skills, ...helps, ...tasks].sort((a, b) => a.from.localeCompare(b.from) || a.time.localeCompare(b.time) || a.title.localeCompare(b.title, 'th'));
}

function calendarSettings(params) {
  const now = today();
  const month = validMonth(params.get('month')) || now.slice(0, 7);
  const mode = ['month', 'agenda'].includes(params.get('mode')) ? params.get('mode') :
    matchMedia('(max-width: 760px)').matches ? 'agenda' : 'month';
  const who = (params.get('who') || params.get('owner') || '').split(',').filter((id) => state.members.some((member) => member.id === id));
  const asked = params.get('owner') ? 'members' : params.get('scope');
  const scope = ['mine', 'members', 'team'].includes(asked) ? asked : state.user.role === 'member' ? 'mine' : 'team';
  const chosen = validDay(params.get('day'));
  return { month, mode, scope, day: chosen, kind: params.get('kind') || '', who, site: params.get('site') || '' };
}

function eventButton(event, extra = '') {
  const [kindName, symbol] = eventKinds[event.kind];
  const text = [kindName, event.title, event.status].filter(Boolean).join(' · ');
  return `<button type="button" class="cal-event cal-${event.kind}${extra}" data-action="event" data-id="${esc(event.key)}"
    data-from="${event.from}" data-to="${event.to}" aria-label="${esc(text)}" title="${esc(text)}">
    ${icon(symbol)}<span>${event.time ? `<b>${event.time}</b> ` : ''}${esc(event.siteCode || event.title)}</span></button>`;
}

function agendaRow(event) {
  const [kindName] = eventKinds[event.kind];
  const when = event.from === event.to ? (event.time ? `${event.time} น.` : 'ทั้งวัน') : `${longDay(event.from)} – ${longDay(event.to)}`;
  return `<li>${eventButton(event, ' cal-row')}<p>${esc(kindName)} · ${esc(when)}${event.status ? ' · ' + esc(event.status) : ''} ·
    ${esc(event.ownerRole)} ${esc(event.ownerName || 'ยังไม่มีผู้รับผิดชอบ')}</p>${event.owners.length ? '' : pill('ยังไม่มีผู้รับผิดชอบ', 'orange')}</li>`;
}

function calendarAgenda(events, month) {
  const first = month + '-01';
  const groups = new Map();
  for (const event of events) {
    const key = event.from < first ? first : event.from;
    groups.set(key, [...(groups.get(key) || []), event]);
  }
  return `<ol class="cal-agenda">${[...groups.keys()].sort().map((date) => `<li>
    <h3${date === today() ? ' class="cal-today"' : ''}>${esc(longDay(date))}${date === today() ? ' · วันนี้' : ''}</h3>
    <ul>${groups.get(date).map(agendaRow).join('')}</ul></li>`).join('')}</ol>`;
}

function calendarWeek(start, events, month, dayLink) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const end = days[6];
  const bars = events.filter((event) => event.kind === 'skill' && event.from <= end && event.to >= start);
  const shown = bars.slice(0, 3);
  const numbers = days.map((date, index) => {
    const count = events.filter((event) => event.from <= date && event.to >= date).length;
    return `<a class="cal-number gc-${index + 1}${date.startsWith(month) ? '' : ' cal-outside'}${date === today() ? ' cal-today' : ''}"
      href="${esc(dayLink(date))}"
      aria-label="${esc(longDay(date))} ${count} รายการ">${Number(date.slice(8))}${count ? `<span class="cal-count">${count}</span>` : ''}</a>`;
  }).join('');
  const spans = shown.map((event, row) => {
    const from = Math.max(0, days.indexOf(event.from));
    const to = event.to > end ? 7 : days.indexOf(event.to) + 1;
    return `<div class="cal-span gc-${from + 1} ge-${to + 1} gr-${row + 2}">${eventButton(event, ' cal-bar')}</div>`;
  }).join('');
  const cells = days.map((date, index) => {
    const points = events.filter((event) => event.kind !== 'skill' && event.from === date);
    const hidden = Math.max(0, points.length - 3) + bars.slice(3).filter((event) => event.from <= date && event.to >= date).length;
    return `<div class="cal-cell gc-${index + 1} gr-${shown.length + 2}">
      ${points.slice(0, 3).map((event) => eventButton(event)).join('')}
      ${hidden ? `<a class="cal-more" href="${esc(dayLink(date))}">อีก ${hidden} รายการ</a>` : ''}</div>`;
  }).join('');
  return `<div class="cal-week">${numbers}${spans}${cells}</div>`;
}

function calendarGrid(events, month, dayLink) {
  const first = month + '-01';
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const last = addDays(addMonths(month, 1) + '-01', -1);
  const weeks = [];
  for (let start = addDays(first, -offset); start <= last; start = addDays(start, 7)) {
    weeks.push(calendarWeek(start, events, month, dayLink));
  }
  return `<div class="cal-grid"><div class="cal-week cal-names" aria-hidden="true">
    ${['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map((name) => `<span>${name}</span>`).join('')}</div>${weeks.join('')}</div>`;
}

function calendar(params) {
  const settings = calendarSettings(params);
  const { month, mode, scope } = settings;
  const all = workEvents();
  const inScope = (event) => scope === 'team' || (scope === 'mine' ? event.mine : event.owners.some((id) => settings.who.includes(id)));
  const events = all.filter((event) => inScope(event) && (!settings.kind || event.kind === settings.kind) &&
    (!settings.site || event.site === settings.site));
  const inMonth = events.filter((event) => event.from <= addMonths(month, 1) + '-00' && event.to >= month + '-01');
  const to = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ month, mode, scope, day: '', ...changes })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return link('calendar', next);
  };
  const toggleLinks = (label, key, current, choices) => `<nav class="filter-links" aria-label="${label}">${choices.map(([value, title]) =>
    `<a href="${esc(to({ [key]: value }))}"${current === value ? ' aria-current="true"' : ''}>${title}</a>`).join('')}</nav>`;
  const select = (id, title, value, choices, placeholder) => `<div class="select-control"><label for="cal-${id}">${title}</label>
    <select id="cal-${id}" data-filter="${id}">${options(choices, value, placeholder)}</select></div>`;
  const filtered = settings.kind || settings.site || scope !== 'team';
  const dayEvents = settings.day ? events.filter((event) => event.from <= settings.day && event.to >= settings.day) : [];
  const picker = scope === 'members' ? `<fieldset class="cal-people"><legend>เลือกสมาชิก (เลือกได้หลายคน)</legend>
    ${state.members.map((member) => `<label class="check"><input type="checkbox" data-cal-who value="${esc(member.id)}"${
      settings.who.includes(member.id) ? ' checked' : ''}>${esc(member.display_name)}</label>`).join('')}
    ${settings.who.length ? '' : '<p class="sub">ยังไม่ได้เลือกสมาชิก</p>'}</fieldset>` : '';
  const body = !inMonth.length ? `${empty('ไม่มีรายการในเดือนนี้', true)}${filtered ? `<div class="empty-action">${
    buttonLink(to({ scope: 'team', kind: '', who: '', owner: '', site: '' }), 'ดูงานทีมทั้งหมด')}</div>` : ''}` : '';
  return heading('ปฏิทินงาน', 'กำหนดส่งรายงาน วันติดตามลูกค้า ช่วงที่ต้องใช้ทักษะ และงานช่วยเหลือของฉัน · เวลาไทย') +
    `<div class="page-tools"><div class="cal-bar-row">
      ${buttonLink(to({ month: addMonths(month, -1) }), 'เดือนก่อน')}<h2>${esc(monthTitle(month))}</h2>
      ${buttonLink(to({ month: addMonths(month, 1) }), 'เดือนถัดไป')}${buttonLink(to({ month: today().slice(0, 7) }), 'วันนี้')}
      ${monthJump(month)}<button type="button" class="btn secondary" data-action="view-settings">ปรับมุมมอง</button>
      ${textLink(link('calendar'), 'ล้างตัวกรอง')}</div>
      <div class="cal-bar-row">${toggleLinks('มุมมอง', 'mode', mode, [['month', 'เดือน'], ['agenda', 'Agenda']])}
      ${toggleLinks('ขอบเขตงาน', 'scope', scope, [['mine', 'ของฉัน'], ['members', 'ตามสมาชิก'], ['team', 'ทั้งทีม']])}</div>
      <div class="cal-filters">${select('kind', 'ประเภทงาน', settings.kind, Object.entries(eventKinds).map(([key, [name]]) => [key, name]), 'ทุกประเภท')}
      ${picker}
      ${select('site', 'ไซต์', settings.site, siteOptions(state.sites), 'ทุกไซต์')}</div></div>` +
    (settings.day ? panel('รายการวันที่ ' + longDay(settings.day), `<ul class="cal-day-list">${dayEvents.map(agendaRow).join('') ||
      '<li>ไม่มีรายการในวันนี้</li>'}</ul>${calendarAdd(settings.day)}`, textLink(to({}), 'ปิดรายการวันนี้')) : '') +
    `<section class="panel cal-panel" aria-label="${esc(monthTitle(month))}">
      ${mode === 'month' ? calendarGrid(events, month, (date) => to({ day: date })) + body :
        body || calendarAgenda(inMonth, month)}</section>`;
}

function eventDialog(key) {
  const event = workEvents().find((item) => item.key === key);
  if (!event) return;
  const [kindName] = eventKinds[event.kind];
  const when = event.kind === 'due' ? `${longDay(event.from)} ${event.time} น. (เวลาไทย)` :
    event.from === event.to ? `${longDay(event.from)} · ทั้งวัน` : `${longDay(event.from)} – ${longDay(event.to)} · ทั้งวัน`;
  const site = state.sites.find((item) => item.id === event.site);
  const later = event.kind === 'due' && state.periods.filter((item) => item.site_id === event.site &&
    bangkokDay(item.due_at) > event.from).sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
  modalContent.innerHTML = `<div class="modalhead"><h2 id="dialog-title" tabindex="-1" autofocus>${esc(event.title)}</h2>
    <button type="button" class="close" data-action="close" aria-label="ปิดหน้าต่าง">${icon('close')}</button></div>
    <div class="form-scroll"><dl class="metadata">${description(kindName, when)}${description('สถานะ', event.status || 'ยังไม่ระบุ')}
    <div><dt>${esc(event.ownerRole)}</dt><dd>${event.owners.map((id) => personLink(id, state.members.find((member) => member.id === id)?.display_name ?? event.ownerName))
      .join(', ') || 'ยังไม่มีผู้รับผิดชอบ'}</dd></div>${description('ประเภทงาน', kindName)}${description('รายละเอียด', event.detail)}
    ${event.kind === 'due' && site ? description('ความถี่รายงาน', labels.cadence[site.cadence]) +
      description('รอบถัดไป', later ? 'กำหนดส่ง ' + timeLabel(later.due_at) : 'ยังไม่มีรอบถัดไป') : ''}</dl>
    <div class="row-actions">${buttonLink(event.source, 'เปิดรายการต้นทาง', 'primary')}${eventEditing(event)}</div></div>`;
  if (!modal.open) modal.showModal();
}

// Everything with a date that is on the signed-in person, from the same source records as the calendar.
function myTasks() {
  const reports = state.periods.filter((item) => item.assigned && ['pending', 'overdue'].includes(item.report_status))
    .map((item) => ({ due_on: bangkokDay(item.due_at), kind: item.report_status === 'overdue' ? 'เลยกำหนดส่งรายงาน' : 'ส่งรายงาน',
      title: `${item.site_code} · ${item.site_name}`, context: 'รอบรายงาน CTC', href: link('ctc', { site: item.site_id, id: item.id }),
      late: item.report_status === 'overdue' }));
  const followups = state.periods.filter((item) => item.followup_owner_id === state.user.id && item.followup_on >= today())
    .map((item) => ({ due_on: item.followup_on, kind: 'ติดตามลูกค้า', title: `${item.site_code} · ${item.site_name}`, context: 'วันติดตามไซต์',
      href: link('ctc', { site: item.site_id, id: item.id }) }));
  const tasks = state.tasks.filter((item) => item.owner_id === state.user.id && item.status === 'open' && item.due_on)
    .map((item) => ({ due_on: item.due_on, kind: 'งานติดตาม', title: item.title, context: item.topic_title, href: taskHref(item),
      late: item.due_on < today() }));
  const helps = state.requests.filter((item) => item.recipient_id === state.user.id && openHelp(item) && item.due_on)
    .map((item) => ({ due_on: item.due_on, kind: helpKinds[item.kind], title: item.title, context: 'คำขอช่วยงาน', href: link('help', { tab: 'inbox' }) }));
  return [...reports, ...followups, ...tasks, ...helps].sort((a, b) => a.due_on.localeCompare(b.due_on));
}

// The signed-in person's overdue work, then what falls due in the next 7 days.
function nextWorkItems() {
  const start = today();
  const end = addDays(start, 6);
  const skills = state.demands.filter((item) => item.status === 'open' && item.my_level === null && item.starts_on <= end && item.ends_on >= start)
    .map((item) => ({ date: item.starts_on, kind: 'ประเมินทักษะ (เริ่มใช้)', title: item.title, url: link('skills', { id: item.id }) }));
  const own = myTasks().filter((item) => item.late || (item.due_on >= start && item.due_on <= end))
    .map((item) => ({ date: item.due_on, kind: item.kind, title: item.title, url: item.href, late: item.late }));
  return [...own, ...skills].sort((a, b) => a.date.localeCompare(b.date));
}

function nextWork() {
  const items = nextWorkItems();
  return `${items.length ? `<ul class="next-list">${items.slice(0, 6).map((item) => `<li class="next-item${item.late ? ' late' : ''}">
    <a href="${esc(item.url)}"><b>${esc(longDay(item.date))}</b> <span>${esc(item.kind)} · ${esc(item.title)}</span></a></li>`).join('')}</ul>` :
    `<div class="next-empty">${mascot('empty')}<p>ไม่มีงานที่ครบกำหนดใน 7 วันนี้</p></div>`}
    <p>${items.length > 6 ? `อีก ${items.length - 6} รายการ · ` : ''}<a href="${link('calendar', { scope: 'mine' })}">เปิดปฏิทินเต็ม</a></p>`;
}
