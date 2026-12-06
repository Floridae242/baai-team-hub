// The system stores no proposal status, so the board groups by the one stored field: type.
function proposalBoard(listing) {
  const card = (item) => {
    const context = new URLSearchParams(listing);
    context.set('id', item.id);
    return `<article class="compact-item" data-search-text="${searchTerms(item.title, item.team_use, item.problem, item.author_name, labels.type[item.type])}">
      <h4>${esc(item.title)}</h4><p class="excerpt">${esc(item.problem)}</p>
      <div class="itemfoot"><span>ผู้เสนอ ${esc(item.author_name)} · แก้ไขล่าสุด ${dateLabel(item.updated_at)}</span>
      ${textLink(link('ndp', context), 'อ่านข้อเสนอ', true)}
      ${item.reference_url ? `<a class="textbtn" target="_blank" rel="noopener noreferrer" href="${esc(item.reference_url)}">เปิดลิงก์อ้างอิง</a>` : ''}</div></article>`;
  };
  const items = state.proposals.filter((item) => !item.archived_at);
  const asList = listing.get('layout') === 'list';
  const layoutLink = (value) => {
    const next = new URLSearchParams(listing);
    if (value) next.set('layout', value);
    else next.delete('layout');
    return link('ndp', next);
  };
  return `<nav class="filter-links" aria-label="รูปแบบการแสดง"><a href="${esc(layoutLink(''))}"${asList ? '' : ' aria-current="true"'}>กระดาน</a>
    <a href="${esc(layoutLink('list'))}"${asList ? ' aria-current="true"' : ''}>รายการ</a></nav>
    <div id="search-results"><p class="result-count" data-result-count role="status">${items.length} รายการ</p>
    ${items.length ? asList ? items.map(card).join('') + `<div data-no-match hidden>${empty('ไม่พบรายการที่ตรงกับคำค้น', true)}<div class="empty-action">${action('clear-search', 'ล้างคำค้น')}</div></div>` :
      `<div class="board">${Object.entries(labels.type).map(([type, name]) => {
      const mine = items.filter((item) => item.type === type);
      return `<section aria-label="ข้อเสนอประเภท${name}"><h3>${name} · ${mine.length}</h3>${mine.map(card).join('') || '<p class="sub board-empty">ยังไม่มีข้อเสนอ</p>'}</section>`;
    }).join('')}</div><p class="section-body sub">สถานะ: ยังไม่ระบุ · ระบบยังไม่เก็บสถานะข้อเสนอหรือการเชื่อมกับ Research/POC</p>
    <div data-no-match hidden>${empty('ไม่พบรายการที่ตรงกับคำค้น', true)}<div class="empty-action">${action('clear-search', 'ล้างคำค้น')}</div></div>` :
      empty(canWriteProposals(state.user) ? 'ยังไม่มีข้อเสนอ NDP เลือกเพิ่มข้อเสนอเพื่อเริ่มได้เลย' : 'ยังไม่มีข้อเสนอ NDP', true)}</div>`;
}
