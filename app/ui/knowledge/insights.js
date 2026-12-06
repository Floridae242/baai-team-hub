// Topic map, post route, monthly sharing, learning timeline and skill readiness.
const topicCounts = (item) => knowledgeTypeOptions.filter(([type]) => item.by_type[type])
  .map(([type, name]) => `${name} ${item.by_type[type]}`).join(' · ');

const topicMapShell = () => `<details class="topic-map"><summary>สำรวจตามหัวข้อ</summary>
  <div id="topic-map" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดหัวข้อ…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div></details>`;

function topicMap({ topics }) {
  if (!topics.length) return empty('ยังไม่มีแท็กจากโพสต์ที่เผยแพร่');
  return `<ul class="topic-list">${topics.map((item) => `<li><a href="${esc(link('knowledge', { tag: item.tag }))}">
    <b>${esc(item.tag)}</b> <span>${esc(topicCounts(item))}</span></a></li>`).join('')}</ul>`;
}

// Draft and published are the only steps; archiving ends the route and cannot be undone.
function postRoute(post) {
  const direct = post.published_at && post.published_at === post.created_at;
  const archived = post.status === 'archived';
  const steps = [
    ['ฉบับร่าง', post.status === 'draft' ? 'current' : 'done', direct ? 'เผยแพร่ตั้งแต่บันทึกครั้งแรก' : `สร้าง ${timeLabel(post.created_at)} · ${post.author_name}`],
    ['เผยแพร่', post.status === 'published' ? 'current' : post.published_at ? 'done' : 'next',
      post.published_at ? `เผยแพร่ ${timeLabel(post.published_at)} · ${post.author_name}` :
        post.author_id === state.user.id ? 'ขั้นถัดไป: แก้ไขโพสต์แล้วเลือกเผยแพร่' : 'รอผู้แชร์เผยแพร่'],
    ...(archived ? [['จัดเก็บแล้ว', 'current', `${timeLabel(post.updated_at)}${post.archive_reason ? ' · ' + post.archive_reason : ''}`]] : []),
  ];
  const words = { done: ['ผ่านแล้ว', 'status-success'], current: ['ขั้นปัจจุบัน', 'status-pending'], next: ['ยังไม่ถึง', 'document'] };
  return `<ol class="route-map" aria-label="เส้นทางการเผยแพร่">${steps.map(([title, key, detail]) => `<li class="route-${key}"${key === 'current' ? ' aria-current="step"' : ''}>
    <details${key === 'current' ? ' open' : ''}><summary>${icon(words[key][1])}<b>${title}</b> <span>${words[key][0]}</span></summary>
    <p>${esc(detail)}</p></details></li>`).join('')}</ol>`;
}

function pageTabs(page, params, tabs, label) {
  const active = params.get('tab') || '';
  return `<nav class="filter-links page-tabs" aria-label="${label}">${tabs.map(([key, title]) =>
    `<a href="${esc(link(page, key ? { tab: key } : {}))}"${key === active ? ' aria-current="true"' : ''}>${title}</a>`).join('')}</nav>`;
}

function monthlySharing(data) {
  const peak = Math.max(1, ...data.months.flatMap((item) => knowledgeTypeOptions.map(([type]) => item.by_type[type])));
  const cell = (item, type, name) => {
    const total = item.by_type[type];
    const label = `${monthTitle(item.month)} ${name} ${total} โพสต์`;
    return total ? `<a href="${esc(link('knowledge', { month: item.month, type }))}" aria-label="${esc(label)}">
      <progress max="${peak}" value="${total}"></progress><b>${total}</b></a>` : '<span class="sub">0</span>';
  };
  return `<p class="sub">นับโพสต์ที่ยังเผยแพร่อยู่ ตามเดือนที่เผยแพร่ (เวลาไทย) ${esc(monthTitle(data.from))} – ${esc(monthTitle(data.to))}
      เป็นปริมาณการแชร์ ไม่ใช่การนำไปใช้ซ้ำ</p>
    <div class="matrixwrap" tabindex="0" role="region" aria-label="ตารางการแชร์รายเดือน"><table class="stack monthly">
      <thead><tr><th scope="col">เดือน</th>${knowledgeTypeOptions.map(([, name]) => `<th scope="col">${name}</th>`).join('')}<th scope="col">รวม</th></tr></thead>
      <tbody>${data.months.map((item) => `<tr${item.total ? '' : ' class="no-data"'}><th scope="row">${esc(monthTitle(item.month))}${item.total ? '' : '<span class="sub"> · ไม่มีข้อมูล</span>'}</th>
        ${knowledgeTypeOptions.map(([type, name]) => `<td data-label="${name}">${cell(item, type, name)}</td>`).join('')}
        <td data-label="รวม"><b>${item.total}</b></td></tr>`).join('')}</tbody></table></div>
    <h3>หัวข้อที่แชร์บ่อยในช่วงนี้</h3><p class="sub">หนึ่งโพสต์มีได้หลายแท็ก จึงนับได้ในหลายหัวข้อ</p>
    ${data.tags.length ? topicMap({ topics: data.tags }) : empty('ยังไม่มีหัวข้อในช่วงนี้')}`;
}

function timeline(data, params) {
  const kind = params.get('kind') || '';
  const tag = params.get('tag') || '';
  const items = [
    ...data.posts.map((post) => ({ date: bangkokDay(post.published_at), kind: post.type, tags: post.tags, title: post.title,
      label: 'แชร์ ' + knowledgeTypeLabel(post.type), url: link('knowledge', { id: post.id }) })),
    ...data.records.map((record) => ({ date: record.completed_on, kind: 'learning', tags: [], title: record.title,
      label: 'บันทึกการเรียนรู้ · บันทึกด้วยตนเอง ยังไม่ยืนยัน', evidence: record.evidence_url, note: record.issuer })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const tags = [...new Set(items.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b, 'th'));
  const shown = items.filter((item) => (!kind || item.kind === kind) && (!tag || item.tags.includes(tag)));
  // Group by month, or by topic when asked; an item with several tags appears under each.
  const byTopic = params.get('group') === 'topic';
  const keysOf = (item) => byTopic ? (item.tags.length ? item.tags : ['ไม่ระบุหัวข้อ']) : [item.date.slice(0, 7)];
  const months = [...new Set(shown.flatMap(keysOf))];
  const choose = (id, title, value, choices, placeholder) => `<div class="select-control"><label for="line-${id}">${title}</label>
    <select id="line-${id}" data-filter="${id}">${options(choices, value, placeholder)}</select></div>`;
  return `<div class="cal-filters">
      ${state.user.role === 'lead' ? choose('member', 'สมาชิก', data.member, state.members.map((member) => [member.id, member.display_name]), '') : ''}
      ${choose('kind', 'กิจกรรม', kind, [...knowledgeTypeOptions, ['learning', 'การเรียนรู้']], 'ทุกกิจกรรม')}
      ${choose('tag', 'หัวข้อ', tag, tags.map((item) => [item, item]), 'ทุกหัวข้อ')}
      ${choose('group', 'จัดกลุ่มตาม', byTopic ? 'topic' : '', [['topic', 'หัวข้อ']], 'เดือน')}</div>
    ${shown.length ? months.map((month) => `<section class="timeline-month"><h3>${esc(byTopic ? month : monthTitle(month))}</h3><ul>${
      shown.filter((item) => keysOf(item).includes(month)).map((item) => `<li><b>${esc(longDay(item.date))}</b>
        <span class="sub">${esc(item.label)}${item.note ? ' · ' + esc(item.note) : ''}</span>
        ${item.url ? textLink(item.url, item.title) : `<span>${esc(item.title)}</span>`}
        ${item.evidence ? `<a class="textbtn" target="_blank" rel="noopener noreferrer" href="${esc(item.evidence)}">เปิดหลักฐาน</a>` : ''}</li>`).join('')
    }</ul></section>`).join('') : empty(items.length ? 'ไม่พบกิจกรรมตามตัวกรองนี้' : 'ยังไม่มีกิจกรรมที่บันทึกไว้', true) +
      (items.length ? `<div class="empty-action">${buttonLink(link('learning', { tab: 'timeline' }), 'ล้างตัวกรอง')}</div>` : '')}`;
}

function skillReadiness(params) {
  const from = validDay(params.get('from')) || today();
  const to = validDay(params.get('to')) || addDays(from, 90);
  const site = params.get('site') || '';
  const rows = state.demands.filter((item) => item.status === 'open' && item.starts_on <= to && item.ends_on >= from &&
    (!site || item.site_id === site)).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const total = state.members.length;
  const spread = (item) => item.levels.some(Boolean) ?
    item.levels.map((count, level) => count ? `ระดับ ${level}: ${count} คน` : '').filter(Boolean).join(' · ') : 'ยังไม่มีการประเมิน';
  const lead = state.user.role === 'lead';
  return `<div class="page-tools"><div class="cal-filters">
      <div class="select-control"><label for="ready-from">ตั้งแต่วันที่</label><input type="date" id="ready-from" data-filter="from" value="${esc(from)}"></div>
      <div class="select-control"><label for="ready-to">ถึงวันที่</label><input type="date" id="ready-to" data-filter="to" value="${esc(to)}"></div>
      <div class="select-control"><label for="ready-site">ไซต์</label><select id="ready-site" data-filter="site">${options(siteOptions(state.sites), site, 'ทุกไซต์')}</select></div>
    </div><p class="sub">ระดับเป็นการประเมินตนเอง · ยังไม่มีข้อมูลความพร้อมลงไซต์ (ระบบไม่เก็บเวลาว่าง) และยังไม่มีเกณฑ์ระดับขั้นต่ำ</p></div>` +
    panel('ความต้องการทักษะในช่วงที่เลือก', rows.length ? `<div class="matrixwrap"><table class="stack"><thead><tr>
      <th scope="col">ทักษะ</th><th scope="col">ช่วงที่ต้องใช้</th><th scope="col">ระดับความต้องการ</th><th scope="col">การตอบ</th>
      ${lead ? '<th scope="col">ระดับที่ประเมินตนเอง</th><th scope="col">ประเมินล่าสุด</th>' : ''}</tr></thead><tbody>${rows.map((item) => `<tr>
      <th scope="row">${textLink(link('skills', { id: item.id }), item.title)}<br><span class="sub">${esc(item.site_name)}</span></th>
      <td data-label="ช่วงที่ต้องใช้">${esc(range(item))}</td><td data-label="ระดับความต้องการ">${badge('priority', item.priority)}</td>
      <td data-label="การตอบ">ตอบแล้ว ${item.answered} จาก ${total} คน<br>ยังไม่ประเมิน ${total - item.answered} คน</td>
      ${lead ? `<td data-label="ระดับที่ประเมินตนเอง">${esc(spread(item))}</td>
        <td data-label="ประเมินล่าสุด">${esc(dateLabel(item.last_assessed_at) || 'ยังไม่มี')}</td>` : ''}</tr>`).join('')}</tbody></table></div>` :
      empty('ไม่มีความต้องการทักษะในช่วงนี้', true) + `<div class="empty-action">${buttonLink(link('skills', { tab: 'ready' }), 'กลับไป 90 วันข้างหน้า')}</div>`, '', 'skill-matrix');
}
