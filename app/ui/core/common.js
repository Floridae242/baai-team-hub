// Admin and team lead manage content alike; people and system settings stay with the admin.
const isManager = () => ['admin', 'lead'].includes(state.user.role);
// Pages React draws from the team state, filled in by each page's file (read by ui/core/react-sections.js).
const statePages = {};
const isAdminRole = () => state.user.role === 'admin';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const brandIcon = '<img class="app-icon" src="/assets/baai/pixel/brand/app-icon.png" width="40" height="40" alt="">';
const icon = (name) => `<img class="baai-icon" src="/assets/baai/pixel/icons/${name}.webp" width="24" height="24" alt="">`;
const mascot = (name, eager = false) => `<img class="baai-mascot" src="/assets/baai/pixel/mascot/bee-${name}.webp"
  width="256" height="256" alt="" decoding="async"${eager ? '' : ' loading="lazy"'}>`;

const twilightScene = (className) => `<img class="${className}" src="/assets/baai/pixel/artwork/bee-twilight-office.webp"
  width="1440" height="960" alt="" decoding="async" fetchpriority="low">`;
const beeIllustration = (name) => `<img class="baai-mascot" src="/assets/baai/pixel/illustrations/bee-${name}.webp"
  width="192" height="192" alt="" decoding="async">`;
const savedMascot = () => `<picture>
  <source type="image/apng" media="(prefers-reduced-motion: no-preference)" srcset="/assets/baai/pixel/animations/bee-success.apng">
  ${mascot('success', true)}</picture>`;

// Order is the menu order. The first `primaryPages` stay in the phone's bottom bar; the rest open from "เพิ่มเติม".
// Every page keeps its id and address; `navGroups` only decides which heading it sits under.
const pages = [
  ['overview', 'dashboard', 'ภาพรวม'],
  ['knowledge', 'document', 'คลังความรู้'],
  ['aar', 'reporting-period', 'AAR'],
  ['my-knowledge', 'profile', 'รายการของฉัน'],
  ['ctc', 'site', 'อัปเดตไซต์ CTC'],
  ['ndp', 'idea', 'ข้อเสนอ NDP'],
  ['calendar', 'reporting-period', 'ปฏิทินงาน'],
  ['community', 'discussion', 'ชุมชน'],
  ['skills', 'skill-demand', 'ทักษะที่ทีมต้องการ'],
  ['learning', 'team', 'การแชร์และการเรียนรู้'],
  ['help', 'team', 'หาคนช่วย'],
  ['leaderboard', 'status-success', 'อันดับการแบ่งปัน'],
  ['profile', 'profile', 'โปรไฟล์ของฉัน'],
  ['guide', 'info', 'วิธีใช้'],
  ['trash', 'document', 'ถังขยะ'],
];
const navGroups = {
  knowledge: 'ความรู้และบทเรียน', aar: 'ความรู้และบทเรียน', 'my-knowledge': 'ความรู้และบทเรียน',
  ctc: 'งานกับลูกค้า', ndp: 'งานกับลูกค้า', calendar: 'งานกับลูกค้า',
  community: 'ทีมและทักษะ', skills: 'ทีมและทักษะ', learning: 'ทีมและทักษะ', help: 'ทีมและทักษะ', leaderboard: 'ทีมและทักษะ',
  profile: 'ของฉันและระบบ', guide: 'ของฉันและระบบ', trash: 'ของฉันและระบบ',
};
// Reached from a button rather than the menu.
const quietPages = [['notifications', 'status-pending', 'การแจ้งเตือน'], ['members', 'team', 'สมาชิกและพอร์ต'], ['report', 'info', 'แจ้งปัญหา'], ['admin', 'dashboard', 'Admin Center'], ['aar-round', 'reporting-period', 'รอบ AAR']];
const allPages = [...pages, ...quietPages];
const labels = {
  reports: { submitted: ['ส่งแล้ว', 'green'], pending: ['ยังไม่ส่ง', 'orange'], overdue: ['เลยกำหนด', 'red'], waived: ['ยกเว้น', 'blue'] },
  work: { ontrack: ['ตามแผน', 'green'], risk: ['มีความเสี่ยง', 'orange'], blocked: ['ติดปัญหา', 'red'] },
  priority: { high: ['สูง', 'red'], medium: ['กลาง', 'orange'], low: ['ต่ำ', 'blue'] },
  type: { skill: 'ทักษะ', technology: 'เทคโนโลยี' },
  cadence: { weekly: 'รายสัปดาห์', biweekly: 'ทุก 2 สัปดาห์', monthly: 'รายเดือน', custom: 'กำหนดเอง' },
  role: { member: 'สมาชิก', lead: 'หัวหน้าทีม', admin: 'ผู้ดูแล' },
};
const rubric = [
  'ยังไม่มีประสบการณ์',
  'เข้าใจพื้นฐาน',
  'ทำได้เมื่อมีคนแนะนำ',
  'ทำงานมาตรฐานได้เอง',
  'แก้ปัญหาซับซ้อนได้',
  'วางแนวทาง ตรวจงาน และสอนคนอื่นได้',
];

const shortDate = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric',
});
const localTime = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const personHref = (id) => link('learning', id === state.user.id ? {} : { member: id });
function personLink(id, name) {
  const member = state.members.find((item) => item.id === id);
  return member?.portfolio_open ? `<a class="textbtn" href="${esc(personHref(id))}">${esc(name)}</a>` : esc(name);
}
const dateLabel = (value) => value ? shortDate.format(new Date(value)) : '';
const timeLabel = (value) => value ? localTime.format(new Date(value)) : '';
const range = (item) => `${dateLabel(item.starts_on)} – ${dateLabel(item.ends_on)}`;
const localInput = (value) => value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : '';
const link = (page, params = {}) => {
  const query = new URLSearchParams(params).toString();
  return `#${page}${query ? '?' + query : ''}`;
};

const statusIcons = {
  submitted: 'status-success', pending: 'status-pending', overdue: 'status-warning', waived: 'document',
  ontrack: 'status-success', risk: 'status-warning', blocked: 'status-blocked',
};
const pill = (label, color = '', symbol = '') =>
  `<span class="pill ${color}">${symbol ? icon(symbol) : ''}${esc(label)}</span>`;
const badge = (group, key) => pill(...labels[group][key], statusIcons[key]);

const actionIcons = {
  proposal: ['add', 'edit'], demand: ['add', 'edit'], site: ['add', 'edit'], member: ['add', 'edit'],
  topic: ['add'], reply: ['discussion'], period: ['add', 'edit'], update: ['edit'], assessment: ['self-assessment'], learning: ['add', 'edit'], assign: ['team'], 'comment-edit': ['edit'],
  'knowledge-write': ['add'], 'work-knowledge-write': ['add'], 'knowledge-edit': ['edit'],
  retry: ['refresh'], render: ['refresh'],
};

function action(name, title, id = '', kind = 'secondary') {
  const [primary, edit] = actionIcons[name] || [];
  const symbol = id && edit ? edit : primary;
  return `<button type="button" class="btn ${kind}" data-action="${name}" data-id="${esc(id)}">
    ${symbol ? icon(symbol) : ''}${esc(title)}</button>`;
}
const textLink = (url, label, keepSearch = false) =>
  `<a class="textbtn" href="${esc(url)}"${keepSearch ? ' data-keep-search' : ''}>${esc(label)}</a>`;
const buttonLink = (url, label, kind = 'secondary', symbol = '') =>
  `<a class="btn ${kind}" href="${esc(url)}">${symbol ? icon(symbol) : ''}${esc(label)}</a>`;
const heading = (title, description, right = '', art = '', scene = '') =>
  `<header class="heading${art ? ' illustrated-heading' : ''}${scene ? ' scene-heading scene-' + scene : ''}">
    <div class="heading-copy"><h1 tabindex="-1">${esc(title)}</h1><p class="sub">${esc(description)}</p></div>
    ${art ? `<span class="heading-art">${mascot(art, true)}</span>` : ''}
    ${right ? `<div class="heading-action">${right}</div>` : ''}
  </header>`;

function panel(title, body, right = '', symbol = '') {
  return `<section class="panel"><header class="panelhead"><h2>${symbol ? icon(symbol) : ''}${esc(title)}</h2>${right}</header>${body}</section>`;
}

function empty(message, illustrated = false) {
  return `<div class="empty">${illustrated ? mascot('empty') : icon('document')}<p>${esc(message)}</p></div>`;
}

function description(title, text) {
  if (!text) return '';
  return `<div><dt>${esc(title)}</dt><dd>${esc(text)}</dd></div>`;
}

function periodContext(item) {
  return `<dl class="metadata">${description('ช่วงที่รายงาน', range(item))}
    ${description('กำหนดส่ง (เวลาไทย)', timeLabel(item.due_at))}
    ${description('ส่งจริง', timeLabel(item.submitted_at) || 'ยังไม่มีรายงาน')}
    ${description('แก้ไขล่าสุด', item.updated_at !== item.submitted_at ? timeLabel(item.updated_at) : '')}</dl>`;
}

function options(values, selected, placeholder = '') {
  return (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') +
    values.map(([value, label]) =>
      `<option value="${esc(value)}"${String(value) === String(selected) ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

const siteOptions = (sites) => sites.map((site) => [site.id, `${site.site_code} · ${site.name}`]);

function filterLinks(page, params, entries, label) {
  const active = params.get('view') || '';
  return `<nav class="filter-links" aria-label="${esc(label)}">${icon('filter')}${entries.map(([value, title]) => {
    const next = new URLSearchParams(params);
    next.delete('id');
    if (value) next.set('view', value);
    else next.delete('view');
    return `<a href="${esc(link(page, next))}" data-keep-search${active === value ? ' aria-current="true"' : ''}>${esc(title)}</a>`;
  }).join('')}</nav>`;
}

function searchBox(label, placeholder, value) {
  return `<div class="search-control"><label for="find-record">${esc(label)}</label>
    <div class="search-input">${icon('search')}<input id="find-record" type="search" data-search-input autocomplete="off"
      placeholder="${esc(placeholder)}" maxlength="120" value="${esc(value)}" aria-controls="search-results">
    <button type="button" data-action="clear-search" aria-label="ล้างคำค้น" hidden>${icon('close')}</button></div></div>`;
}

function searchableRows(items, row, noItems) {
  return `<div id="search-results">
    <p class="result-count" data-result-count role="status">${items.length} รายการ</p>
    ${items.length ? items.map(row).join('') : empty(noItems, true)}
    ${items.length ? '<div data-no-match hidden>' + empty('ไม่พบรายการที่ตรงกับคำค้น', true) +
      '<div class="empty-action">' + action('clear-search', 'ล้างคำค้น') + '</div></div>' : ''}
  </div>`;
}

const searchTerms = (...values) => esc(values.filter(Boolean).join(' '));
