// CTC rounds by site and month, the NDP board, and community answer filters.
const dataCell = (label, body) => `<td data-label="${esc(label)}">${body}</td>`;

function ctcHistory(params) {
  const current = today().slice(0, 7);
  const to = validMonth(params.get('to')) || current;
  const asked = validMonth(params.get('from')) || addMonths(to, -3);
  // At most six columns keeps the table readable.
  const from = asked > to ? to : asked < addMonths(to, -5) ? addMonths(to, -5) : asked;
  const months = [];
  for (let month = from; month <= to; month = addMonths(month, 1)) months.push(month);
  const owner = params.get('owner') || '';
  const attention = params.get('attention') === '1';
  const needs = (item) => ['overdue', 'pending'].includes(item.report_status);
  const matches = (item) => (!owner || (owner === 'mine' ? item.assigned : item.author_id === owner)) && (!attention || needs(item));
  const inRange = state.periods.filter((item) => dueMonth(item) >= from && dueMonth(item) <= to && matches(item));
  const sites = state.sites.filter((site) => site.active && (!(owner || attention) || inRange.some((item) => item.site_id === site.id)));
  const authors = [...new Map(state.periods.filter((item) => item.author_id).map((item) => [item.author_id, item.author_name]))];
  const known = [...new Set([current, ...state.periods.map(dueMonth)])].sort();
  const choose = (id, title, value, choices, placeholder = '') => `<div class="select-control"><label for="history-${id}">${title}</label>
    <select id="history-${id}" data-filter="${id}">${options(choices, value, placeholder)}</select></div>`;
  const monthChoices = (value) => [...new Set([...known, value])].sort().map((month) => [month, monthTitle(month)]);
  const next = new URLSearchParams(params);
  if (attention) next.delete('attention');
  else next.set('attention', '1');
  const round = (item) => `<a class="round-chip" href="${esc(link('ctc', { site: item.site_id, id: item.id }))}">
    ${badge('reports', item.report_status)} <span>ส่งภายใน ${esc(longDay(bangkokDay(item.due_at)))}</span></a>`;
  return `<div class="page-tools"><div class="cal-filters">${choose('from', 'ตั้งแต่เดือน', from, monthChoices(from))}
      ${choose('to', 'ถึงเดือน', to, monthChoices(to))}
      ${choose('owner', 'ผู้รับผิดชอบ', owner, [['mine', 'ไซต์ที่ฉันดูแล'], ...authors.map(([id, name]) => [id, 'ผู้ส่ง: ' + name])], 'ทุกคน')}</div>
    <nav class="filter-links" aria-label="รายการที่ต้องติดตาม"><a href="${esc(link('ctc', next))}"${attention ? ' aria-current="true"' : ''}>เฉพาะที่ยังไม่ส่ง</a></nav></div>` +
    panel('ตารางอัปเดตไซต์ตามรอบ', sites.length ? `<p class="section-body sub">คอลัมน์คือเดือนของวันกำหนดส่ง</p>
      <div class="matrixwrap" tabindex="0" role="region" aria-label="ตารางอัปเดตไซต์ตามรอบ"><table class="stack history">
      <thead><tr><th scope="col">ไซต์</th>${months.map((month) => `<th scope="col">${esc(monthTitle(month))}</th>`).join('')}</tr></thead>
      <tbody>${sites.map((site) => `<tr><th scope="row">${textLink(link('ctc', { site: site.id }), `${site.site_code} · ${site.name}`)}
        <br><span class="sub">${labels.cadence[site.cadence]}</span></th>${months.map((month) => {
        const rounds = inRange.filter((item) => item.site_id === site.id && dueMonth(item) === month);
        return rounds.length ? dataCell(monthTitle(month), rounds.map(round).join('')) :
          `<td class="no-data" data-label="${esc(monthTitle(month))}"><span class="sub">${owner || attention ? 'ไม่มีรายการตามตัวกรอง' : 'ไม่มีรอบที่กำหนด'}</span></td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>` : empty('ไม่พบไซต์ตามตัวกรองนี้', true) +
      `<div class="empty-action">${buttonLink(link('ctc', { tab: 'history' }), 'ล้างตัวกรอง')}</div>`, textLink(link('ctc'), 'กลับรายการรอบ'), 'site');
}
