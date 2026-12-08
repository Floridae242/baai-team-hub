// The overview page.
const canWriteProposals = (user) => user.team_open || user.can_propose;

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

// Drawn by React (web/overview); `overview` above is the old screen. The recent posts and metrics are filled in after.
const overviewView = (params) => statePageView('overview', 'ภาพรวมทีม', overview, params);
statePages.overview = {
  label: 'ภาพรวมทีม',
  mount: (element, params, onError) => reactPages.mountOverview(element, {
    state: {
      user: { id: state.user.id, role: state.user.role, team_slug: state.user.team_slug, team_open: state.user.team_open, can_propose: state.user.can_propose },
      periods: state.periods, demands: state.demands, proposals: state.proposals, recent_topics: state.recent_topics,
      members: state.members, requests: state.requests,
    },
    layout: homeLayout(), showWelcome: !tourPref().welcomed, firstTasks: firstTaskChoices(), todayLabel: dateLabel(new Date()), next: nextWorkItems(),
    helpBanner: { incoming: helpIncoming().length, answers: helpAnswers().length },
  }, onError),
};

function loadOverviewParts(sequence) {
  void loadExtra('/api/knowledge', 'knowledge-recent', recentKnowledge, sequence);
  if (document.getElementById('knowledge-metrics')) {
    void loadExtra('/api/knowledge/metrics', 'knowledge-metrics', knowledgeMetrics, sequence);
  }
}
