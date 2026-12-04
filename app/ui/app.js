const app = document.getElementById('app');
const modal = document.getElementById('modal');
const modalContent = document.getElementById('modalcontent');
const toast = document.getElementById('toast');
let state;
let config;
let routeRender = 0;
let toastTimer;
let refreshTimer;
let draftChanged = false;
let saving = false;
// The control to focus again once a re-render has rebuilt it.
let pendingFocus = '';
// The last server failure, offered to the problem report so it can be matched to a log line.
let lastFailure = null;
const primaryPages = 4;
const discardQuestion = 'ออกจากฟอร์มโดยไม่บันทึกข้อมูลที่แก้ไขหรือไม่?';

function restoreFocus() {
  const control = pendingFocus && app.querySelector(pendingFocus);
  if (!control) return;
  control.focus();
  pendingFocus = '';
}

function setMenu(open) {
  const button = app.querySelector('.nav-more');
  if (!button) return;
  // A notice sits where the open menu goes, so the menu takes its place.
  if (open) clearNotice();
  button.setAttribute('aria-expanded', String(open));
  button.parentElement.classList.toggle('open', open);
}

function route() {
  const [page, query = ''] = location.hash.slice(1).split('?');
  return {
    page: allPages.some(([key]) => key === page) ? page : 'overview',
    params: new URLSearchParams(query),
  };
}

async function request(url, body) {
  const response = await fetch(url, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.redirected && !response.headers.get('Content-Type')?.includes('application/json')) {
    throw Object.assign(new Error('กรุณาลงชื่อเข้าใช้และเปิดจากลิงก์ภายในทีม'), { status: 401 });
  }
  const result = await response.json();
  if (response.status >= 500 || result.reference) lastFailure = { id: response.headers.get('x-request-id'), at: Date.now(), status: response.status };
  if (!response.ok) {
    throw Object.assign(new Error(result.error || 'โหลดข้อมูลไม่สำเร็จ'), {
      status: response.status, identitySubject: result.identity_subject, canBootstrap: result.can_bootstrap,
      demo: result.demo, auth: result.auth, signIn: result.sign_in, access: result.access, support: result.support,
    });
  }
  return result;
}

function clearNotice() {
  clearTimeout(toastTimer);
  toast.classList.remove('show');
  toast.replaceChildren();
}

function showNotice(message, error = false, postLink = '', celebrate = true) {
  clearNotice();
  const illustration = document.createElement('span');
  illustration.className = 'notice-art';
  illustration.innerHTML = error ? icon('status-blocked') : celebrate ? savedMascot() : icon('status-success');
  const copy = document.createElement('p');
  const description = document.createElement('span');
  description.id = 'notice-message';
  description.textContent = message;
  copy.append(description);
  toast.classList.toggle('error', error);
  toast.classList.add('show');
  toast.append(illustration, copy);
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'notice-close';
  dismiss.setAttribute('aria-label', 'ปิดข้อความแจ้งเตือน');
  dismiss.innerHTML = icon('close');
  dismiss.addEventListener('click', () => {
    app.querySelector('h1')?.focus();
    clearNotice();
  });
  if (!postLink) {
    toast.append(dismiss);
    toastTimer = setTimeout(clearNotice, 5200);
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = postLink;
  anchor.textContent = 'ดูโพสต์';
  anchor.setAttribute('aria-describedby', description.id);
  anchor.addEventListener('click', async (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!state) {
      if (anchor.getAttribute('aria-busy') === 'true') return;
      anchor.setAttribute('aria-busy', 'true');
      location.hash = postLink;
      const refreshed = await refresh(true);
      anchor.removeAttribute('aria-busy');
      if (!refreshed) return;
    } else if (location.hash === postLink) app.querySelector('h1')?.focus();
    else location.hash = postLink;
    if (anchor.isConnected) clearNotice();
  });
  copy.append(' ', anchor);
  toast.append(dismiss);
  anchor.focus();
}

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
    ${state.demo ? '<div class="demo-control"><label for="demo-role">บัญชีทดลอง</label><select id="demo-role"></select></div>' : ''}
    ${state.employee ? `<div class="employee-badge">${icon('profile')}<span>
      <strong>${esc(state.employee.name || state.user.display_name)}</strong>
      ${state.employee.employeeGroupName || state.employee.employeeGroup ? `<small>${esc(state.employee.employeeGroupName || state.employee.employeeGroup)}</small>` : ''}
    </span></div>` : ''}
    ${state.cm_enabled ? action('my-cm', 'สถิติ CM ของฉัน') : ''}
    ${['entra', 'google'].includes(state.auth) ? action('logout', 'ออกจากระบบ') : ''}</div></header>
    <div class="content">${state.demo ? `<div class="banner">${icon('info')}ข้อมูลทดลอง · ใช้สำหรับลองระบบ</div>` : ''}${view}
      ${page === 'report' ? '' : `<p class="page-foot">${textLink(link('report', { from: page }), 'พบปัญหาในหน้านี้? แจ้งปัญหา')}</p>`}</div>
  </main></div>`;
  document.title = (isSettings ? 'ตั้งค่าทีม' : allPages.find(([id]) => id === page)[2]) + ' · BAAI Team Hub';
  if (state.demo) {
    document.getElementById('demo-role').innerHTML = options([
      ['member', 'สมาชิก'], ['lead', 'หัวหน้าทีม'], ['admin', 'ผู้ดูแล'], ['colleague', 'สมาชิกคนที่ 2'],
    ], { 'demo-lead': 'lead', 'demo-admin': 'admin', 'demo-colleague': 'colleague' }[state.user.id] || 'member');
  }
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
}

async function loadExtra(url, element, content, sequence, errorHeading = '') {
  try {
    const result = await request(url);
    const target = sequence === routeRender && document.getElementById(element);
    if (target) {
      target.innerHTML = content(result);
      return target;
    }
  } catch (error) {
    const target = sequence === routeRender && document.getElementById(element);
    if (target) {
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

// Someone else saved first: keep what was typed, show theirs, and let the person decide.
async function showLatest(form, kind, endpoint, errorBox) {
  const id = decodeURIComponent(endpoint.split('/')[3] ?? '');
  const sources = {
    'topic-entry-save': () => request(topicBase()).then((data) => data.entries.find((item) => item.id === id)),
    'topic-profile-save': () => request(topicBase()).then((data) => data.profile),
    'topic-comment-save': () => request(topicBase()).then((data) => data.comments.find((item) => item.id === id)),
    proposal: () => request('/api/proposals/' + encodeURIComponent(id)),
    demand: () => request('/api/skills/' + encodeURIComponent(id)),
    'demand-confirm': () => request('/api/skills/' + encodeURIComponent(id)),
  };
  if (!sources[kind] || !form.elements.version?.value && kind !== 'topic-profile-save') return false;
  let latest;
  try {
    latest = await sources[kind]();
  } catch {
    return false;
  }
  if (!latest) return false;
  const values = { ...latest.details, ...latest };
  const lines = [...form.elements].filter((control) => control.name && control.type !== 'hidden' && !control.disabled && values[control.name])
    .map((control) => `${control.closest('.formgroup')?.querySelector('label')?.textContent.replace('*', '').trim() ?? control.name}: ${
      control.name === 'owner_id' ? memberName(values[control.name]) : values[control.name]}`);
  form.elements.version.value = latest.updated_at;
  errorBox.innerHTML = `<p><strong>มีคนบันทึกก่อนคุณ ข้อความของคุณยังอยู่ในฟอร์ม</strong></p>
    <p class="latest-version">${esc('ข้อมูลล่าสุดในระบบ' + (latest.updated_by_name ? ' โดย ' + latest.updated_by_name : '') + '\n' + lines.join('\n'))}</p>
    <p>ตรวจแล้วกด “บันทึก” อีกครั้งเพื่อบันทึกทับด้วยข้อมูลของคุณ</p>`;
  errorBox.hidden = false;
  errorBox.focus();
  return true;
}

function closeDialog() {
  if (saving) return;
  if (draftChanged && !window.confirm(discardQuestion)) return;
  modal.close();
}

const forms = {
  topic: topicForm,
  reply: replyForm,
  'knowledge-write': (type) => knowledgeEditor({}, type || 'insight'),
  'work-knowledge-write': openWorkKnowledge,
  bootstrap: () => formDialog('ตั้งค่าบัญชีผู้ดูแล', 'บัญชีนี้ได้รับอนุญาตให้เริ่มตั้งค่าทีม',
    field('display_name', 'ชื่อผู้ดูแล', '', { max: 100 }), '/api/bootstrap', 'bootstrap'),
  update: (id) => updateForm(state.periods.find((p) => p.id === id)),
  proposal: (id) => proposalForm(state.proposals.find((p) => p.id === id)),
  demand: (id) => demandForm(state.demands.find((d) => d.id === id)),
  'demand-confirm': (id) => confirmForm(state.demands.find((d) => d.id === id)),
  assessment: (id) => assessmentForm(state.demands.find((d) => d.id === id)),
  learning: (id) => learningForm(myLearning.find((record) => record.id === id)),
  'comment-edit': commentEditForm,
  'comment-delete': commentDeleteForm,
  site: (id) => siteForm(state.sites.find((site) => site.id === id), Boolean(id)),
  member: (id) => memberForm(config.members.find((m) => m.id === id), Boolean(id)),
  assign: (id) => assignmentForm(state.sites.find((site) => site.id === id)),
  period: (id) => periodForm(state.periods.find((p) => p.id === id)),
  'next-period': nextPeriodForm,
  event: eventDialog,
  evidence: evidenceDialog,
  'view-settings': viewDialog,
  'portfolio-card': portfolioCardForm,
  'portfolio-delete': deletePortfolioCard,
  shift: shiftForm,
  'followup-date': (id) => {
    updateForm(state.periods.find((p) => p.id === id));
    modal.querySelector('[name="followup_on"]').focus();
  },
  'portfolio-consult': (id) => helpForm('consult', id, { people: [{ id, display_name: portfolioData.owner.display_name }],
    skills: { must: [], nice: [] }, q: '', end: '' }),
  'help-consult': (id) => helpForm('consult', id),
  'help-assign': (id) => helpForm('assign', id),
  'help-move': helpMoveForm,
  'help-availability': availabilityForm,
  'score-rules': scoreRulesForm,
  'add-demand': (date) => demandForm({ starts_on: date, ends_on: date }),
  'add-period': (date) => periodForm({ starts_on: date, ends_on: date, due_at: new Date(date + 'T17:00:00+07:00').toISOString() }),
};

function applySearch(updateRoute = false) {
  const input = app.querySelector('[data-search-input]');
  if (!input) return;
  const query = input.value.trim().normalize('NFC').toLocaleLowerCase('th');
  const terms = query.split(/\s+/).filter(Boolean);
  const rows = app.querySelectorAll('[data-search-text]');
  let count = 0;
  for (const row of rows) {
    const text = row.dataset.searchText.normalize('NFC').toLocaleLowerCase('th');
    row.hidden = !terms.every((term) => text.includes(term));
    if (!row.hidden) count++;
  }
  const status = app.querySelector('[data-result-count]');
  // The list may still be loading; it is searched again once it arrives.
  if (!status) return;
  const message = `${count} รายการ`;
  if (status.textContent !== message) status.textContent = message;
  const noMatch = app.querySelector('[data-no-match]');
  if (noMatch) noMatch.hidden = count !== 0;
  input.parentElement.querySelector('button').hidden = !input.value;
  if (!updateRoute) return;

  const { page, params } = route();
  if (query) params.set('q', input.value.trim());
  else params.delete('q');
  history.replaceState(null, '', link(page, params));
  for (const anchor of app.querySelectorAll('[data-keep-search]')) {
    const next = new URLSearchParams(anchor.hash.split('?')[1]);
    if (params.has('q')) next.set('q', params.get('q'));
    else next.delete('q');
    anchor.href = link(page, next);
  }
}

document.addEventListener('input', (event) => {
  if (event.target.matches('[data-search-input]')) applySearch(true);
});

document.addEventListener('click', (event) => {
  if (event.target.closest('.skip')) {
    event.preventDefault();
    document.getElementById('main')?.focus();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!event.target.closest('.nav-more')) setMenu(false);
  if (!button) return;
  const { action: name, id } = button.dataset;
  if (name === 'nav-more') setMenu(button.getAttribute('aria-expanded') !== 'true');
  else if (name === 'clear-search') {
    const input = app.querySelector('[data-search-input]');
    input.value = '';
    applySearch(true);
    input.focus();
  }
  else if (name === 'logout') {
    button.disabled = true;
    void request('/auth/logout', {}).then(() => location.replace(workspaceLoginPath(null, 'signedout'))).catch((error) => {
      button.disabled = false;
      showNotice(error.message, true);
    });
  }
  else if (name === 'my-cm') void showCoachStats();
  else if (name === 'ask-author') {
    const box = document.getElementById('comment-body');
    box?.scrollIntoView({ block: 'center' });
    box?.focus();
  }
  else if (name === 'post-like') void toggleReaction(button, 'like');
  else if (name === 'post-bookmark') void toggleReaction(button, 'bookmark');
  else if (name === 'post-share') void sharePost(button);
  else if (name === 'trash') void trashDialog(id);
  else if (name === 'trash-restore') void restoreFromTrash(button);
  else if (['knowledge-edit', 'knowledge-archive', 'knowledge-merge'].includes(name)) {
    const sequence = routeRender;
    const openForm = { 'knowledge-edit': knowledgeEditor, 'knowledge-archive': knowledgeArchive, 'knowledge-merge': knowledgeMerge }[name];
    button.disabled = true;
    const data = name === 'knowledge-merge' ? knowledgeMergeTags() : request('/api/knowledge/' + encodeURIComponent(id));
    void data.then((result) => {
      button.disabled = false;
      if (sequence === routeRender && !modal.open) openForm(result);
    }).catch((error) => {
      button.disabled = false;
      if (sequence === routeRender) showNotice(error.message, true);
    });
  }
  else if (['topic-helpful', 'topic-status', 'topic-solution'].includes(name)) {
    const [operation, payload] = {
      'topic-helpful': ['helpful', { enabled: button.getAttribute('aria-pressed') !== 'true' }],
      'topic-status': ['status', { status: button.dataset.status }],
      'topic-solution': ['solution', { reply_id: button.dataset.replyId, accepted: button.dataset.accepted === 'true' }],
    }[name];
    const again = `[data-action="${name}"][data-id="${CSS.escape(id)}"]` +
      (button.dataset.replyId ? `[data-reply-id="${CSS.escape(button.dataset.replyId)}"]` : '');
    button.disabled = true;
    void request('/api/community/' + encodeURIComponent(id) + '/' + operation, payload)
      .then(() => {
        pendingFocus = again;
        render();
        if (operation === 'solution') showNotice(payload.accepted ? 'เลือกคำตอบที่ช่วยได้แล้ว' : 'ยกเลิกการเลือกคำตอบแล้ว');
      }).catch((error) => { button.disabled = false; showNotice(error.message, true); });
  }
  else if (name === 'close') closeDialog();
  else if (name === 'knowledge-preview-back' && !saving) switchKnowledgePreview(button.form, false);
  else if (name === 'retry') void refresh(true);
  else if (name === 'demo-admin') {
    button.disabled = true;
    void request('/__demo', { role: 'admin' }).then(() => refresh(true)).catch((error) => {
      button.disabled = false;
      showNotice(error.message, true);
    });
  }
  else if (name === 'render') render();
  else if (forms[name]) forms[name](id);
});

document.addEventListener('change', async (event) => {
  const control = event.target;
  if (control.id === 'demo-role') {
    const previous = route();
    control.disabled = true;
    try {
      await request('/__demo', { role: control.value });
      if (!await refresh()) return;
      if (previous.params.has('settings') && !isManager()) location.hash = '#overview';
    } catch (error) {
      render();
      showNotice(error.message, true);
    }
  } else if (control.dataset.filter) {
    const { page, params } = route();
    params.delete('id');
    if (control.value) params.set(control.dataset.filter, control.value);
    else params.delete(control.dataset.filter);
    pendingFocus = '#' + control.id;
    location.hash = link(page, params);
  } else if (control.name === 'needs_followup') {
    syncFollowup(control.form);
  } else if (control.name === 'type' && control.form?.dataset.kind === 'knowledge-write') {
    syncKnowledgeGuidance(control.form);
  }
});

modal.addEventListener('input', (event) => {
  draftChanged = true;
  const control = event.target;
  if (control.form?.dataset.kind === 'knowledge-write' && control.hasAttribute('aria-invalid')) {
    setKnowledgeFieldError(control);
  }
});
modal.addEventListener('cancel', (event) => { event.preventDefault(); closeDialog(); });
modal.addEventListener('close', () => { draftChanged = false; });
window.addEventListener('beforeunload', (event) => {
  if (modal.open && draftChanged) event.preventDefault();
});
window.addEventListener('hashchange', (event) => {
  if (modal.open) {
    // pushState puts the form's page back without another hashchange.
    if (saving || (draftChanged && !window.confirm(discardQuestion))) {
      history.pushState(null, '', event.oldURL);
      return;
    }
    draftChanged = false;
    modal.close();
  }
  if (portfolioDraft?.dirty && !location.hash.includes('edit=') && !window.confirm(discardQuestion)) {
    history.pushState(null, '', event.oldURL);
    return;
  }
  if (state && location.pathname !== '/login') render(true);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || modal.open) return;
  const button = app.querySelector('.nav-more[aria-expanded="true"]');
  if (!button) return;
  setMenu(false);
  button.focus();
});
app.addEventListener('submit', (event) => {
  const { target } = event;
  if (target.dataset.commentForm) {
    event.preventDefault();
    void submitComment(target);
    return;
  }
  if (target.dataset.trashFilter) {
    event.preventDefault();
    const params = new URLSearchParams(target.dataset.trashFilter === 'team' ? { scope: 'team' } : {});
    for (const [key, value] of new FormData(target)) {
      if (value.trim()) params.set(key, value.trim());
    }
    const destination = link('trash', params);
    if (location.hash === destination) render(true);
    else location.hash = destination;
    return;
  }
  const knowledgePage = target.dataset.knowledgeSearch;
  if (knowledgePage) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(target)) {
      if (value.trim()) params.set(key, value.trim());
    }
    const destination = link(knowledgePage, params);
    if (location.hash === destination) render(true);
    else location.hash = destination;
    return;
  }
  if (target.id !== 'community-search') return;
  event.preventDefault();
  const { params } = route();
  const query = new FormData(target).get('q').trim();
  params.delete('page');
  if (query) params.set('q', query);
  else params.delete('q');
  location.hash = link('community', params);
});

modal.addEventListener('change', (event) => {
  if (event.target.name === 'title' && event.target.form.querySelector('[data-similar]')) void suggestSimilar(event.target);
});
// Closing a dialog by following a link inside it, such as an existing topic.
modal.addEventListener('click', (event) => {
  if (!event.target.closest('[data-similar] a')) return;
  draftChanged = false;
  modal.close();
});

modal.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saving) return;
  const form = event.target;
  const { kind, endpoint } = form.dataset;
  if (kind.startsWith('admin-')) return void admSubmit(form);
  if (kind === 'note') return void submitNote(form);
  let body = Object.fromEntries(new FormData(form));
  for (const checkbox of form.querySelectorAll('input[type="checkbox"]')) body[checkbox.name] = checkbox.checked;
  if (kind === 'assessment') body.level = Number(body.level);
  if (kind === 'assignment') body.assigned = body.assignment === 'add';
  if (kind === 'member' && body.google_email) body.identity_subject = 'google:' + body.google_email.trim();
  const submit = event.submitter || form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.formerror');
  errorBox.hidden = true;
  if (form.querySelector('[data-evidence-editor]')) {
    const items = evidenceItems(form);
    if (!items) {
      errorBox.textContent = 'มีไฟล์ที่ยังอัปโหลดไม่เสร็จหรือไม่สำเร็จ ลองใหม่หรือเอาออกก่อนบันทึก';
      errorBox.hidden = false;
      errorBox.focus();
      return;
    }
    body[kind === 'card' ? 'evidence' : 'items'] = items;
  }
  if (form.querySelector('[data-mention-ids]')) body.mentions = mentionsIn(form, body.body);
  if (body.expected_json !== undefined) body.expected = JSON.parse(body.expected_json);
  if (kind === 'shift') body.days = Number(body.days);
  let knowledgeFields;
  if (kind === 'knowledge-write') {
    body = knowledgeWriteBody(body, submit.value);
    if (!validateKnowledgeWrite(form, body)) return;
    if (body.status === 'preview') {
      knowledgePreview(form, body);
      return;
    }
    knowledgeFields = form.querySelector('.form-scroll');
    knowledgeFields.inert = true;
  }
  const submitText = submit.textContent;
  const submitButtons = form.querySelectorAll('[type="submit"]');
  saving = true;
  submitButtons.forEach((button) => { button.disabled = true; });
  submit.textContent = 'กำลังบันทึก…';
  form.setAttribute('aria-busy', 'true');
  try {
    const saved = await request(endpoint, body);
    let message = 'บันทึกสำเร็จ';
    let postLink = '';
    // Editing from the calendar or home stays there.
    const stay = ['admin', 'calendar', 'overview'].includes(route().page) && ['update', 'demand'].includes(kind);
    const destination = stay ? undefined : { update: 'ctc', proposal: 'ndp', demand: 'skills', assessment: 'skills',
      topic: 'community', reply: 'community' }[kind];
    const done = { 'help-new': 'ส่งคำขอแล้ว ติดตามได้ที่ “คำขอที่ส่ง”', 'help-move': 'สถานะคำขอ', 'help-availability': 'ความพร้อมของคุณ',
      'score-rules': 'กติกาคะแนน', card: 'ผลงาน', evidence: 'ไฟล์แนบ', shift: `เลื่อนกำหนดส่ง ${saved.changed} รอบ`,
      'topic-entry-save': 'ข้อมูลในหัวข้อ', 'topic-comment-save': 'ความคิดเห็น', 'topic-profile-save': 'ข้อมูลไซต์',
      'demand-confirm': 'ยืนยันช่วงใช้จริงแล้ว', period: 'รอบรายงาน', demand: 'หัวข้อและช่วงที่ต้องใช้ทักษะ', update: 'รายงานและวันติดตาม' }[kind];
    if (done) message = 'บันทึกสำเร็จ · ' + done;
    // Land on what was just written.
    const added = { 'topic-entry-save': ['updates', 'e-'], 'topic-comment-save': ['chat', 'c-'] }[kind];
    if (added) history.replaceState(null, '', topicHref({ section: added[0], item: added[1] + saved.id }));
    if (destination) {
      const itemId = kind === 'update' ? decodeURIComponent(endpoint.split('/')[3]) : saved.id;
      const params = destination === 'community' ? route().params : new URLSearchParams();
      params.set('id', itemId);
      if (kind === 'reply' || kind === 'topic') params.delete('replies');
      if (kind === 'update') params.set('site', state.periods.find((p) => p.id === itemId).site_id);
      history.replaceState(null, '', link(destination, params));
    }
    if (kind === 'site' && route().page === 'ctc') {
      history.replaceState(null, '', link('ctc', { site: saved.id }));
    }
    if (kind === 'knowledge-write') {
      const { page, params } = route();
      const destination = body.status === 'draft' ? 'my-knowledge' : page === 'aar' && body.type === 'aar' ? 'aar' : 'knowledge';
      const next = destination === page ? params : new URLSearchParams();
      next.set('id', saved.id);
      postLink = link(destination, next);
      history.replaceState(null, '', postLink);
      message = body.status === 'draft' ? 'บันทึกฉบับร่างแล้ว' :
        submitText === 'เผยแพร่' ? 'เผยแพร่ความรู้แล้ว' : 'บันทึกการแก้ไขแล้ว';
    } else if (kind === 'knowledge-archive') {
      const { params } = route();
      history.replaceState(null, '', link('knowledge', { status: 'archived', id: params.get('id') }));
      message = 'จัดเก็บโพสต์แล้ว';
    } else if (kind === 'comment-delete') {
      message = 'ลบความคิดเห็นแล้ว';
    } else if (kind === 'trash') {
      afterTrash(body.id);
      message = 'ย้ายไปถังขยะแล้ว กู้คืนได้จากหน้าถังขยะ';
    } else if (kind === 'knowledge-merge') {
      const { params } = route();
      if (params.get('tag') === body.from) {
        params.set('tag', body.to);
        params.delete('page');
        history.replaceState(null, '', link('knowledge', params));
      }
      message = 'รวมแท็กแล้ว';
    }
    draftChanged = false;
    modal.close();
    const refreshed = await refresh(true);
    showNotice(refreshed ? message : 'บันทึกสำเร็จ แต่โหลดข้อมูลล่าสุดไม่สำเร็จ', !refreshed, postLink, !postLink || submitText === 'เผยแพร่');
  } catch (error) {
    if (knowledgeFields) {
      knowledgeFields.inert = false;
      if (showKnowledgeWriteError(form, error)) return;
    }
    if (error.status === 409 && await showLatest(form, kind, endpoint, errorBox)) return;
    errorBox.textContent = knowledgeFields && !error.status
      ? 'บันทึกไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองบันทึกอีกครั้ง'
      : error.message;
    errorBox.insertAdjacentHTML('beforeend', expiredSessionLink(error));
    errorBox.hidden = false;
    errorBox.focus();
  } finally {
    saving = false;
    submitButtons.forEach((button) => { button.disabled = false; });
    submit.textContent = submitText;
    form.removeAttribute('aria-busy');
    if (knowledgeFields) knowledgeFields.inert = false;
  }
});

void refresh();
