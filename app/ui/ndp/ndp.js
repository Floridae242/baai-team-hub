// NDP proposals.
function proposalSummary(item, listing) {
  const context = new URLSearchParams(listing);
  context.set('id', item.id);
  return `<article class="compact-item" data-record="${esc(item.id)}"${listing ? ` data-search-text="${searchTerms(item.title, item.team_use, item.author_name, labels.type[item.type])}"` : ''}>
    <div class="itemtop"><h3>${esc(item.title)}</h3>${pill(labels.type[item.type], 'blue')}</div>
    <p class="excerpt">${esc(item.team_use)}</p>
    <div class="itemfoot"><span>${esc(item.author_name)} · ${dateLabel(item.updated_at)}</span>
      ${textLink(link('ndp', context), 'อ่านข้อเสนอ', Boolean(listing))}</div>
  </article>`;
}

function ndp(params) {
  const id = params.get('id');
  const item = state.proposals.find((p) => p.id === id);
  const listing = new URLSearchParams(params);
  listing.delete('id');
  const detail = item ? panel(item.title, `<div class="section-body">
    <div class="itemtop"><span class="sub">สร้างโดย ${esc(item.author_name)} · แก้ล่าสุด ${item.updated_by_name ? 'โดย ' + esc(item.updated_by_name) + ' ' : ''}${timeLabel(item.updated_at)}</span><div class="badges">${item.archived_at ? pill('เก็บถาวร') : ''}${pill(labels.type[item.type], 'blue')}</div></div>
    <dl class="metadata">${description('สิ่งที่ช่วยแก้หรือปรับปรุง', item.problem)}
    ${description('วิธีนำมาใช้กับทีม', item.team_use)}${description('สิ่งที่จะทดลอง', item.next_action)}
    ${item.owner_name ? description('ผู้รับผิดชอบ', item.owner_name) : ''}${description('กลุ่มลูกค้าเป้าหมาย', item.target_customers)}${description('ไอเดียต่อยอดขาย', item.sales_note)}</dl>
    <div class="row-actions">${item.reference_url ? `<a class="btn secondary" target="_blank" rel="noopener noreferrer" href="${esc(item.reference_url)}">${icon('external-link')}เปิดลิงก์อ้างอิง</a>` : ''}
    ${!item.archived_at && (isManager() || canWriteProposals(state.user)) ? action('proposal', 'แก้ไขข้อเสนอ', item.id) : ''}${managerTrash('proposal', item.id, 'ลบข้อเสนอ')}</div>
    <div class="row-actions">${findHelpButton('ndp', item.id)}</div>${sourceRequests('ndp', item.id)}
    <div data-evidence="ndp:${esc(item.id)}"></div>
  </div>`, textLink(link('ndp', listing), 'กลับรายการ', true)) + topicSpace('ndp', item.id) : id ? panel('รายละเอียดข้อเสนอ', trashSlot('proposal', id, empty('ไม่พบข้อเสนอนี้'))) : '';
  const proposalAction = canWriteProposals(state.user) ? action('proposal', 'เพิ่มข้อเสนอ', '', 'primary') :
    state.user.role === 'admin' ? buttonLink(link('overview', { settings: 1 }), 'จัดการสิทธิ์ส่งข้อเสนอ NDP') : '';
  return heading('ข้อเสนอ NDP', 'ค้นคว้า ทดลองทักษะหรือเทคโนโลยีใหม่ แล้วแชร์ผลที่ทีมใช้หรือต่อยอดกับลูกค้าได้',
    proposalAction, 'ndp', 'ndp') +
    (canWriteProposals(state.user) ? '' : '<p class="work-permission sub">ขอสิทธิ์เพิ่มข้อเสนอ NDP ได้จากผู้ดูแลทีม</p>') +
    detail + `<div class="page-tools">${searchBox('ค้นหาข้อเสนอ', 'ชื่อข้อเสนอหรือชื่อผู้เสนอ', params.get('q'))}</div>` +
    panel('ข้อเสนอทั้งหมด', proposalBoard(listing)) +
    workKnowledge('ndp');
}

// Drawn by React (web/ndp); `ndp` above is the old screen.
const ndpView = (params) => statePageView('ndp', 'ข้อเสนอ NDP', ndp, params);
statePages.ndp = {
  label: 'ข้อเสนอ NDP',
  mount: (element, params, onError) => reactPages.mountNdp(element, { state, query: params.toString() }, onError),
};
