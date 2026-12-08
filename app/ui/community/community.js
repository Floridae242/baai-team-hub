const communityCategories = {
  question: { title: 'ถาม–ตอบ', description: 'ขอคำแนะนำจากเพื่อนร่วมทีม', icon: 'discussion' },
  knowledge: { title: 'แชร์ความรู้', description: 'เล่าวิธีทำงานและบทเรียนที่นำไปใช้ได้', icon: 'document' },
  idea: { title: 'ไอเดีย', description: 'ชวนคุยเรื่องที่จะลองทำด้วยกัน', icon: 'idea' },
};

function communityEndpoint(params) {
  const id = params.get('id');
  const query = new URLSearchParams();
  for (const key of id ? ['replies'] : ['category', 'resolution', 'answers', 'q', 'page']) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  return '/api/community' + (id ? '/' + encodeURIComponent(id) : '') + (query.size ? '?' + query : '');
}

function community(params) {
  const loading = '<div id="community-content" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดกระทู้…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
  if (params.has('id')) return heading('ชุมชน BAAI', 'อ่านและตอบกระทู้ของทีม') + loading;
  return `<header class="community-hero">
    <div><h1 tabindex="-1">ชุมชน BAAI</h1>
      <p>ถาม แชร์ความรู้ และชวนเพื่อนร่วมทีมต่อยอดไอเดีย</p>
      ${action('topic', 'ตั้งกระทู้ใหม่', '', 'primary')}
    </div><div class="community-hero-art">${mascot('ndp', true)}</div>
  </header>${loading}`;
}

function communityTopicLink(topic, params) {
  const next = new URLSearchParams(params);
  next.set('id', topic.id);
  next.delete('replies');
  return link('community', next);
}

function communityRow(topic, params) {
  const category = communityCategories[topic.category];
  return `<article class="forum-row">
    <span class="forum-avatar" aria-hidden="true">${esc(Array.from(topic.author_name)[0] || '')}</span>
    ${postMenu('topic', topic)}
    <div class="forum-summary">
      <div class="forum-labels">${pill(category.title, topic.category)}${topic.solution_reply_id ? pill('มีคำตอบที่ช่วยได้', 'green', 'status-success') : ''}
        ${topic.status === 'closed' ? pill('ปิดรับคำตอบ') : ''}${topic.pinned_at ? pill('ปักหมุด', 'blue') : ''}
        ${topic.hidden_at ? pill('ซ่อนอยู่ · เห็นเฉพาะผู้ดูแลและหัวหน้าทีม', 'red') : ''}</div>
      <h3><a href="${esc(communityTopicLink(topic, params))}">${esc(topic.title)}</a></h3>
      ${topic.body ? `<p class="forum-excerpt">${esc(topic.body)}</p>` : ''}
      <div class="forum-meta"><span>${esc(topic.author_name)}</span><span>${esc(timeLabel(topic.last_activity_at))}</span></div>
    </div>
    <div class="forum-counts">
      <span>${icon('discussion')}${topic.reply_count} คำตอบ</span>
      ${params && topic.solution_reply_id ? textLink(link('community', { id: topic.id, focus: 'solution' }), 'ไปที่คำตอบที่เลือก') : ''}
      ${topic.helpful_count ? `<span>${icon('status-success')}${topic.helpful_count} เป็นประโยชน์</span>` : ''}
    </div>
  </article>`;
}

function communityPagination(params, page, hasMore, key) {
  if (page === 1 && !hasMore) return '';
  const pageLink = (value, label) => {
    const next = new URLSearchParams(params);
    if (value === 1) next.delete(key);
    else next.set(key, value);
    return buttonLink(link('community', next), label);
  };
  return `<nav class="forum-pages" aria-label="เปลี่ยนหน้า">
    ${page > 1 ? pageLink(page - 1, 'หน้าก่อน') : ''}<span>หน้า ${page}</span>
    ${hasMore ? pageLink(page + 1, 'หน้าถัดไป') : ''}</nav>`;
}

function communityList(data, params) {
  const current = params.get('category') || '';
  const query = params.get('q') || '';
  const links = [['', { title: 'ทุกหมวด', icon: 'dashboard' }], ...Object.entries(communityCategories)]
    .map(([key, category]) => {
      const next = new URLSearchParams(params);
      next.delete('page');
      if (key !== 'question') next.delete('resolution');
      if (key) next.set('category', key);
      else next.delete('category');
      return `<a href="${esc(link('community', next))}"${key === current ? ' aria-current="true"' : ''}>
        ${icon(category.icon)}<span><strong>${category.title}</strong>${category.description ? `<small>${category.description}</small>` : ''}</span></a>`;
    }).join('');
  const filters = `<form class="forum-search" id="community-search">
    <div><label for="community-q">ค้นหากระทู้</label>
    <input id="community-q" type="search" name="q" maxlength="120" value="${esc(query)}" placeholder="หัวข้อหรือข้อความในกระทู้"></div>
    <button type="submit" class="btn secondary">${icon('search')}ค้นหา</button>
  </form>`;
  const resolution = params.get('resolution') || '';
  const solutionFilters = current === 'question' ? `<nav class="filter-links forum-resolution" aria-label="สถานะคำตอบ">
    ${[['', 'คำถามทั้งหมด'], ['unresolved', 'รอคำตอบที่ช่วยได้'], ['resolved', 'มีคำตอบที่ช่วยได้']].map(([key, label]) => {
      const next = new URLSearchParams(params);
      next.delete('page');
      if (key) next.set('resolution', key);
      else next.delete('resolution');
      return `<a href="${esc(link('community', next))}"${key === resolution ? ' aria-current="true"' : ''}>${label}</a>`;
    }).join('')}</nav>` : '';
  const body = data.topics.map((topic) => communityRow(topic, params)).join('') || empty(params.toString() ? 'ไม่พบกระทู้ตามตัวกรองนี้' : 'ยังไม่มีกระทู้ กด “ตั้งกระทู้ใหม่” เพื่อเริ่ม', true);
  return `<div class="community-layout">
    <div class="community-feed">${filters}${answerFilters(data, params)}${solutionFilters}${panel('กระทู้ล่าสุด', body + communityPagination(params, data.page, data.has_more, 'page'), '', 'discussion')}</div>
    <aside class="forum-rail panel"><header class="panelhead"><h2>หมวดกระทู้</h2></header><nav aria-label="หมวดกระทู้">${links}</nav></aside>
  </div>`;
}

function communityThread(data, params) {
  const { topic, replies, solution } = data;
  const back = new URLSearchParams(params);
  back.delete('id');
  back.delete('replies');
  const canModerate = ['lead', 'admin'].includes(state.user.role);
  const status = topic.status === 'open' ? 'closed' : 'open';
  const topicActions = `<div class="row-actions forum-actions">
    <button type="button" class="btn secondary" data-action="topic-helpful" data-id="${esc(topic.id)}"
      aria-pressed="${Boolean(topic.helpful_by_me)}">${icon('status-success')}เป็นประโยชน์ <span>${topic.helpful_count}</span></button>
    ${topic.status === 'open' ? action('reply', 'เขียนคำตอบ', topic.id, 'primary') : pill('ปิดรับคำตอบแล้ว')}
    ${findHelpButton('community', topic.id)}
    ${canModerate ? `<button type="button" class="btn secondary" data-action="topic-status" data-id="${esc(topic.id)}" data-status="${status}">
      ${status === 'closed' ? 'ปิดรับคำตอบ' : 'เปิดรับคำตอบอีกครั้ง'}</button>` : ''}
  </div>${sourceRequests('community', topic.id)}`;
  const canChoose = topic.category === 'question' && topic.author_id === state.user.id;
  const replyRow = (reply, marked = false) => `<article class="forum-reply${marked ? ' forum-reply-solution' : ''}">
    <div class="forum-meta"><strong>${personLink(reply.author_id, reply.author_name)}</strong><span>${esc(timeLabel(reply.created_at))}</span></div>
    <p class="forum-body">${esc(reply.body)}</p>
    ${canChoose ? `<div class="row-actions">
      <button type="button" class="btn secondary" data-action="topic-solution" data-id="${esc(topic.id)}"
        data-reply-id="${esc(reply.id)}" data-accepted="${!marked}">
        ${marked ? 'ยกเลิกการเลือกคำตอบ' : 'เลือกเป็นคำตอบที่ช่วยได้'}</button></div>` : ''}
    <div class="row-actions">${managerTrash('reply', reply.id, 'ลบคำตอบ')}</div></article>`;
  const replyRows = replies.filter((reply) => reply.id !== solution?.id).map((reply) => replyRow(reply)).join('');
  const otherReplies = replyRows || empty(solution ? 'ไม่มีคำตอบอื่นในหน้านี้' : 'ยังไม่มีคำตอบในกระทู้นี้');
  return `<div class="forum-thread">
    ${buttonLink(link('community', back), 'กลับไปยังกระทู้ทั้งหมด')}
    ${panel(topic.title, `<div class="section-body">
      ${postMenu('topic', topic)}
      <div class="forum-labels">${pill(communityCategories[topic.category].title, topic.category)}</div>
      <div class="forum-meta"><strong>${personLink(topic.author_id, topic.author_name)}</strong><span>${esc(timeLabel(topic.created_at))}</span></div>
      <p class="forum-body">${esc(topic.body)}</p>${topicActions}</div>`, '', 'discussion')}
    ${solution ? panel('คำตอบที่เจ้าของกระทู้เลือก', replyRow(solution, true), '', 'status-success') : ''}
    ${panel(`คำตอบล่าสุด · ${topic.reply_count}`, otherReplies + communityPagination(params, data.page, data.has_more, 'replies'))}
  </div>`;
}

function topicForm() {
  formDialog('ตั้งกระทู้ใหม่', 'กระทู้นี้เปิดให้สมาชิกในทีม BAAI อ่านและตอบ',
    select('category', 'หมวดกระทู้', '', Object.entries(communityCategories).map(([key, category]) => [key, category.title]), { placeholder: 'เลือกหมวด' }) +
    field('title', 'หัวข้อ', '', { max: 150 }) +
    field('body', 'ข้อความ', '', { type: 'textarea', max: 6000, hint: 'ใส่บริบทที่ช่วยให้เพื่อนร่วมทีมเข้าใจและตอบได้ตรงเรื่อง' }),
    '/api/community', 'topic');
}

function replyForm(id) {
  formDialog('เขียนคำตอบ', '', area('body', 'คำตอบ', '', true),
    '/api/community/' + encodeURIComponent(id) + '/reply', 'reply');
}

async function showCoachStats() {
  modalContent.innerHTML = `<div class="modalhead"><h2 id="dialog-title" tabindex="-1" autofocus>สถิติ Coach &amp; Mentor ของฉัน</h2>
    <button type="button" class="close" data-action="close" aria-label="ปิดหน้าต่าง">${icon('close')}</button></div>
    <div class="form-scroll cm-stats" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดสถิติ…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>`;
  const body = modalContent.querySelector('.cm-stats');
  modal.showModal();
  try {
    const data = await request('/api/me/cm-stats');
    if (!modal.open || !body.isConnected) return;
    if (!data.available) {
      body.innerHTML = empty('ไม่พบสถิติ Coach & Mentor ของคุณ');
      return;
    }
    const { periodFrom, periodTo } = data;
    const period = periodFrom && periodTo ? dateLabel(periodFrom) + ' – ' + dateLabel(periodTo) : 'Hub ยังไม่ได้ระบุช่วงข้อมูล';
    const levels = { good: 'ดี', fair: 'ปานกลาง', low: 'ต่ำ' };
    const roles = Object.entries({ coach: 'Coach', mentor: 'Mentor', coachee: 'Coachee', mentee: 'Mentee' });
    body.innerHTML = `<p class="sub">ช่วงข้อมูล ${esc(period)}</p>
      <dl>${roles.map(([key, label]) => {
        const item = data.roles[key];
        const coverage = item.coveragePct === null ? (item.sessions === null ? 'ยังไม่มีข้อมูล' : 'ไม่มีคู่ในบทบาทนี้') :
          `คุยแล้ว ${item.coveragePct}% ของคู่`;
        return `<div><dt>${label}</dt><dd>${item.sessions === null ? '' : `${item.sessions} นัด · `}${coverage}
          ${item.rating ? pill(levels[item.rating]) : ''}</dd></div>`;
      }).join('')}</dl>`;
  } catch (error) {
    if (modal.open && body.isConnected) body.innerHTML = `<p role="alert">${esc(error.message)}</p>`;
  }
}

// Drawn by React (web/community); `communityList` and `communityThread` above are the old screen.
const loadCommunity = (params, sequence) => loadReactSection({
  name: 'community', label: 'ชุมชน', url: communityEndpoint(params), element: 'community-content', sequence,
  legacy: (data) => params.has('id') ? communityThread(data, params) : communityList(data, params), loading: 'กำลังโหลดกระทู้…',
  mount: (element, data, onError) => reactPages.mountCommunity(element, {
    data, query: params.toString(), user: { id: state.user.id, role: state.user.role }, requests: state.requests,
    openPortfolios: state.members.filter((member) => member.portfolio_open).map((member) => member.id), personHref,
  }, onError),
});
