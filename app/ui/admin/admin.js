// Admin Center. Every filter lives in the address, so Back returns to the same list.
const admViews = {
  members: ['สมาชิกและบทบาท', 'team'], sites: ['ไซต์และลูกค้า CTC', 'site'], periods: ['รอบรายงานและวันติดตาม', 'reporting-period'],
  proposals: ['ข้อเสนอ NDP', 'idea'], skills: ['ความต้องการทักษะ', 'skill-demand'], requests: ['คำขอช่วยงาน', 'discussion'],
  knowledge: ['คลังความรู้', 'document'], community: ['ชุมชน', 'discussion'], files: ['ไฟล์', 'document'], portfolios: ['พอร์ตผลงาน', 'profile'],
  schedule: ['ปฏิทินและกำหนดการ', 'reporting-period'], audit: ['ประวัติการเปลี่ยนแปลง', 'info'], system: ['สถานะระบบ', 'status-success'],
  team: ['ตั้งค่าทีมและวิธีใช้', 'info'], logs: ['สถานะระบบและบันทึก', 'info'],
};
const admExportable = ['members', 'sites', 'skills'];
const admRowActions = {
  'member.edit': 'แก้ไข', 'member.role': 'เปลี่ยนบทบาท', 'member.deactivate': 'ปิดสมาชิก', 'member.activate': 'เปิดใช้งาน', 'member.transfer': 'ย้ายงาน',
  'site.edit': 'แก้ไข', 'site.assign': 'เพิ่ม/ถอนผู้รับผิดชอบ', 'site.owner': 'เปลี่ยนผู้รับผิดชอบ', 'site.customer': 'แก้ลูกค้า', 'site.archive': 'เก็บถาวร', 'site.restore': 'กู้คืน',
  'period.edit': 'แก้รอบ', 'ndp.owner': 'ตั้งผู้รับผิดชอบ', 'ndp.archive': 'เก็บถาวร', 'ndp.restore': 'กู้คืน',
  'skill.edit': 'แก้ไข', 'skill.archive': 'เก็บถาวร', 'skill.restore': 'กู้คืน',
  'knowledge.classify': 'จัดหมวดและแท็ก', 'knowledge.archive': 'จัดเก็บ', 'knowledge.restore': 'กู้คืน',
  'community.pin': 'ปักหมุด', 'community.unpin': 'เลิกปักหมุด', 'community.close': 'ปิดรับคำตอบ', 'community.open': 'เปิดรับคำตอบ',
  'community.hide': 'ซ่อน', 'community.unhide': 'เลิกซ่อน', 'reply.hide': 'ซ่อน', 'reply.unhide': 'เลิกซ่อน', 'portfolio.restrict': 'จำกัดผู้ชม',
};
const admNeedsOwner = ['member.deactivate', 'member.transfer', 'site.owner', 'ndp.owner'];
const admNoticeTypes = [['mention', 'ถูกกล่าวถึง'], ['reply', 'มีคนตอบ'], ['assigned', 'ได้รับมอบหมาย'], ['due', 'ใกล้หรือเลยกำหนด'], ['topic', 'หัวข้อที่ติดตาม'], ['help', 'คำขอช่วยงาน'], ['applied', 'มีคนนำบทเรียนไปใช้'], ['flag', 'มีคนแจ้งว่าควรแก้'], ['award', 'ได้รับแต้มหรือรางวัล']];
let admData = null;
let admResult = null;
let admSequence = 0;

const admLink = (view, extra = {}) => link('admin', { view, ...extra });
const admButton = (command, label, attrs = '', kind = 'secondary') =>
  `<button type="button" class="btn ${kind}" data-adm="${command}" ${attrs}>${esc(label)}</button>`;

// Screens about people and the system are for the admin only; the server enforces the same split.
const admAdminViews = ['members', 'audit', 'system', 'team', 'logs'];
const admVisibleViews = () => Object.entries(admViews).filter(([view]) => isAdminRole() || !admAdminViews.includes(view));

function adminPage(params) {
  const view = !isAdminRole() && admAdminViews.includes(params.get('view')) ? 'denied' : params.get('view') || 'home';
  const sequence = ++admSequence;
  queueMicrotask(() => admLoad(view, params, sequence));
  const title = admViews[view]?.[0] ?? 'Admin Center';
  return heading(title, view === 'home' ? 'เรื่องที่ต้องจัดการ สถานะระบบ และข้อมูลของทีม' : 'Admin Center',
    view === 'home' ? '' : buttonLink(link('admin'), 'กลับหน้าแรก Admin')) +
    '<div id="admin-content"><div class="loading-block" role="status"><span>กำลังโหลด…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
}

async function admLoad(view, params, sequence) {
  const loaders = { home: admHome, logs: admLogs, audit: admAudit, system: admSystem, team: admTeam, denied: async () => empty('หน้านี้เปิดได้เฉพาะผู้ดูแล') };
  try {
    const here = () => sequence === admSequence && document.getElementById('admin-content');
    if (reactSection('admin') && admReactKind(view)) {
      const part = await admPart(view, params);
      const target = here();
      if (!target) return;
      if (await admDraw(target, part, params, sequence)) return;
    }
    const html = await (loaders[view] ?? admList)(params, view);
    const target = here();
    if (!target) return;
    target.innerHTML = html;
    if (view === 'logs') showLogs();
    restoreFocus();
  } catch (error) {
    const target = sequence === admSequence && document.getElementById('admin-content');
    if (target) target.innerHTML = `<p role="alert">${esc(error.message)}</p>${action('render', 'ลองอีกครั้ง')}`;
  }
}

// Drawn by React (web/admin): home, the module lists, the audit trail and the system status. The team page and the logs
// stay the shell's. `adminPage` above is the old screen, and every function below that returns html is its fallback.
const admReactKind = (view) => ['home', 'audit', 'system'].includes(view) || Boolean(admViews[view]) && !['team', 'logs'].includes(view);
const admReactCopy = () => ({
  views: admVisibleViews(), viewTitles: admViews, rowActions: admRowActions, exportable: admExportable,
});

async function admPart(view, params) {
  if (view === 'home') return { kind: 'home', ...(await admHomeData(params)) };
  if (view === 'audit') return { kind: 'audit', data: await admAuditData(params) };
  if (view === 'system') return { kind: 'system', data: await request('/api/admin/status') };
  return { kind: 'list', view, data: await admListData(params, view), result: admResult?.view === view ? admResult : null };
}

async function admDraw(target, part, params, sequence) {
  try {
    await loadReactPages();
    if (sequence !== admSequence) return true;
    target.innerHTML = '<div id="react-admin"></div>';
    sectionUnmounts.set('admin', reactPages.mountAdmin(target.firstElementChild, {
      copy: admReactCopy(), isAdmin: isAdminRole(), hasActiveSite: state.sites.some((site) => site.active), query: params.toString(), part,
    }, (error) => setTimeout(() => useOldSection('admin', 'Admin Center', error))));
    restoreFocus();
    return true;
  } catch (error) {
    if (sequence === admSequence) setTimeout(() => useOldSection('admin', 'Admin Center', error));
    return true;
  }
}

const admStatusState = { ok: ['ปกติ', 'green'], attention: ['ต้องดู', 'orange'], unchecked: ['ยังไม่ได้ตรวจ', 'gray'] };
const admStatusRows = (items) => items.map((item) => `<article class="compact-item"><div class="itemtop"><h3>${esc(item.label)}</h3>
  ${pill(...admStatusState[item.state])}</div><p>${esc(item.detail)}</p>
  <p class="field-hint">${item.checked_at ? 'ตรวจล่าสุด ' + esc(timeLabel(item.checked_at)) : 'ยังไม่มีเวลาตรวจ'}</p></article>`).join('');

const admSearchBox = (value) => `<form class="adm-search" data-adm-form="search" role="search">
  <label for="adm-q">ค้น${isAdminRole() ? 'สมาชิก ' : ''}ไซต์ ข้อเสนอ โพสต์ และบันทึก</label>
  <div class="adm-search-row"><input id="adm-q" name="search" type="search" maxlength="120" value="${esc(value)}" required>
  <button type="submit" class="btn primary">ค้นหา</button></div></form>`;

async function admHomeData(params) {
  const search = params.get('search') || '';
  const [data, results] = await Promise.all([request('/api/admin/overview'),
    search ? request('/api/admin/search?' + new URLSearchParams({ q: search })) : null]);
  return { data, results };
}

async function admHome(params) {
  const search = params.get('search') || '';
  const { data, results } = await admHomeData(params);
  const cards = data.cards.map((card) => `<a class="adm-card" href="${esc(admLink(card.section, { filter: card.filter }))}" data-card="${card.key}">
    <strong class="adm-count">${card.count}</strong><span>${esc(card.label)}</span><span class="adm-go">เปิดรายการเพื่อจัดการ</span></a>`).join('');
  const found = results ? panel(`ผลค้นหา “${results.q}”`, results.groups.map((group) => `<div class="section-body"><h3>${esc(group.label)} (${group.total})</h3>
    <ul>${group.rows.map((row) => `<li>${row.href ? textLink(row.href, row.title) : esc(row.title)} <span class="field-hint">${esc(row.sub)}</span></li>`).join('')}</ul>
    ${group.section && group.total > group.rows.length ? textLink(admLink(group.section, { q: results.q }), 'ดูทั้งหมด') : ''}</div>`).join('') ||
    empty('ไม่พบรายการที่ตรงกับคำค้น'), '', 'filter') : '';
  return admSearchBox(search) + found +
    panel('ต้องจัดการตอนนี้', cards ? `<div class="adm-cards section-body">${cards}</div>` : empty('ไม่มีรายการค้างที่ระบบตรวจพบ'),
      `<span class="field-hint">ตรวจเมื่อ ${esc(timeLabel(data.checked_at))}</span>`, 'status-warning') +
    panel('งานที่ทำบ่อย', `<div class="section-body"><div class="row-actions">${isAdminRole() ? action('member', 'เพิ่มสมาชิก', '', 'primary') : ''}
      ${buttonLink(admLink('sites'), 'จัดการไซต์')}${isAdminRole() ? buttonLink(admLink('audit'), 'ดูประวัติ') : ''}
      ${buttonLink(link('overview', { settings: 1 }), 'ตั้งค่าทีม')}</div></div>`, '', 'add') +
    (data.status ? panel('สถานะระบบ', admStatusRows(data.status.items.filter((item) => item.state !== 'ok')) || empty('รายการที่ระบบตรวจได้ปกติทั้งหมด'),
      textLink(admLink('system'), 'ดูทั้งหมด'), 'status-success') : '') +
    panel('การจัดการข้อมูล', `<nav class="adm-modules section-body" aria-label="โมดูลของ Admin Center">
      ${admVisibleViews().map(([view, [label, symbol]]) => `<a class="btn secondary" href="${esc(admLink(view))}">${icon(symbol)}${esc(label)}</a>`).join('')}
      <a class="btn secondary" href="${esc(link('leaderboard'))}">${icon('status-success')}อันดับและกติกาคะแนน</a></nav>`, '', 'dashboard');
}

function admResultBox(view) {
  if (admResult?.view !== view) return '';
  return `<div class="latest-version adm-result" role="status"><p><b>บันทึกแล้ว ${admResult.changed} รายการ</b> · ${esc(admResult.label)}</p>
    <ul>${admResult.rows.map((row) => `<li>${row.href ? textLink(row.href, 'เปิด ' + row.title) : esc(row.title)}</li>`).join('')}</ul>
    ${textLink(admLink('audit'), 'ดูในประวัติการเปลี่ยนแปลง')}</div>`;
}

const admHead = {
  members: () => action('member', 'เพิ่มสมาชิก', '', 'primary'),
  sites: () => action('site', 'เพิ่มไซต์', '', 'primary'),
  periods: () => (state.sites.some((site) => site.active) ? action('period', 'เพิ่มรอบรายงาน', '', 'primary') : '') +
    buttonLink(link('overview', { settings: 1 }), 'สร้างรอบถัดไป'),
  proposals: () => action('proposal', 'เพิ่มข้อเสนอ', '', 'primary'),
  skills: () => action('demand', 'เสนอทักษะ', '', 'primary'),
  knowledge: () => action('knowledge-merge', 'รวมแท็กที่ซ้ำ'),
};

function admRow(row, bulk) {
  return `<article class="compact-item adm-row" data-row="${esc(row.id)}"><div class="itemtop">
    <h3>${bulk ? `<label class="check"><input type="checkbox" data-adm-pick value="${esc(row.id)}"><span>${esc(row.title)}</span></label>` : esc(row.title)}</h3>
    <div class="badges">${row.badges.map(([text, color]) => pill(text, color)).join('')}</div></div>
    <p>${esc(row.sub)}</p><div class="row-actions">${row.href ? `<a class="btn secondary" href="${esc(row.href)}">เปิดรายการ</a>` : ''}
    ${(row.links ?? []).map((item) => `<a class="btn secondary" href="${esc(item.href)}">${esc(item.label)}</a>`).join('')}
    ${admData.view === 'members' ? `<a class="btn secondary" href="${esc(admLink('audit', { target: row.id }))}">ประวัติสิทธิ์</a>` : ''}
    ${row.actions.map((name) => admButton('act', admRowActions[name], `data-name="${name}" data-id="${esc(row.id)}"`)).join('')}
    ${row.trash ? trashButton(...row.trash.split(':')) : ''}</div></article>`;
}

async function admListData(params, view) {
  const query = new URLSearchParams(params);
  query.delete('view');
  query.set('section', view);
  admData = { view, ...await request('/api/admin/list?' + query) };
  return admData;
}

async function admList(params, view) {
  if (!admViews[view]) return empty('ไม่พบหน้านี้');
  await admListData(params, view);
  const filters = admData.filters.map((filter) => `<div class="formgroup"><label for="adm-f-${filter.key}">${esc(filter.label)}</label>
    <select id="adm-f-${filter.key}" data-filter="${filter.key}">${options(filter.options.map((item) => [item.value, item.label]), params.get(filter.key) || '', 'ทั้งหมด')}</select></div>`).join('');
  const bulk = admData.bulk.length ? `<div class="adm-bulk row-actions"><span class="field-hint">ทำกับรายการที่ติ๊กเลือก:</span>
    ${admData.bulk.map((name) => admButton('bulk', admRowActions[name] + 'ที่เลือก', `data-name="${name}"`)).join('')}</div>` : '';
  const exportButton = isAdminRole() && admExportable.includes(view) ? admButton('export', 'ส่งออก CSV', `data-section="${view}"`) : '';
  const filtered = [...params.keys()].some((key) => key !== 'view');
  return admResultBox(view) + `<form class="adm-filters" data-adm-form="filter" role="search">
    <div class="formgroup"><label for="adm-list-q">ค้นหา</label><input id="adm-list-q" name="q" type="search" maxlength="120" value="${esc(params.get('q') || '')}"></div>
    ${filters}<button type="submit" class="btn secondary">ค้นหา</button>
    ${filtered ? textLink(admLink(view), 'ล้างตัวกรอง') : ''}</form>` +
    panel(`${admViews[view][0]} · ${admData.total} รายการ`, bulk + (admData.rows.map((row) => admRow(row, admData.bulk.length)).join('') || empty(filtered ? 'ไม่พบรายการที่ตรงกับตัวกรอง' : 'ยังไม่มีรายการ')),
      `<div class="row-actions">${admHead[view]?.() ?? ''}${exportButton}</div>`, admViews[view][1]);
}

async function admAuditData(params) {
  const query = new URLSearchParams(params);
  query.delete('view');
  query.delete('tab');
  return request('/api/admin/audit?' + query);
}

async function admAudit(params) {
  const inLogs = params.get('view') === 'logs';
  const data = await admAuditData(params);
  const pick = (key, label, list) => `<div class="formgroup"><label for="adm-a-${key}">${label}</label><select id="adm-a-${key}" data-filter="${key}">
    <option value="">ทั้งหมด</option>${list.map(([value, text]) => `<option value="${esc(value)}"${params.get(key) === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></div>`;
  const date = (key, label) => `<div class="formgroup"><label for="adm-a-${key}">${label}</label>
    <input id="adm-a-${key}" type="date" data-filter="${key}" value="${esc(params.get(key) || '')}"></div>`;
  const page = (number, label) => textLink(link('admin', { ...Object.fromEntries(params), page: number }), label);
  const rows = data.items.map((item) => `<article class="compact-item"><div class="itemtop"><h3>${esc(item.action)} · ${esc(item.target)}</h3>
    <div class="badges">${pill(item.module_name)}${item.as_admin ? pill('ในนามผู้ดูแล', 'blue') : ''}</div></div>
    <p>${esc(item.actor)} · ${esc(timeLabel(item.at))}</p>
    ${item.reason ? `<p>เหตุผล: ${esc(item.reason)}</p>` : ''}
    ${item.before ? `<p class="adm-value">ก่อน: ${esc(item.before)}</p>` : ''}${item.after ? `<p class="adm-value">หลัง: ${esc(item.after)}</p>` : ''}
    ${item.href ? `<div class="row-actions"><a class="btn secondary" href="${esc(item.href)}">เปิดรายการ</a></div>` : ''}</article>`).join('');
  return `<div class="adm-filters">${pick('person', 'คน', data.people.map((row) => [row.id, row.display_name]))}
    ${pick('module', 'โมดูล', data.modules.map((row) => [row.value, row.label]))}${date('from', 'ตั้งแต่')}${date('to', 'ถึง')}
    ${[...params.keys()].some((key) => !['view', 'tab'].includes(key)) ?
      textLink(inLogs ? admLink('logs', { tab: 'history' }) : admLink('audit'), 'ล้างตัวกรอง') : ''}</div>` +
    panel('รายการล่าสุดก่อน', rows || empty('ไม่พบประวัติในช่วงที่เลือก'), '', 'info') +
    `<div class="row-actions">${data.page > 1 ? page(data.page - 1, 'หน้าก่อนหน้า') : ''}${data.has_more ? page(data.page + 1, 'หน้าถัดไป') : ''}</div>`;
}

async function admSystem() {
  const data = await request('/api/admin/status');
  return panel('ผลตรวจ', admStatusRows(data.items), action('render', 'ตรวจอีกครั้ง'), 'status-success') +
    panel('รุ่นและสภาพแวดล้อม', `<div class="section-body"><p>รุ่นแอป <b>${esc(data.version)}</b></p><p>Environment <b>${esc(data.environment)}</b></p>
      <p>Secret, Microsoft Entra, DNS และฐานข้อมูล Azure ดูแลโดย DevSecOps หน้านี้บอกเพียงว่าตั้งค่าแล้วหรือยัง ไม่แสดงค่า</p>
      <p>ช่องทางประสานงาน: <b>${esc(data.contact || 'ยังไม่ได้ตั้ง BAAI_SUPPORT_CONTACT')}</b></p>
      <p>งานฐานข้อมูล สำรอง และกู้คืนทั้งระบบ ให้ทำตามขั้นตอนของ DevSecOps</p></div>`, '', 'info');
}

async function admTeam(params) {
  const shared = state.preferences.team;
  const muted = shared.notification_defaults?.value.muted ?? [];
  const help = shared.help?.value ?? {};
  const who = params.get('score') || '';
  const board = who ? await request('/api/leaderboard?' + new URLSearchParams({ period: 'month', source: who })) : null;
  const sources = board ? (board.sources?.map((item) => `<li>${textLink(link(item.page, { id: item.id }), item.title)} · ${esc(item.kind)} · ${item.points} คะแนน</li>`).join('') ||
    '<li>ยังไม่มีรายการที่นับคะแนนในรอบนี้</li>') : '';
  return panel('สมาชิก ไซต์ และรอบรายงาน', `<div class="section-body"><div class="row-actions">${buttonLink(link('overview', { settings: 1 }), 'เปิดหน้าตั้งค่าทีม')}</div></div>`, '', 'team') +
    panel('ค่าเริ่มต้นการแจ้งเตือนของทีม', `<form class="section-body" data-adm-form="notices">
      <p class="field-hint">ใช้กับคนที่ยังไม่ได้เลือกเอง การตั้งค่าส่วนตัวของสมาชิกไม่เปลี่ยน</p>
      ${admNoticeTypes.map(([key, label]) => toggle(key, 'แจ้งเตือนเมื่อ' + label, !muted.includes(key))).join('')}
      <button type="submit" class="btn primary">บันทึกค่าเริ่มต้น</button></form>`, '', 'status-pending') +
    panel('ข้อความช่วยเหลือในหน้า “วิธีใช้”', `<form class="section-body" data-adm-form="help">
      ${area('intro', 'ข้อความแนะนำของทีม', help.intro, false)}${field('contact', 'ผู้ที่ถามได้', help.contact, { required: false, max: 200 })}
      <div class="row-actions"><button type="button" class="btn secondary" data-adm="help-preview">ดูตัวอย่าง</button>
      <button type="submit" class="btn primary" data-help-publish disabled>เผยแพร่</button></div>
      <div data-help-example aria-live="polite"></div></form>`, '', 'info') +
    panel('เทมเพลตโพสต์ แท็กแนะนำ และมุมมองทีม', `<div class="section-body"><p>แก้จากหน้าต้นทางด้วยปุ่ม “ปรับมุมมอง” ซึ่งแสดงตัวอย่างก่อนใช้</p>
      <div class="row-actions">${buttonLink(link('knowledge'), 'คลังความรู้')}${buttonLink(link('overview'), 'หน้าแรก')}${buttonLink(link('leaderboard'), 'กติกาคะแนนและรอบ')}</div></div>`, '', 'document') +
    panel('ที่มาของคะแนนเดือนนี้', `<div class="section-body"><div class="formgroup"><label for="adm-score">สมาชิก</label><select id="adm-score" data-filter="score">
      <option value="">เลือกสมาชิก</option>${state.members.map((member) => `<option value="${esc(member.id)}"${member.id === who ? ' selected' : ''}>${esc(member.display_name)}</option>`).join('')}</select></div>
      ${board ? `<p class="field-hint">${esc(board.start)} ถึง ${esc(board.end)}</p><ul>${sources}</ul>` : ''}</div>`, '', 'status-success');
}

// Shown on the help page once an admin publishes it.
function teamHelpPanel() {
  const help = state.preferences?.team.help?.value;
  return help?.intro || help?.contact ? panel('ข้อความจากทีม', `<div class="section-body">${help.intro ? `<p class="evidence">${esc(help.intro)}</p>` : ''}
    ${help.contact ? `<p>ถามได้ที่ ${esc(help.contact)}</p>` : ''}</div>`, '', 'info') : '';
}

function admDialog(name, ids, titles) {
  const owner = admNeedsOwner.includes(name);
  const members = (admData?.members ?? []).filter((member) => !(name.startsWith('member.') && ids.includes(member.id)));
  const row = admData?.rows.find((item) => item.id === ids[0]);
  const fields = (name === 'member.role' ? select('role', 'บทบาทใหม่', '', Object.entries(labels.role), { placeholder: 'เลือกบทบาท' }) : '') +
    (owner ? select('transfer_to', name.startsWith('member.') ? 'ย้ายงานให้' : 'ผู้รับผิดชอบใหม่', '', members.map((member) => [member.id, member.display_name]),
      { placeholder: 'เลือกสมาชิก', required: name !== 'member.deactivate' }) : '') +
    (name === 'site.customer' ? field('customer_name', 'ชื่อลูกค้าใหม่', '', { max: 150 }) + field('customer_code', 'รหัสลูกค้า', '', { required: false, max: 50 }) : '') +
    (name === 'knowledge.classify' ? field('tags', 'แท็ก (คั่นด้วยจุลภาค)', row?.data.tags, { max: 400 }) +
      select('source', 'ที่มา', row?.data.source, [['ctc', 'CTC'], ['ndp', 'NDP']], { placeholder: 'ไม่ระบุ', required: false }) : '') +
    area('reason', 'เหตุผล (บันทึกในประวัติ)', '', false);
  formDialog(admRowActions[name], titles.length > 3 ? `${titles.length} รายการ` : titles.join(', '),
    fields + '<div class="adm-impact" data-impact aria-live="polite"></div>', '/api/admin/action', 'admin-action',
    { submit: '<button type="submit" class="btn primary">ดูผลกระทบ</button>' });
  const form = modal.querySelector('form');
  // "ids" would collide with nothing in the form, so they travel on the element.
  form.dataset.command = name;
  form.dataset.targets = JSON.stringify(ids);
  form.dataset.titles = JSON.stringify(titles);
}

function admExportDialog(section) {
  const query = new URLSearchParams(route().params);
  query.delete('view');
  formDialog('ส่งออก CSV', admViews[section][0] + ' ตามตัวกรองที่เลือกอยู่', '<div class="adm-impact" data-impact aria-live="polite">กำลังนับ…</div>',
    '/api/admin/export', 'admin-export', { submit: '<button type="submit" class="btn primary" disabled>ดาวน์โหลด</button>', requiredNote: 'ไฟล์มีเฉพาะคอลัมน์ที่แสดง' });
  const form = modal.querySelector('form');
  form.dataset.section = section;
  form.dataset.query = query.toString();
  void request('/api/admin/export', { section, query: query.toString(), preview: true }).then((scope) => {
    form.querySelector('[data-impact]').innerHTML = `<p><b>${scope.count} รายการ</b></p><p>คอลัมน์: ${esc(scope.columns.join(', '))}</p>`;
    form.querySelector('[type="submit"]').disabled = false;
  }).catch((error) => { form.querySelector('[data-impact]').textContent = error.message; });
}

// Called by the dialog's own submit handler. First press shows the effect; the second applies it.
async function admSubmit(form) {
  const submit = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.formerror');
  const impact = form.querySelector('[data-impact]');
  errorBox.hidden = true;
  submit.disabled = true;
  try {
    if (form.dataset.kind === 'admin-export') {
      const file = await request('/api/admin/export', { section: form.dataset.section, query: form.dataset.query });
      const anchor = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([file.csv], { type: 'text/csv;charset=utf-8' })), download: file.filename });
      anchor.click();
      URL.revokeObjectURL(anchor.href);
      draftChanged = false;
      modal.close();
      showNotice(`ส่งออก ${file.count} รายการแล้ว`);
      return;
    }
    const name = form.dataset.command;
    const body = { ...Object.fromEntries(new FormData(form)), action: name, ids: JSON.parse(form.dataset.targets) };
    if (!form.dataset.expected) {
      const edits = form.dataset.edits;
      const plan = await request('/api/admin/action', { ...body, preview: true });
      // Answers changed while this was on its way: it no longer describes them.
      if (form.dataset.edits !== edits) return;
      impact.innerHTML = `<h3>จะเปลี่ยน ${plan.count} รายการ</h3><ul>${plan.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
        ${plan.needs_reason ? '<p class="field-hint">คำสั่งนี้ต้องกรอกเหตุผล</p>' : ''}`;
      impact.scrollIntoView({ block: 'nearest' });
      if (!plan.blocked && plan.count) {
        form.dataset.expected = plan.expected;
        submit.textContent = 'ยืนยัน';
      }
      return;
    }
    const saved = await request('/api/admin/action', { ...body, expected: form.dataset.expected });
    const titles = JSON.parse(form.dataset.titles);
    admResult = { view: admData.view, changed: saved.changed, label: admRowActions[name],
      rows: JSON.parse(form.dataset.targets).map((id, index) => ({ title: titles[index], href: admData.rows.find((row) => row.id === id)?.href })) };
    draftChanged = false;
    modal.close();
    await refresh(true);
    showNotice('บันทึกสำเร็จ · ' + admRowActions[name]);
  } catch (error) {
    // Something changed since the preview: show the effect again before confirming.
    if (error.status === 409) {
      delete form.dataset.expected;
      submit.textContent = 'ดูผลกระทบ';
    }
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    errorBox.focus();
  } finally {
    submit.disabled = false;
  }
}

// Editing reuses the forms the team settings page already has.
async function admEdit(name, id) {
  try {
    if (name === 'member.edit' || name === 'site.assign') config = await request('/api/settings');
    if (name === 'member.edit') memberForm(config.members.find((member) => member.id === id), true);
    else if (name === 'site.assign') assignmentForm(state.sites.find((site) => site.id === id));
    else if (name === 'site.edit') siteForm(state.sites.find((site) => site.id === id), true);
    else if (name === 'period.edit') periodForm(state.periods.find((period) => period.id === id));
    else if (name === 'skill.edit') demandForm(await request('/api/skills/' + encodeURIComponent(id)));
  } catch (error) {
    showNotice(error.message, true);
  }
}

const admEdits = ['member.edit', 'site.edit', 'site.assign', 'period.edit', 'skill.edit'];

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-adm]');
  if (!button) return;
  const { adm, name, id, section } = button.dataset;
  const titleOf = (target) => admData.rows.find((row) => row.id === target)?.title ?? target;
  if (adm === 'act' && admEdits.includes(name)) void admEdit(name, id);
  else if (adm === 'act') admDialog(name, [id], [titleOf(id)]);
  else if (adm === 'bulk') {
    const ids = [...app.querySelectorAll('[data-adm-pick]:checked')].map((box) => box.value);
    if (!ids.length) showNotice('ติ๊กเลือกรายการก่อน', true);
    else admDialog(name, ids, ids.map(titleOf));
  } else if (adm === 'export') admExportDialog(section);
  else if (adm === 'help-preview') {
    const form = button.closest('form');
    form.querySelector('[data-help-example]').innerHTML = `<div class="latest-version"><p><b>ตัวอย่าง</b></p>
      <p class="evidence">${esc(form.elements.intro.value || 'ไม่มีข้อความแนะนำ')}</p><p>${esc(form.elements.contact.value)}</p></div>`;
    form.querySelector('[data-help-publish]').disabled = false;
  }
});

app.addEventListener('input', (event) => {
  const form = event.target.closest('[data-adm-form="help"]');
  if (form) form.querySelector('[data-help-publish]').disabled = true;
});

// Any change to the answers means the shown effect is out of date.
modal.addEventListener('input', (event) => {
  const form = event.target.closest('form[data-kind="admin-action"]');
  if (!form) return;
  form.dataset.edits = Number(form.dataset.edits ?? 0) + 1;
  if (!form.dataset.expected) return;
  delete form.dataset.expected;
  form.querySelector('[type="submit"]').textContent = 'ดูผลกระทบ';
  form.querySelector('[data-impact]').replaceChildren();
});

app.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-adm-form]');
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.admForm;
  if (kind === 'search' || kind === 'filter') {
    const params = route().params;
    const key = kind === 'search' ? 'search' : 'q';
    const value = new FormData(form).get(key).trim();
    if (value) params.set(key, value);
    else params.delete(key);
    const next = link('admin', params);
    if (location.hash === next) render();
    else location.hash = next;
    return;
  }
  const key = kind === 'help' ? 'help' : 'notification_defaults';
  const value = kind === 'help' ? Object.fromEntries(new FormData(form)) :
    { muted: admNoticeTypes.map(([type]) => type).filter((type) => !form.elements[type].checked) };
  try {
    await request('/api/team-settings', { key, value, version: state.preferences.team[key]?.updated_at ?? null });
    await refresh(true);
    showNotice('บันทึกการตั้งค่าทีมแล้ว');
  } catch (error) {
    showNotice(error.message, true);
  }
});
