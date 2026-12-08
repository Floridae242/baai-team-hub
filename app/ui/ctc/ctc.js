// CTC site rounds and report detail.
function ctc(params) {
  if (params.get('tab') === 'history') {
    return heading('อัปเดตไซต์ CTC', 'ดูความต่อเนื่องของรอบรายงานแต่ละไซต์', '', 'ctc', 'ctc') + ctcHistory(params);
  }
  const siteId = params.get('site');
  const view = params.get('view');
  const selected = state.sites.find((site) => site.id === siteId);
  const waiting = (item) => ['pending', 'overdue'].includes(item.report_status);
  const periods = state.periods.filter((item) => (!siteId || item.site_id === siteId) &&
    (view !== 'waiting' || waiting(item)) &&
    (view !== 'mine' || (item.assigned && waiting(item))) &&
    (view !== 'submitted' || item.report_status === 'submitted') &&
    (!validMonth(params.get('due')) || dueMonth(item) === params.get('due')));
  if (view === 'waiting' || view === 'mine') periods.sort((a, b) => a.due_at.localeCompare(b.due_at));
  const chosen = params.get('id');
  const detail = state.periods.find((item) => item.id === chosen && (!siteId || item.site_id === siteId));
  const listing = new URLSearchParams(params);
  listing.delete('id');
  const periodRow = (item) => {
    const context = new URLSearchParams(listing);
    context.set('id', item.id);
    return `<article class="compact-item record-row" data-record="${esc(item.id)}" data-search-text="${searchTerms(item.site_name,
      item.site_code, item.customer_name, item.customer_code, item.summary, range(item))}">
      <div class="itemtop"><div><h3>${esc(selected ? range(item) : item.site_name)}</h3>
      ${selected ? '' : `<p class="record-context">${esc(item.site_code)} · ${esc(item.customer_name)} · ${esc(range(item))}</p>`}</div>
      ${badge('reports', item.report_status)}</div>
      <p>กำหนดส่ง <strong>${esc(timeLabel(item.due_at))}</strong>${item.update_id ? ' · ' + esc(labels.work[item.work_status][0]) : ''}</p>
      <div class="row-actions">
        ${item.can_edit && (!item.waived || item.update_id) ? action('update', item.update_id ? 'แก้ไขรายงาน' : 'เขียนอัปเดต', item.id) : ''}
        ${textLink(link('ctc', context), 'ดูรายละเอียด', true)}
      </div>
      <p class="sub">${item.assigned ? 'ฉันดูแล' : item.author_name ? 'ผู้ส่ง ' + esc(item.author_name) : 'ยังไม่มีผู้ส่ง'}
      · วันติดตาม ${item.followup_on ? esc(longDay(item.followup_on)) : 'ยังไม่ระบุ'}</p>
    </article>`;
  };
  const knowledgeSite = selected || state.sites.find((site) => site.id === detail?.site_id);
  const canAddSite = state.user.team_open || isManager();
  return heading('อัปเดตไซต์ CTC', 'ดูแลไซต์ลูกค้าเดิม และส่งต่อวิธีแก้ปัญหาหรือบทเรียนที่ทีมใช้ซ้ำได้',
    canAddSite ? action('site', 'เพิ่มไซต์', '', 'primary') : '', 'ctc', 'ctc') +
    (canAddSite ? '' : '<p class="work-permission sub">หากต้องการเพิ่มไซต์ใหม่ ให้ติดต่อผู้ดูแลทีม</p>') +
    (detail ? panel('รายละเอียดรอบรายงาน', periodDetail(detail), textLink(link('ctc', listing), 'กลับรายการ', true), 'document') :
      chosen ? panel('รายละเอียดรอบรายงาน', trashSlot('period', chosen, empty('ไม่พบรอบรายงานนี้'))) : '') +
    (siteId && !selected ? trashSlot('site', siteId, empty('ไม่พบไซต์นี้')) : '') +
    `<div class="page-tools">
      ${filterLinks('ctc', listing, [['','ทุกรอบ'],['mine','รอบที่ฉันต้องส่ง'],['waiting','ทีมยังไม่ส่ง'],['submitted','ส่งแล้ว']], 'กรองสถานะรายงาน')}
      <div class="tool-fields round-fields">
        ${searchBox('ค้นหาไซต์หรือรอบ', 'ชื่อไซต์ รหัส หรือชื่อลูกค้า', params.get('q'))}
        ${dueMonthSelect(params.get('due'))}
        <div class="select-control"><label for="select-site">ไซต์</label>
          <select id="select-site" data-filter="site">${options(siteOptions(state.sites), siteId, 'ทุกไซต์')}</select>
        </div>
      </div>
    </div>` +
    (selected ? `<div class="site-context"><div class="iconbox">${icon('site')}</div><div>
      <h2>${esc(selected.name)}</h2><p>${esc(selected.site_code)} · ลูกค้า ${esc(selected.customer_name)}
      ${selected.customer_code ? ' · ' + esc(selected.customer_code) : ''} · ${labels.cadence[selected.cadence]}</p>
      <div class="row-actions">${managerTrash('site', selected.id, 'ลบไซต์')}</div>
    </div></div>` + (chosen ? '' : topicSpace('site', selected.id)) : '') +
    panel('รอบรายงานและประวัติ', (view ? '' : roundSummary(validMonth(params.get('due')) || today().slice(0, 7), siteId)) +
      roundList(periods, periodRow, !state.sites.length ? `ยังไม่มีไซต์ในทีม ${canAddSite ? 'เริ่มจากกด “เพิ่มไซต์”' : 'ผู้ดูแลทีมจะเป็นคนเพิ่มไซต์'}` :
        !state.periods.length ? 'ยังไม่มีรอบรายงาน ผู้ดูแลเพิ่มได้ที่ “ตั้งค่าทีม”' :
          view === 'mine' ? 'ไม่มีรอบที่คุณต้องส่งในรายการนี้' : 'ไม่มีรอบรายงานที่ตรงกับตัวกรอง') +
      (!state.sites.length && canAddSite ? `<div class="empty-action">${action('site', 'เพิ่มไซต์')}</div>` : '') +
      (view || params.get('due') ? '' : sitesWithoutRound(siteId))) +
    (selected ? '' : siteDirectory()) + workKnowledge('ctc', knowledgeSite);
}

// Every site is a shared workspace, open to the whole team.
const siteDirectory = () => state.sites.length ? panel('พื้นที่ทำงานของแต่ละไซต์', `<nav class="site-links" aria-label="เปิดพื้นที่ทำงานของไซต์">
  ${state.sites.map((site) => buttonLink(link('ctc', { site: site.id }), `${site.site_code} · ${site.name}`, 'secondary', 'site')).join('')}</nav>`, '', 'site') : '';

function periodDetail(item) {
  const report = item.update_id ? `<dl class="metadata">
    ${description('ความคืบหน้า', item.summary)}${description('ปัญหาหรือผลกระทบ', item.impact)}
    ${description('แผนถัดไป', item.next_action)}${description('ผู้ส่งรายงาน', item.author_name)}
    ${description('ผู้รับผิดชอบติดตาม', item.followup_owner_name)}${description('วันติดตามลูกค้า', dateLabel(item.followup_on))}
  </dl>` : `<div class="report-empty"><p class="sub">รอบนี้ยังไม่มีรายงาน</p>${beeIllustration('files')}</div>`;
  return `<div class="section-body" data-record="${esc(item.id)}"><div class="itemtop"><h3>${esc(item.site_name)} · ${esc(item.customer_name)}</h3>
    <div class="badges">${badge('reports', item.report_status)}${item.work_status ? badge('work', item.work_status) : ''}</div></div>
    ${periodContext(item)}${report}
    ${item.can_edit && (!item.waived || item.update_id) ? action('update', item.update_id ? 'แก้ไขรายงาน' : 'เขียนอัปเดต', item.id, 'primary') : ''}
    <div class="row-actions">${findHelpButton('ctc', item.id)}</div>${sourceRequests('ctc', item.id)}
    <div class="row-actions">${textLink(link('ctc', { site: item.site_id }), 'เปิดพื้นที่ทำงานของไซต์')}
      ${item.update_id ? managerTrash('update', item.update_id, 'ลบรายงาน') : ''}${managerTrash('period', item.id, 'ลบรอบนี้')}</div>
    <div data-evidence="ctc:${esc(item.id)}"></div>
  </div>`;
}

// Drawn by React (web/ctc); `ctc` above is the old screen.
const ctcView = (params) => statePageView('ctc', 'อัปเดตไซต์ CTC', ctc, params);
statePages.ctc = {
  label: 'อัปเดตไซต์ CTC',
  mount: (element, params, onError) => reactPages.mountCtc(element, { state, query: params.toString() }, onError),
};
