const canWriteProposals = (user) => user.team_slug === 'baai' || user.can_propose;

function overview() {
  const latest = [...state.periods].filter((p) => p.update_id)
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  const waiting = state.periods.filter((p) => ['pending', 'overdue'].includes(p.report_status))
    .sort((a, b) => a.due_at.localeCompare(b.due_at));
  const myReports = waiting.filter((item) => item.assigned);
  const mine = state.demands.filter((d) => d.status === 'open' && d.my_level === null);
  const myOverdue = myReports.filter((item) => item.report_status === 'overdue').length;
  const updateList = latest.slice(0, 4).map((item) => `<article class="siteitem">
    <div class="itemtop"><div class="sitetitle"><div class="iconbox">${icon('site')}</div><div>
      <h3>${esc(item.site_name)}</h3><small>${esc(item.customer_name)} · ${esc(range(item))}</small>
    </div></div>${badge('work', item.work_status)}</div>
    <p class="excerpt">${esc(item.summary)}</p>
    <div class="itemfoot"><span>${esc(item.author_name)} · ${esc(timeLabel(item.submitted_at))}</span>
    ${textLink(link('ctc', { site: item.site_id, id: item.id }), 'เปิดรายงาน')}</div>
  </article>`).join('');
  const waitingList = waiting.slice(0, 5).map((item) => `<article class="compact-item">
    <div class="itemtop"><h3>${esc(item.site_name)}</h3>${badge('reports', item.report_status)}</div>
    <p>${esc(range(item))} · ส่งภายใน ${esc(timeLabel(item.due_at))}</p>
    ${textLink(link('ctc', { site: item.site_id, id: item.id }), item.can_edit ? 'เปิดรอบเพื่อส่งรายงาน' : 'ดูรายละเอียดรอบ')}
  </article>`).join('');
  const ndpList = state.proposals.filter((p) => !p.archived_at).slice(0, 3).map((p) => proposalSummary(p)).join('');
  const skillList = mine.slice(0, 4).map((item) => skillSummary(item)).join('');
  const nextActions = [
    ['reporting-period', 'รอบของไซต์ที่ฉันดูแล', myReports.length, link('ctc', { view: 'mine' })],
    ['self-assessment', 'ทักษะที่ฉันยังไม่ประเมิน', mine.length, link('skills', { view: 'mine' })],
  ];
  const pending = `<p class="pending-strip">${myReports.length + mine.length ? `งานค้างของฉัน:
    <a href="${link('ctc', { view: 'mine' })}">รายงานไซต์ ${myReports.length}</a>
    <a href="${link('skills', { view: 'mine' })}">ประเมินทักษะ ${mine.length}</a>` : 'ไม่มีงานค้าง (0)'}</p>`;
  const mineNow = `<section class="hero" aria-labelledby="today-title">
      <div class="hero-copy"><h2 id="today-title">งานถัดไปของฉัน</h2>
        <p>${myOverdue ? `มี ${myOverdue} รอบของไซต์ที่คุณดูแลเลยกำหนดส่ง` :
          myReports.length + mine.length ? 'เลือกรายการเพื่อส่งรายงานหรือประเมินทักษะ' : 'คุณทำงานที่ต้องส่งครบแล้ว'}</p>
      </div>
      <div class="hero-actions">${nextActions.map(([symbol, title, count, url]) => `<a class="hero-task" href="${url}">
        <span class="task-icon">${icon(symbol)}</span><span>${title}</span><strong>${count}</strong><span aria-hidden="true" class="task-arrow">›</span>
      </a>`).join('')}</div>
      <div class="hero-next">${nextWork()}</div>
    </section>`;
  const blocks = {
    community: panel('ความเคลื่อนไหวในชุมชน', state.recent_topics.map((topic) => communityRow(topic)).join('') ||
      empty('ยังไม่มีกระทู้ในชุมชน') + `<div class="empty-action">${action('topic', 'ตั้งกระทู้แรก')}</div>`,
      textLink(link('community'), 'ไปที่ชุมชน'), 'discussion'),
    waiting: panel('รอบรายงานที่ยังไม่ส่ง', waitingList || empty('ไม่มีรอบรายงานที่ค้าง'), textLink(link('ctc', { view: 'waiting' }), 'ดูรอบทั้งหมด')),
    skills: panel('ทักษะที่ฉันยังไม่ประเมิน', skillList || (state.demands.some((item) => item.status === 'open') ? empty('คุณประเมินทักษะครบแล้ว') :
      empty('ยังไม่มีหัวข้อทักษะที่ทีมต้องการ') + `<div class="empty-action">${action('demand', 'เสนอทักษะแรก')}</div>`), textLink(link('skills'), 'ดูทักษะทั้งหมด')),
    updates: panel('อัปเดตไซต์ล่าสุด', updateList || empty('ยังไม่มีอัปเดตไซต์') +
      `<div class="empty-action">${buttonLink(link('ctc'), 'ไปหน้าอัปเดตไซต์')}</div>`, textLink(link('ctc', { view: 'submitted' }), 'ดูประวัติ')),
    ndp: panel('ข้อเสนอ NDP ล่าสุด', ndpList || empty('ยังไม่มีข้อเสนอ'), `<div class="row-actions">
      ${canWriteProposals(state.user) ? action('proposal', 'เพิ่มข้อเสนอ NDP') : ''}${textLink(link('ndp'), 'ดูข้อเสนอทั้งหมด')}</div>`),
  };
  const title = heading('ภาพรวมทีม', `วันนี้ ${dateLabel(new Date())} · เวลาไทย`, guideButton()) + welcomeCard() + helpBanner();
  const custom = homeLayout();
  if (custom) return title + customHome(custom, { ...blocks, next: pending + mineNow });
  return title +
    knowledgeWelcome(pending + mineNow) +
    `<div class="overview-community">${blocks.community}</div>
    <div class="grid overview-grid">${blocks.waiting}${blocks.skills}${blocks.updates}${blocks.ndp}</div>`;
}

// Search stays on top; every other block follows the person's order.
function customHome({ order, hidden: away }, blocks) {
  const welcome = knowledgeWelcome();
  const recentAt = welcome.indexOf('<div class="knowledge-recent"');
  const parts = { ...blocks, recent: welcome.slice(recentAt) };
  return welcome.slice(0, recentAt) + order.filter((key) => !away.includes(key))
    .map((key) => `<div class="home-block home-${key}">${parts[key]}</div>`).join('');
}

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
  const canAddSite = state.user.team_slug === 'baai' || isManager();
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

const demandSite = (item) => item.site_name ?? 'ไม่ระบุไซต์';
const demandStage = (item) => item.confirmed_at ? pill('ยืนยันแล้ว', 'green', 'status-success') : pill('เสนอแล้ว', 'orange', 'status-pending');

function skillSummary(item, listing) {
  const context = new URLSearchParams(listing);
  context.set('id', item.id);
  const response = item.my_level === null ? 'ยังไม่ประเมิน' : `ระดับ ${item.my_level}`;
  return `<article class="compact-item"${listing ? ` data-search-text="${searchTerms(item.title, item.site_name, item.description)}"` : ''}>
    <div class="itemtop"><h3>${esc(item.title)}</h3><div class="badges">
      ${demandStage(item)}${badge('priority', item.priority)}${item.status === 'closed' ? pill('ปิดแล้ว') : ''}</div></div>
    <p>${esc(demandSite(item))} · ${item.confirmed_at ? 'ช่วงยืนยัน' : 'ช่วงที่คาดว่าจะใช้'} ${esc(range(item))}</p>
    <div class="itemfoot"><span>${pill(response, item.my_level === null ? 'gray' : 'green', item.my_level === null ? 'status-pending' : '')} <span>ทีมตอบ ${item.answered}/${state.members.length} คน</span></span>
      ${textLink(link('skills', context), 'เปิดหัวข้อ', Boolean(listing))}</div>
  </article>`;
}

function skills(params) {
  const readiness = ['lead', 'admin'].includes(state.user.role);
  const tabs = readiness ? pageTabs('skills', params, [['', 'รายการทักษะ'], ['ready', 'ความพร้อมตามช่วงเวลา']], 'มุมมองทักษะ') : '';
  if (readiness && params.get('tab') === 'ready') {
    return heading('ทักษะที่ทีมต้องการ', 'ดูความต้องการก่อนถึงวันลงไซต์และข้อมูลประเมินที่ยังขาด', '', 'skills') + tabs + skillReadiness(params);
  }
  const view = params.get('view');
  const id = params.get('id');
  const item = state.demands.find((demand) => demand.id === id);
  const listing = new URLSearchParams(params);
  listing.delete('id');
  const entries = state.demands.filter((demand) => {
    if (view === 'mine') return demand.status === 'open' && demand.my_level === null;
    if (view === 'answered') return demand.my_level !== null;
    if (view === 'closed' || view === 'open') return demand.status === view;
    return true;
  });
  return heading('ทักษะที่ทีมต้องการ', 'ดูทักษะที่ไซต์ต้องใช้และประเมินระดับปัจจุบันของคุณ',
    action('demand', 'เสนอทักษะที่ทีมต้องการ', '', 'primary'), 'skills') +
    (item ? panel(item.title, skillDetail(item), textLink(link('skills', listing), 'กลับรายการ', true)) + topicSpace('skill', item.id) :
      id ? panel('รายละเอียดหัวข้อ', trashSlot('skill', id, empty('ไม่พบหัวข้อนี้'))) : '') +
    tabs +
    `<div class="page-tools">
      ${filterLinks('skills', listing, [['','ทั้งหมด'],['mine','ฉันยังไม่ประเมิน'],['answered','ฉันประเมินแล้ว'],['closed','ปิดแล้ว']], 'กรองหัวข้อทักษะ')}
      ${searchBox('ค้นหาทักษะ', 'ชื่อทักษะหรือไซต์', params.get('q'))}
    </div>` +
    panel('รายการทักษะ', searchableRows(entries, (demand) => skillSummary(demand, listing),
      !state.demands.length ? 'ยังไม่มีหัวข้อทักษะ กด “เสนอทักษะที่ทีมต้องการ” เพื่อเริ่ม' :
        view === 'mine' ? 'คุณประเมินทักษะครบแล้ว' : 'ไม่มีหัวข้อที่ตรงกับตัวกรอง'));
}

function skillDetail(item) {
  const text = item.my_level === null ? 'ยังไม่ประเมิน' : `ระดับ ${item.my_level} · ${rubric[item.my_level]}`;
  return `<div class="section-body">
    <div class="itemtop"><span>${esc(demandSite(item))} · ${esc(range(item))}</span><div class="badges">
      ${demandStage(item)}${badge('priority', item.priority)}${pill(item.status === 'open' ? 'เปิดรับคำตอบ' : 'ปิดแล้ว')}</div></div>
    <dl class="metadata">${description('เหตุผลที่ทีมต้องการ', item.description)}${description('ตัวอย่างงานหรือไซต์', item.work_example)}
      ${description('เสนอโดย', item.created_by_name)}${description('แก้ล่าสุดโดย', item.updated_by_name)}
      ${description('การประเมินตนเองของฉัน', text)}${description('ตัวอย่างงานของฉัน', item.my_evidence)}
      ${description('การตอบของทีม', `ตอบแล้ว ${item.answered}/${state.members.length} คน`)}</dl>
    <div class="row-actions">${item.status === 'open' ? action('assessment', item.my_level === null ? 'ประเมินทักษะของฉัน' : 'แก้ไขการประเมิน', item.id, 'primary') : ''}
    ${action('demand', isManager() ? 'แก้ไขหัวข้อ / สถานะ' : 'แก้ไขหัวข้อ', item.id)}
    ${isManager() ? action('demand-confirm', item.confirmed_at ? 'แก้ช่วงที่ยืนยัน' : 'ยืนยันช่วงใช้จริง', item.id) : ''}
    ${findHelpButton('skill', item.id, 'หาคนที่มีทักษะนี้')}${managerTrash('skill', item.id, 'ลบหัวข้อ')}</div>
    <div class="row-actions">${[['เปิดลิงก์ประกอบ', item.link_url], ['หลักฐานของฉัน', item.my_evidence_url]].filter(([, url]) => url)
      .map(([title, url]) => `<a class="textbtn" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${title}</a>`).join('')}</div>
    ${sourceRequests('skill', item.id)}<div data-evidence="demand:${esc(item.id)}"></div>
    ${state.user.role === 'lead' ? '<div id="skill-results" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดผลรายคน…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>' : ''}
  </div>`;
}

function resultTable(results) {
  return `<section class="results"><h3>${icon('skill-matrix')}ผลประเมินรายคน</h3><div class="matrixwrap" tabindex="0" role="region" aria-label="ตารางผลประเมินรายคน">
    <table><thead><tr><th scope="col">สมาชิก</th><th scope="col">ระดับปัจจุบัน</th><th scope="col">ตัวอย่างงาน</th></tr></thead>
    <tbody>${results.map((row) => `<tr><th scope="row">${esc(row.display_name)}${row.active ? '' : ' (ปิดใช้งาน)'}</th>
      <td>${row.level === null ? pill('ยังไม่ประเมิน', 'gray', 'status-pending') : pill('ระดับ ' + row.level, 'green') + ' ' + esc(rubric[row.level])}</td>
      <td class="evidence">${esc(row.evidence || '–')}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function settings() {
  return heading('ตั้งค่าทีม', isAdminRole() ? 'กำหนดสมาชิก สิทธิ์ ไซต์ ผู้รับผิดชอบ และรอบรายงาน' : 'จัดการไซต์ ผู้รับผิดชอบ และรอบรายงาน',
    buttonLink(link('admin'), 'กลับ Admin Center')) + '<div id="settings-content"><div class="loading-block" role="status"><span>กำลังโหลดการตั้งค่า…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
}

function settingsContent(config) {
  const people = isAdminRole();
  const sitesWithPeriods = new Set(state.periods.map((period) => period.site_id));
  const sites = state.sites.map((site) => `<article class="compact-item">
    <div class="itemtop"><h3>${esc(site.site_code)} · ${esc(site.name)}</h3>
    ${pill(site.active ? 'ใช้งาน' : 'ปิดใช้งาน', site.active ? 'green' : '')}</div>
    <p>${esc(site.customer_name)} · ${labels.cadence[site.cadence]}</p>
    <div class="row-actions">${action('site', 'แก้ไขไซต์', site.id)}${action('assign', 'จัดการผู้รับผิดชอบ', site.id)}
    ${site.active && site.cadence !== 'custom' && sitesWithPeriods.has(site.id) ?
      action('next-period', 'สร้างรอบถัดไป', site.id) : ''}</div></article>`).join('');
  const members = !people ? '' : config.members.map((member) => `<article class="compact-item">
    <div class="itemtop"><h3>${esc(member.display_name)}</h3><div class="badges">${state.user.team_slug !== 'baai' && member.can_propose ? pill('ส่งข้อเสนอ NDP ได้', 'blue') : ''}
    ${pill(member.active ? 'ใช้งาน' : 'ปิดใช้งาน', member.active ? 'green' : '')}</div></div>
    <p>${labels.role[member.role]} · ${esc(member.identity_subject)}</p>${action('member', 'แก้ไขสมาชิก', member.id)}</article>`).join('');
  const periods = state.periods.map((item) => `<article class="compact-item">
    <div class="itemtop"><h3>${esc(item.site_name)} · ${esc(range(item))}</h3>${badge('reports', item.report_status)}</div>
    <p>กำหนดส่ง ${esc(timeLabel(item.due_at))}</p>${action('period', 'แก้ไขรอบ', item.id)}</article>`).join('');
  return `<div class="grid"><div>
    ${people ? panel('สมาชิกและสิทธิ์', members || empty('ยังไม่มีสมาชิก'), action('member', 'เพิ่มสมาชิก'), 'permissions') : ''}
    ${panel('ไซต์และผู้รับผิดชอบ', sites || empty('ยังไม่มีไซต์'), action('site', 'เพิ่มไซต์'), 'site')}
  </div><div>${panel('รอบรายงาน', periods || empty('ยังไม่มีรอบรายงาน'),
    state.sites.some((site) => site.active) ? action('period', 'เพิ่มรอบรายงาน') : '', 'reporting-period')}</div></div>`;
}
