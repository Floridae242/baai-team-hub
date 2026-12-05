// Loads team state and draws the page for the address.
async function refresh(focus = false) {
  try {
    const starting = !state;
    state = await request('/api/state');
    if (starting) applyStartingView();
    if (location.pathname === '/login') {
      if (state.demo) renderLogin({ demo: true });
      else location.replace(returnToWorkspace());
      return true;
    }
    render(focus);
    const nextDue = Math.min(...state.periods.filter((item) => item.report_status === 'pending')
      .map((item) => Date.parse(item.due_at)).filter((due) => due > Date.now()));
    clearTimeout(refreshTimer);
    if (Number.isFinite(nextDue)) {
      refreshTimer = setTimeout(() => {
        if (!modal.open) void refresh();
        else modal.addEventListener('close', () => { if (!saving) void refresh(); }, { once: true });
      }, Math.min(2147483647, nextDue - Date.now() + 1000));
    }
  } catch (error) {
    clearTimeout(refreshTimer);
    state = undefined;
    if (error.status === 401) {
      const next = returnToWorkspace();
      if (location.pathname !== '/login' && error.signIn === '/auth/login') {
        history.replaceState(null, '', workspaceLoginPath(next));
      }
      renderLogin({ signIn: error.signIn, auth: error.auth, support: error.support });
    } else {
      renderAccessError(error, focus);
    }
    return false;
  }
  return true;
}

function render(focus = false) {
  const sequence = ++routeRender;
  const signal = newRouteSignal();
  const { page, params } = route();
  if (page === 'overview' && params.has('settings') && !isManager()) {
    params.delete('settings');
    history.replaceState(null, '', '#overview');
    showNotice('เฉพาะผู้ดูแลและหัวหน้าทีมเปิดตั้งค่าทีมได้', false, '', false);
  }
  if (page === 'admin' && !isManager()) {
    history.replaceState(null, '', '#overview');
    showNotice('เฉพาะผู้ดูแลและหัวหน้าทีมเปิด Admin Center ได้', false, '', false);
    return render(focus);
  }
  const isSettings = page === 'overview' && params.has('settings') && isManager();
  const isKnowledge = knowledgePages.includes(page);
  // Leaving the editor drops an unsaved layout; the hash handler has already asked.
  if (page !== 'learning' || !params.get('edit')) portfolioDraft = null;
  const view = isSettings ? settings() : isKnowledge ? knowledgeView(page, params) :
    { overview, community, calendar, ctc, ndp, skills, learning, help, leaderboard, notifications: notificationsPage, members: membersPage,
      profile: profilePage, guide: guidePage, report: reportPage, admin: adminPage, trash: trashPage }[page](params);
  const navLink = ([id, symbol, title]) =>
    `<a href="${esc(pageHref(id))}"${id === page && !isSettings ? ' aria-current="page"' : ''}>${icon(symbol)}${title}</a>`;
  const inMore = !isSettings && pages.slice(primaryPages).some(([id]) => id === page);
  // Read while the page being replaced is still on screen.
  const kept = keepWhileUpdating(page, params);
  app.innerHTML = `<div class="shell"><aside class="sidebar">
    <a href="#overview" class="brand">${brandIcon}<span><strong>BAAI Team Hub</strong><small>ZyGen</small></span></a>
    <nav class="nav" aria-label="เมนูหลัก">${pages.slice(0, primaryPages).map(navLink).join('')}
    <button type="button" class="nav-more" data-action="nav-more" aria-expanded="false" aria-controls="nav-extra"${inMore ? ' aria-current="true"' : ''}>${icon('add')}เพิ่มเติม</button>
    <div class="nav-extra" id="nav-extra">${pages.slice(primaryPages).map(navLink).join('')}</div></nav>
    <div class="sidebottom"><div class="profile"><span class="avatar" aria-hidden="true">${icon('profile')}</span>
    <span><strong>${esc(state.user.display_name)}</strong><small>${labels.role[state.user.role]}</small></span></div></div>
  </aside><main id="main" tabindex="-1"><header class="topbar"><a href="#overview" class="mobile-brand">${brandIcon}BAAI Team Hub</a>
    <span class="crumb">${esc(state.user.team_name)} <span aria-hidden="true">/</span> <b>${isSettings ? 'ตั้งค่าทีม' : allPages.find(([id]) => id === page)[2]}</b></span>
    <a class="btn secondary bell" href="#notifications"${page === 'notifications' ? ' aria-current="page"' : ''}
      aria-label="การแจ้งเตือน ยังไม่อ่าน ${state.unread} รายการ">${icon('status-pending')}<span class="bell-text">แจ้งเตือน</span>
      ${state.unread ? `<span class="bell-count" aria-hidden="true">${state.unread > 99 ? '99+' : state.unread}</span>` : ''}</a>
    <div class="toptools">${!isSettings && (page === 'overview' || viewPageNames.includes(page)) && page !== 'calendar' ?
      `<button type="button" class="btn secondary view-open" data-action="view-settings">${icon('filter')}<span>ปรับมุมมอง</span></button>` : ''}
    ${isManager() && page !== 'admin' ? buttonLink(link('admin'), 'Admin Center', 'secondary', 'settings') : ''}
    ${developerControls()}
    ${state.employee ? `<div class="employee-badge">${icon('profile')}<span>
      <strong>${esc(state.employee.name || state.user.display_name)}</strong>
      ${state.employee.employeeGroupName || state.employee.employeeGroup ? `<small>${esc(state.employee.employeeGroupName || state.employee.employeeGroup)}</small>` : ''}
    </span></div>` : ''}
    ${state.cm_enabled ? action('my-cm', 'สถิติ CM ของฉัน') : ''}
    ${['entra', 'google'].includes(state.auth) ? action('logout', 'ออกจากระบบ') : ''}</div></header>
    <div class="content">${developerBanner()}${view}
      ${page === 'report' ? '' : `<p class="page-foot">${textLink(link('report', { from: page }), 'พบปัญหาในหน้านี้? แจ้งปัญหา')}</p>`}</div>
  </main></div>`;
  app.querySelector('.content')?.setAttribute('data-page', page);
  document.title = (isSettings ? 'ตั้งค่าทีม' : allPages.find(([id]) => id === page)[2]) + ' · BAAI Team Hub';
  fillDeveloperControls();
  applySearch();
  if (focus) app.querySelector('h1')?.focus();
  restoreFocus();
  void loadEvidencePanels(sequence);
  void loadTopic(sequence);
  if (page === 'notifications') void loadExtra('/api/notifications', 'notice-content', noticeContent, sequence);
  if (page === 'members') void loadExtra('/api/directory', 'member-content', directory, sequence).then(() => applySearch());
  if (page === 'profile') void loadExtra(profileUrl(params), 'profile-content', profileView, sequence);
  if (document.getElementById('finder')) {
    void loadExtra(finderUrl(params), 'finder', (data) => finderResults(data, params), sequence);
  }
  if (document.getElementById('leaderboard')) {
    void loadExtra(leaderboardUrl(params), 'leaderboard', boardView, sequence).then(() => applySearch());
  }
  if (document.getElementById('portfolio')) {
    void loadExtra(portfolioUrl(params.get('member')), 'portfolio', (data) => portfolioView(data, params), sequence);
  }
  if (page === 'community') {
    void loadExtra(communityEndpoint(params), 'community-content',
      (data) => params.has('id') ? communityThread(data, params) : communityList(data, params), sequence)
      .then(() => {
        if (sequence !== routeRender) return;
        restoreFocus();
        pendingFocus = '';
        if (params.get('focus') === 'solution') {
          const answer = app.querySelector('.forum-reply-solution');
          answer?.setAttribute('tabindex', '-1');
          answer?.focus();
          answer?.scrollIntoView({ block: 'center' });
        }
      });
  }
  if (page === 'overview' && !isSettings) {
    void loadExtra('/api/knowledge', 'knowledge-recent', recentKnowledge, sequence);
    if (document.getElementById('knowledge-metrics')) {
      void loadExtra('/api/knowledge/metrics', 'knowledge-metrics', knowledgeMetrics, sequence);
    }
  }
  if (isKnowledge) {
    const detail = params.has('id');
    const pendingTitle = detail && app.querySelector('h1');
    let post;
    void loadExtra(knowledgeEndpoint(page, params), 'knowledge-content',
      (result) => {
        if (!detail) return knowledgeList(result, page, params);
        post = result;
        return knowledgeDetail(result, page, params);
      }, sequence,
      detail ? `${heading('เปิดโพสต์ไม่ได้', '', textLink(knowledgeBack(page, params), 'กลับไปยังรายการ'))}` : '').then((element) => {
        if (element && focus && pendingTitle && document.activeElement === document.body) element.querySelector('h1')?.focus();
        if (element) void loadEvidencePanels(sequence);
        if (sequence === routeRender && element?.querySelector('#topic-map')) {
          void loadExtra('/api/knowledge/topics', 'topic-map', topicMap, sequence);
        }
        if (sequence === routeRender && element?.querySelector('#knowledge-related')) {
          void loadRelatedKnowledge(post, sequence);
        }
      });
  }
  const workPosts = document.getElementById('work-knowledge-posts');
  if (workPosts) {
    const query = new URLSearchParams(workPosts.dataset.query);
    void loadExtra('/api/knowledge?' + query, workPosts.id, (result) => workKnowledgePosts(result, query), sequence);
  }
  if (isSettings) void loadExtra('/api/settings', 'settings-content', (value) => {
    config = value;
    return settingsContent(value);
  }, sequence);
  if (document.getElementById('learning-results')) {
    void loadExtra('/api/learning', 'learning-results', learningRecords, sequence);
  }
  if (document.getElementById('sharing-results')) {
    const month = params.get('month') ? '?' + new URLSearchParams({ month: params.get('month') }) : '';
    void loadExtra('/api/knowledge/contributions' + month, 'sharing-results', sharingTable, sequence);
  }
  if (document.getElementById('timeline-results')) {
    const member = params.get('member') ? '?' + new URLSearchParams({ member: params.get('member') }) : '';
    void loadExtra('/api/learning/timeline' + member, 'timeline-results', (data) => timeline(data, params), sequence)
      .then(() => { if (sequence === routeRender) restoreFocus(); });
  }
  if (document.getElementById('monthly-results')) {
    void loadExtra('/api/knowledge/monthly', 'monthly-results', monthlySharing, sequence);
  }
  const itemId = params.get('id');
  if (document.getElementById('skill-results')) {
    void loadExtra('/api/skills/' + encodeURIComponent(itemId), 'skill-results', (value) => resultTable(value.results), sequence);
  }
  showKept(kept);
  restoreScroll();
  markSaved();
}

async function loadExtra(url, element, content, sequence, errorHeading = '') {
  try {
    const result = await request(url, undefined, routeSignal());
    const target = sequence === routeRender && document.getElementById(element);
    if (target) {
      settled(target);
      target.innerHTML = content(result);
      restoreScroll();
      markSaved();
      return target;
    }
  } catch (error) {
    const target = sequence === routeRender && document.getElementById(element);
    if (target) {
      settled(target);
      // Retrying cannot grant access, so a refusal offers the way back instead.
      const wayOut = error.status === 403 ? (element === 'knowledge-content' ?
        textLink(link('knowledge'), 'กลับไปคลังความรู้') : textLink(link('overview'), 'กลับภาพรวม')) :
        expiredSessionLink(error) || action('render', 'ลองอีกครั้ง');
      const missing = error.status === 404 && { 'knowledge-content': 'knowledge', 'community-content': 'topic' }[element];
      const id = route().params.get('id');
      target.innerHTML = `${errorHeading}<p role="alert">${esc(error.message)}</p>${wayOut}${missing && id ? trashSlot(missing, id, '') : ''}`;
      return target;
    }
  }
}
