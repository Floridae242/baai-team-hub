// CTC rounds grouped by status, with completion counted by the Thai month of the deadline.
const roundGroups = ['overdue', 'pending', 'submitted', 'waived'];
const dueMonth = (item) => bangkokDay(item.due_at).slice(0, 7);

function dueMonthSelect(value) {
  const months = [...new Set([today().slice(0, 7), ...state.periods.map(dueMonth)])].sort().reverse();
  return `<div class="select-control"><label for="select-due">เดือนที่กำหนดส่ง</label>
    <select id="select-due" data-filter="due">${options(months.map((month) => [month, monthTitle(month)]), value, 'ทุกเดือน')}</select></div>`;
}

function roundSummary(month, siteId) {
  const active = new Set(state.sites.filter((site) => site.active).map((site) => site.id));
  const inScope = state.periods.filter((item) => active.has(item.site_id) && (!siteId || item.site_id === siteId));
  const required = inScope.filter((item) => dueMonth(item) === month && item.report_status !== 'waived');
  const sent = required.filter((item) => item.report_status === 'submitted');
  const sites = [...new Set(required.map((item) => item.site_id))];
  const complete = sites.filter((id) => required.every((item) => item.site_id !== id || item.report_status === 'submitted'));
  const older = inScope.filter((item) => item.report_status === 'overdue' && dueMonth(item) < month).length;
  return `<p class="round-summary"><strong>${esc(monthTitle(month))}</strong>
    ${required.length ? `ส่งแล้ว ${sent.length} จาก ${required.length} รอบ · ครบ ${complete.length} จาก ${sites.length} ไซต์` : 'ไม่มีรอบที่กำหนดส่ง'}
    ${older ? ` · <span class="late">ค้างจากเดือนก่อน ${older} รอบ</span>` : ''}
    · ${textLink(link('ctc', { tab: 'history' }), 'ดูตารางตามรอบ')}</p>`;
}

function roundList(periods, row, noItems) {
  return `<div id="search-results"><p class="result-count" data-result-count role="status">${periods.length} รายการ</p>
    ${roundGroups.map((status) => {
      const items = periods.filter((item) => item.report_status === status);
      return items.length ? `<div class="round-group round-${status}"><h3>${badge('reports', status)} ${items.length} รอบ</h3>
        ${items.map(row).join('')}</div>` : '';
    }).join('') || empty(noItems, true)}
    ${periods.length ? '<div data-no-match hidden>' + empty('ไม่พบรายการที่ตรงกับคำค้น', true) +
      '<div class="empty-action">' + action('clear-search', 'ล้างคำค้น') + '</div></div>' : ''}</div>`;
}

function sitesWithoutRound(siteId) {
  const sites = state.sites.filter((site) => site.active && (!siteId || site.id === siteId) &&
    !state.periods.some((item) => item.site_id === site.id));
  if (!sites.length) return '';
  return `<div class="no-round"><h3>ยังไม่กำหนดวัน · ${sites.length} ไซต์</h3><ul>${sites.map((site) => `<li>
    ${textLink(link('ctc', { site: site.id }), `${site.site_code} · ${site.name}`)} ${labels.cadence[site.cadence]} · ยังไม่มีรอบ</li>`).join('')}</ul></div>`;
}
