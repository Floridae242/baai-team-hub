const knowledgePages = ['knowledge', 'aar', 'my-knowledge'];
const knowledgeTypes = {
  insight: ['Insight', 'เกิดอะไรขึ้น · ลองทำอะไร · คนอื่นนำไปใช้อย่างไร'],
  research: ['Research', 'คำถามที่ศึกษา · สิ่งที่พบ · แหล่งอ้างอิง · คำถามที่ยังเปิดอยู่'],
  poc: ['POC', 'สมมติฐาน · วิธีทดลอง · ผล · ข้อจำกัด · ขั้นถัดไป'],
  aar: ['AAR', 'ตั้งใจทำอะไร · เกิดอะไรจริง · อะไรทำได้ดี · อะไรควรปรับ · ครั้งหน้าจะทำอะไรต่างออกไป'],
};
const knowledgeTypeOptions = Object.entries(knowledgeTypes).map(([type, [label]]) => [type, label]);
const knowledgeSourceOptions = [['ctc', 'CTC'], ['ndp', 'NDP']];
const shareKnowledge = (type = '') => action('knowledge-write', 'แชร์ความรู้', type, 'primary');
const knowledgeListKeys = ['q', 'type', 'tag', 'source', 'author', 'month', 'status', 'saved', 'page'];
const knowledgeStatus = { draft: ['ฉบับร่าง', 'orange'], archived: ['จัดเก็บแล้ว', 'gray'], published: ['เผยแพร่แล้ว', 'green'] };
const knowledgeTypeColors = { insight: 'green', research: 'blue', poc: 'orange' };
const knowledgeTypeLabel = (type) => knowledgeTypes[type]?.[0] || type;

function knowledgeQuery(page, params) {
  const query = new URLSearchParams();
  for (const key of knowledgeListKeys) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  if (page === 'aar') query.set('type', 'aar');
  if (page === 'my-knowledge') query.set('mine', '1');
  return query;
}

function knowledgeEndpoint(page, params) {
  const id = params.get('id');
  if (id) return '/api/knowledge/' + encodeURIComponent(id);
  const query = knowledgeQuery(page, params);
  return '/api/knowledge' + (query.size ? '?' + query : '');
}

const knowledgeLoading = (message) => `<div class="knowledge-loading" role="status">
  <p class="sub">${esc(message)}</p>
  <div class="knowledge-skeleton" aria-hidden="true">
    <div><span></span><span></span><span></span></div>
    <div><span></span><span></span><span></span></div>
  </div>
</div>`;
const knowledgeSearchField = (query = '') => `<div class="knowledge-query">
  <label for="knowledge-query">ค้นหาความรู้</label>
  <div class="knowledge-query-input">${icon('search')}<input type="search" id="knowledge-query" name="q"
    value="${esc(query)}" maxlength="120" placeholder="${matchMedia('(max-width: 480px)').matches ?
      'ค้นจากปัญหาหรือเครื่องมือ' : 'ค้นจากปัญหา เครื่องมือ โปรเจกต์ หรือรหัสไซต์'}"></div></div>`;

function knowledgeWelcome(afterSearch = '') {
  return `<section class="knowledge-welcome" aria-labelledby="knowledge-welcome-title">
    <div class="knowledge-welcome-copy"><h2 id="knowledge-welcome-title">ค้นบทเรียนและวิธีทำงานของทีม</h2>
      <form data-knowledge-search="knowledge" role="search">
        ${knowledgeSearchField()}<button type="submit" class="btn primary">ค้นหา</button>
      </form>
      <div class="row-actions">${shareKnowledge()}${buttonLink(link('aar'), 'อ่านบทเรียน AAR', 'secondary', 'reporting-period')}</div>
    </div>
    <div class="knowledge-welcome-art">${twilightScene('knowledge-welcome-scene')}</div>
  </section>
  ${afterSearch}
  <div class="knowledge-recent" id="knowledge-recent">${knowledgeLoading('กำลังโหลดความรู้ล่าสุด…')}</div>
  ${state.user.role !== 'member' ? '<div id="knowledge-metrics"></div>' : ''}`;
}

const workKnowledgeCopy = {
  ctc: {
    title: 'บทเรียนจากไซต์ CTC',
    context: 'แชร์วิธีแก้ปัญหา ข้อควรระวัง หรือ AAR จากงานดูแลลูกค้าเดิม เพื่อให้คนเริ่มงานถัดไปนำไปใช้ต่อได้',
    actions: [['insight', 'แชร์ Insight จากไซต์'], ['aar', 'เขียน AAR จากไซต์'], ['round', 'สร้าง AAR ร่วมกันจากไซต์']],
  },
  ndp: {
    title: 'สิ่งที่ค้นคว้าและทดลองใน NDP',
    context: 'แชร์สิ่งที่พบจากการค้นคว้าและทดลอง พร้อมข้อจำกัด วิธีนำมาใช้กับทีม หรือโอกาสต่อยอดกับลูกค้า',
    actions: [['research', 'แชร์ Research'], ['poc', 'แชร์ผล POC']],
  },
};

function workKnowledge(source, site) {
  const copy = workKnowledgeCopy[source];
  const query = new URLSearchParams({ source });
  if (site) query.set('q', site.site_code);
  const create = copy.actions.map(([type, title], index) => {
    const context = new URLSearchParams({ source, type });
    if (site) context.set('site', site.id);
    return action('work-knowledge-write', title, context.toString(), index === 0 ? 'primary' : 'secondary');
  }).join('');
  const list = textLink(link('knowledge', query), site ? 'ค้นบทเรียนด้วยรหัสไซต์' : 'ดูทั้งหมดในคลังความรู้');
  return `<section class="panel work-knowledge" aria-labelledby="work-knowledge-title">
    <header class="panelhead"><h2 id="work-knowledge-title">${icon('document')}${copy.title}</h2>${list}</header>
    <div class="section-body">
      ${site ? `<p class="work-knowledge-site">ไซต์ ${esc(site.site_code)} · ${esc(site.name)}</p>` : ''}
      <p class="sub">${copy.context}</p>
      <div class="row-actions">${create}</div>
      <div id="work-knowledge-posts" data-query="${esc(query.toString())}">
        ${knowledgeLoading('กำลังโหลดเรื่องที่แชร์ล่าสุด…')}
      </div>
    </div>
  </section>`;
}

function workKnowledgePosts({ posts }, query) {
  if (!posts.length) return empty('ยังไม่มีบทเรียนที่ตรงกับรายการนี้');
  return `<div class="knowledge-card-grid">${posts.slice(0, 3)
    .map((post) => knowledgeCard(post, 'knowledge', query, 'h3')).join('')}</div>`;
}

function openWorkKnowledge(value) {
  const params = new URLSearchParams(value);
  const source = params.get('source');
  const type = params.get('type');
  if (!Object.hasOwn(workKnowledgeCopy, source) ||
    !workKnowledgeCopy[source].actions.some(([allowed]) => allowed === type)) return;
  const site = source === 'ctc' && state.sites.find((item) => item.id === params.get('site'));
  if (type === 'round') {
    aarRoundForm(site ? { project: site.name, company: site.customer_name, site_id: site.id } : {});
    return;
  }
  knowledgeEditor({ source, context: site ? 'ไซต์ ' + site.site_code : '' }, type);
}

function recentKnowledge({ posts }) {
  const list = posts.slice(0, 3).map((post) => knowledgeCard(post, 'knowledge', new URLSearchParams(), 'h3'));
  if (!list.length) {
    return panel('แชร์ล่าสุด', empty('ยังไม่มีโพสต์ที่เผยแพร่ ลองแชร์สิ่งที่ทีมจะนำไปใช้ต่อได้', true), '', 'document');
  }
  return `<section aria-labelledby="knowledge-recent-title">
    <div class="knowledge-section-header"><h2 id="knowledge-recent-title">แชร์ล่าสุด</h2>
      ${textLink(link('knowledge'), 'ไปที่คลังความรู้')}</div>
    <div class="knowledge-card-grid">${list.join('')}</div>
  </section>`;
}

function knowledgeView(page, params) {
  if (params.has('id')) {
    return `<div id="knowledge-content">${heading('กำลังโหลดโพสต์…', '', textLink(knowledgeBack(page, params), 'กลับไปยังรายการ'))}</div>`;
  }
  const title = pages.find(([id]) => id === page)[2];
  const help = {
    knowledge: 'ค้นวิธีทำงาน งานทดลอง และบทเรียนที่เพื่อนร่วมทีมแชร์',
    aar: 'บทเรียนจากการทบทวนหลังจบงาน (After Action Review)',
    'my-knowledge': 'ดูและแก้ไขฉบับร่างหรือโพสต์ที่คุณเผยแพร่',
  };
  // Shared rounds live beside the share button, so the search stays where it was.
  const share = shareKnowledge(page === 'aar' ? 'aar' : '');
  const together = page !== 'aar' ? share : `<div class="row-actions">${share}${action('aar-new', 'สร้าง AAR ร่วมกัน')}</div>`;
  return heading(title, help[page], together, '', page === 'aar' ? 'aar' : '') +
    `<div id="knowledge-content">${knowledgeLoading('กำลังโหลดคลังความรู้…')}</div>` +
    (page === 'aar' ? `<p class="aar-mine">${textLink(link('aar-round'), 'รอบ AAR ของฉัน')}</p>` : '');
}

function knowledgeDetailLink(page, params, id) {
  const next = new URLSearchParams(params);
  next.set('id', id);
  return link(page, next);
}

function knowledgeBack(page, params) {
  const next = new URLSearchParams(params);
  next.delete('id');
  return link(page, next);
}

function knowledgeTags(tags) {
  return tags.length ? `<ul class="knowledge-tags" aria-label="แท็ก">${tags.map((tag) =>
    `<li><a href="${esc(link('knowledge', { tag }))}">${esc(tag)}</a></li>`).join('')}</ul>` : '';
}

function knowledgePerson(id, name) {
  return id ? `<a href="${esc(link('knowledge', { author: id }))}">${esc(name)}</a>` : esc(name);
}

// A result says where the lesson came from and who to ask, when its author gave either.
const knowledgeLesson = (post) => !(post.context || post.contact_name) ? '' :
  `<p class="knowledge-lesson">${post.context ? `<span>${esc(post.context)}</span>` : ''}${post.contact_name ? `<span>ถามต่อ: ${knowledgePerson(post.contact_id, post.contact_name)}</span>` : ''}</p>`;

// The small format of AAR text; the new screen's twin is web/shared/rich.tsx.
function richText(copy) {
  const inline = (text) => esc(text).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  const groups = [];
  for (const line of copy.split('\n')) {
    const kind = line.startsWith('## ') ? 'h3' : line.startsWith('- ') ? 'ul' : 'p';
    const text = kind === 'h3' ? line.slice(3) : kind === 'ul' ? line.slice(2) : line;
    if (kind !== 'h3' && groups.at(-1)?.kind === kind) groups.at(-1).lines.push(text);
    else groups.push({ kind, lines: [text] });
  }
  return groups.map(({ kind, lines }) => kind === 'h3' ? `<h3>${inline(lines[0])}</h3>` :
    kind === 'ul' ? `<ul class="knowledge-list-items">${lines.map((line) => `<li>${inline(line)}</li>`).join('')}</ul>` :
      `<p class="knowledge-prose">${inline(lines.join('\n'))}</p>`).join('');
}

function knowledgeCard(post, page, params, titleTag = 'h2') {
  return `<article class="knowledge-card">
    ${postMenu('knowledge', post)}
    <div class="knowledge-card-labels">
      ${pill(knowledgeTypeLabel(post.type), knowledgeTypeColors[post.type])}
      ${post.source ? pill(post.source.toUpperCase()) : ''}
      ${post.status === 'published' ? '' : pill(...knowledgeStatus[post.status])}
    </div>
    <${titleTag}><a href="${esc(knowledgeDetailLink(page, params, post.id))}">${esc(post.title)}</a></${titleTag}>
    ${post.summary ? `<p class="knowledge-summary">${esc(post.summary)}</p>` : ''}
    ${knowledgeTags(post.tags)}
    ${knowledgeLesson(post)}
    <p class="knowledge-meta">โดย ${knowledgePerson(post.author_id, post.author_name)} · แก้ไข ${esc(dateLabel(post.updated_at))}</p>
  </article>`;
}

const knowledgeChipOrder = ['aar', 'insight', 'research', 'poc'];

// The type is chosen with links, so the choice is in the address and survives going back.
function knowledgeTypeChips(page, params) {
  const current = params.get('type') || '';
  const chip = (value, label) => {
    const next = new URLSearchParams(params);
    if (value) next.set('type', value); else next.delete('type');
    next.delete('page');
    return `<a href="${esc(link(page, next))}"${current === value ? ' aria-current="true"' : ''}>${esc(label)}</a>`;
  };
  return `<nav class="knowledge-chips" aria-label="ประเภทเนื้อหา">${chip('', 'ทั้งหมด')}${knowledgeChipOrder.map((value) => chip(value, knowledgeTypeLabel(value))).join('')}</nav>`;
}

function knowledgeFilter(name, title, value, choices, placeholder) {
  return `<div class="knowledge-filter"><label for="knowledge-${name}">${esc(title)}</label>
    <select id="knowledge-${name}" name="${name}">${options(choices, value, placeholder || '')}</select></div>`;
}

function knowledgeFilters(data, page, params) {
  const archived = params.get('status') === 'archived';
  const clearParams = archived ? { status: 'archived' } : params.has('saved') ? { saved: 1 } : {};
  const tags = [...data.tags];
  const selectedTag = params.get('tag');
  if (selectedTag && !tags.includes(selectedTag)) tags.push(selectedTag);
  const authors = state.members.map((member) => [member.id, member.display_name]);
  const selectedAuthor = params.get('author');
  if (selectedAuthor && !authors.some(([id]) => id === selectedAuthor)) {
    const author = data.posts.find((post) => post.author_id === selectedAuthor);
    authors.push([selectedAuthor, author?.author_name || 'ผู้แชร์ที่เลือก']);
  }
  return `<form class="knowledge-filters" data-knowledge-search="${page}" role="search">
    <div class="knowledge-search-row">${knowledgeSearchField(params.get('q') || '')}
      <button type="submit" class="btn primary">ค้นหา</button></div>
    ${page === 'aar' ? '<p class="knowledge-fixed-type">ประเภท <strong>AAR</strong></p>' : knowledgeTypeChips(page, params)}
    ${page !== 'aar' && params.has('type') ? hidden('type', params.get('type')) : ''}
    <details class="knowledge-secondary-filters"${(params.has('tag') || params.has('source') || selectedAuthor) ? ' open' : ''}>
      <summary>ตัวกรองเพิ่มเติม</summary>
      <div class="knowledge-filter-row">
        ${knowledgeFilter('tag', 'แท็ก', selectedTag, tags.map((tag) => [tag, tag]), 'ทุกแท็ก')}
        ${knowledgeFilter('source', 'ที่มา', params.get('source'), knowledgeSourceOptions, 'ทุกที่มา')}
        ${page === 'my-knowledge' ? '' : knowledgeFilter('author', 'ผู้แชร์', selectedAuthor, authors, 'ทุกคน')}
      </div>
      <button type="submit" class="btn secondary">ใช้ตัวกรอง</button>
    </details>
    ${archived ? hidden('status', 'archived') : ''}
    ${params.has('month') ? hidden('month', params.get('month')) : ''}
    ${params.has('saved') ? hidden('saved', '1') : ''}
    ${knowledgeActiveFilters(page, params, authors, clearParams)}
  </form>`;
}

function knowledgeActiveFilters(page, params, authors, clearParams) {
  const pieces = [
    ['q', 'คำค้น', params.get('q')],
    ['type', 'ประเภท', page === 'aar' ? null : knowledgeTypes[params.get('type')]?.[0]],
    ['tag', 'แท็ก', params.get('tag')],
    ['source', 'ที่มา', knowledgeSourceOptions.find(([key]) => key === params.get('source'))?.[1]],
    ['author', 'ผู้แชร์', authors.find(([id]) => id === params.get('author'))?.[1]],
    ['month', 'เดือนที่เผยแพร่', validMonth(params.get('month')) && monthTitle(params.get('month'))],
  ].filter(([, , value]) => value);
  if (!pieces.length) return '';
  return `<div class="knowledge-filter-actions"><ul class="knowledge-active-filters" aria-label="ตัวกรองที่ใช้อยู่">${pieces.map(([key, name, value]) => {
    const next = new URLSearchParams(params);
    next.delete(key);
    next.delete('page');
    return `<li><a href="${esc(link(page, next))}" aria-label="ลบ${esc(name)} ${esc(value)}">
      ${esc(name)} ${esc(value)} <span aria-hidden="true">×</span></a></li>`;
  }).join('')}<li>${textLink(link(page, clearParams), 'ล้างตัวกรอง')}</li></ul></div>`;
}

function knowledgeAdminTools(page, params) {
  if (!isManager() || page !== 'knowledge') return '';
  return `<div class="row-actions knowledge-admin">
    ${params.get('status') === 'archived' ? textLink(link('knowledge'), 'ดูโพสต์ที่เผยแพร่') :
      textLink(link('knowledge', { status: 'archived' }), 'ดูโพสต์ที่จัดเก็บ')}
    ${action('knowledge-merge', 'รวมแท็ก')}
  </div>`;
}

function knowledgePagination(data, page, params) {
  const current = data.page;
  const last = Math.ceil(data.total / data.per_page);
  if (current <= 1 && last <= 1) return '';
  const pageLink = (value, title) => {
    const next = new URLSearchParams(params);
    next.set('page', value);
    return buttonLink(link(page, next), title);
  };
  return `<nav class="knowledge-pagination" aria-label="หน้าผลค้นหา">
    ${current > 1 ? pageLink(Math.min(current - 1, last || 1), 'หน้าก่อน') : ''}<span>หน้า ${esc(current)}</span>
    ${current < last ? pageLink(current + 1, 'หน้าถัดไป') : ''}</nav>`;
}

// Facts about my own lessons, in words. Counts only; nothing here ranks anyone.
function knowledgeFacts(data, page) {
  const facts = page === 'my-knowledge' ? data.facts : null;
  if (!facts || !(facts.applied || facts.flagged_posts)) return '';
  const parts = [facts.applied && `นำไปใช้แล้ว ${facts.applied} ครั้ง`, facts.flagged_posts && `มีผู้แจ้งว่าควรแก้ ${facts.flagged_posts} โพสต์`].filter(Boolean);
  return `<p class="knowledge-facts" role="status">บทเรียนของคุณ: ${parts.join(' · ')}</p>`;
}

function knowledgeList(data, page, params) {
  const active = ['q', 'type', 'tag', 'source', 'author', 'month'].some((key) => params.has(key));
  const archived = params.get('status') === 'archived';
  const query = params.get('q');
  const saved = params.has('saved');
  const emptyMessage = active ? (query ? `ไม่พบโพสต์สำหรับ “${query}”` : 'ไม่พบโพสต์ที่ตรงกับตัวกรอง') :
    saved ? 'ยังไม่มีโพสต์ที่บันทึกไว้ เปิดโพสต์แล้วเลือกบันทึกไว้อ่าน' :
    archived ? 'ยังไม่มีโพสต์ที่จัดเก็บ' :
      page === 'aar' ? 'ยังไม่มีบทเรียน AAR ลองแชร์บทเรียนจากงานล่าสุดของคุณ' :
        'ยังไม่มีโพสต์ในรายการนี้ ลองแชร์เรื่องแรกของคุณ';
  const browsing = page === 'knowledge' && !active && !archived && !saved && data.page <= 1;
  const entries = browsing ? `<nav class="knowledge-entries" aria-label="ทางเข้าด่วน">
      <a href="${esc(link('aar'))}"><strong>บทเรียนจากงานที่ผ่านมา</strong><span>อ่าน AAR จากโปรเจกต์และไซต์ก่อนหน้า</span></a>
      <a href="${esc(link('knowledge', { saved: '1' }))}"><strong>บันทึกไว้อ่าน</strong><span>เรื่องที่คุณเก็บไว้ดูทีหลัง</span></a></nav>` : '';
  const suggest = active && data.tags.length ? `<p class="knowledge-suggest">ลองดูแท็กเหล่านี้: ${data.tags.slice(0, 6).map((tag) =>
    `<a href="${esc(link('knowledge', { tag }))}">${esc(tag)}</a>`).join('')}</p>` : '';
  return knowledgeFilters(data, page, params) + entries + knowledgeAdminTools(page, params) +
    knowledgeFacts(data, page) +
    `<div class="knowledge-list-heading">
      ${archived ? '<h2>โพสต์ที่จัดเก็บ</h2>' : saved ? '<h2>โพสต์ที่บันทึกไว้</h2>' : ''}
      <p class="result-count" role="status">${esc(data.total)} รายการ</p>
      ${page !== 'knowledge' || archived ? '' : saved ? textLink(link('knowledge'), 'ดูโพสต์ทั้งหมด') :
        textLink(link('knowledge', { saved: 1 }), 'ดูที่บันทึกไว้')}
    </div>
    ${data.posts.length ? `<div class="knowledge-list">${data.posts.map((post) => knowledgeCard(post, page, params)).join('')}</div>` :
      `<div class="knowledge-empty">${empty(emptyMessage, true)}${suggest}</div>`}
    ${knowledgePagination(data, page, params)}
    ${page === 'knowledge' && !archived && !saved ? topicMapShell() : ''}
    ${data.recommended?.length ? knowledgeRecommendations(data.recommended) : ''}`;
}

function knowledgeRecommendations(people) {
  return `<section class="panel knowledge-recommendations" aria-labelledby="knowledge-recommendations-title">
    <header class="panelhead"><h2 id="knowledge-recommendations-title">${icon('team')}คนที่น่าลองสอบถาม</h2></header>
    <ul>${people.map((person) => `<li><strong>${knowledgePerson(person.id, person.name)}</strong>
      <p>${esc(person.reason)}</p></li>`).join('')}</ul></section>`;
}

function knowledgeOriginalLinks(links) {
  const entries = links.filter((url) => {
    try { return ['https:', 'http:'].includes(new URL(url).protocol); } catch { return false; }
  });
  if (!entries.length) return '';
  return `<section class="knowledge-detail-section"><h2>ลิงก์ต้นฉบับ</h2>
    <ul class="knowledge-originals">${entries.map((url, index) => {
      const { href, label } = originalSource(url);
      return `<li><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icon('external-link')}
        <span>เปิดเอกสารต้นฉบับ${entries.length > 1 ? ` ${index + 1}` : ''}<small>${esc(label)} · เปิดในแท็บใหม่</small></span>
      </a></li>`;
    }).join('')}</ul></section>`;
}

function knowledgeReading(post) {
  if (!post.body) return '<p class="sub">ฉบับร่างนี้ยังไม่มีเนื้อหา</p>';
  const paragraphs = post.body.trim().split(/\n\s*\n/u);
  const prose = (copy) => post.type === 'aar' ? richText(copy) : `<p class="knowledge-prose">${esc(copy)}</p>`;
  const nextStep = (copy, title = 'สิ่งที่ควรทำครั้งหน้า', plain = false) => `<section class="knowledge-next-step">
    <h3>${title}</h3>${plain ? `<p class="knowledge-prose">${esc(copy)}</p>` : prose(copy)}</section>`;
  const next = [];
  const content = paragraphs.map((paragraph, index) => {
    // What a reader can reuse and what to watch for are lifted above the story, in every type.
    const lifted = /^(?:## )?(นำไปใช้ต่อได้อย่างไร|ข้อควรระวัง)(?:[ \t]*[:：][ \t]*|\n)([\s\S]+)$/u.exec(paragraph);
    if (lifted) {
      const text = lifted[2].trim();
      // An older AAR may end its caution with the "next time" sentence; that sentence keeps its own block.
      const tail = post.type === 'aar' && index === paragraphs.length - 1
        ? /(?:^|[ \t]+)(ครั้งต่อไป(?:ให้|จะ|ควร)|ครั้งหน้า(?:ให้|จะ|ควร))/u.exec(text) : null;
      if (tail) {
        const start = tail.index + tail[0].length - tail[1].length;
        if (text.slice(0, start).trim()) next.push(nextStep(text.slice(0, start).trim(), lifted[1]));
        next.push(nextStep(text.slice(start).trim()));
      } else next.push(nextStep(text, lifted[1], post.type !== 'aar'));
      return '';
    }
    if (post.type !== 'aar') return prose(paragraph);
    const heading = /^สิ่งที่ควรทำครั้งหน้า(?:[ \t]*[:：][ \t]*|\n)([\s\S]+)$/u.exec(paragraph);
    if (heading) {
      next.push(nextStep(heading[1].trim()));
      return '';
    }

    // Older AARs may end with an action sentence rather than a separate heading.
    if (index === paragraphs.length - 1) {
      const marker = /(?:^|[ \t]+)(ครั้งต่อไป(?:ให้|จะ|ควร)|ครั้งหน้า(?:ให้|จะ|ควร))/u.exec(paragraph);
      if (marker) {
        const start = marker.index + marker[0].length - marker[1].length;
        const preceding = paragraph.slice(0, start).trim();
        next.push(nextStep(paragraph.slice(start).trim()));
        return preceding ? prose(preceding) : '';
      }
    }
    return prose(paragraph);
  }).join('');
  const titles = {
    aar: 'บทเรียนจากการทบทวนงาน', insight: 'พบอะไร และนำไปใช้ต่อได้ตรงไหน',
    research: 'ค้นเรื่องอะไร พบอะไร และข้อจำกัด', poc: 'ทดลองอะไร ผลเป็นอย่างไร และใช้ได้เมื่อใด',
  };
  return `${next.join('')}<section class="knowledge-detail-section">
    <h2>${titles[post.type] || 'เนื้อหา'}</h2>${content}
  </section>`;
}

// Related posts share at least one tag; each card says which.
async function loadRelatedKnowledge(post, sequence) {
  try {
    const found = new Map();
    for (const tag of post.tags.slice(0, 8)) {
      const { posts } = await request('/api/knowledge?' + new URLSearchParams({ tag }));
      if (sequence !== routeRender) return;
      for (const item of posts) {
        if (item.id !== post.id) found.set(item.id, item);
      }
    }
    const candidates = [...found.values()].map((item) => ({ ...item, shared: item.tags.filter((tag) => post.tags.includes(tag)) }))
      .sort((a, b) => b.shared.length - a.shared.length).slice(0, 3);
    const container = document.getElementById('knowledge-related');
    if (container && candidates.length) container.innerHTML = relatedKnowledge(candidates);
  } catch {
    // Related content is optional and already has a direct link through the post tags.
  }
}

function relatedKnowledge(candidates) {
  const tag = candidates[0].shared[0];
  return `<section class="knowledge-related" aria-labelledby="knowledge-related-heading">
    <div class="knowledge-section-header">
      <h2 id="knowledge-related-heading">เรื่องที่เกี่ยวข้อง</h2>
      ${tag ? textLink(link('knowledge', { tag }), 'ดูทั้งหมดในแท็ก ' + tag) : ''}
    </div>
    <div class="knowledge-card-grid">${candidates.map((post) => `<div class="related-item">
      ${post.shared.length ? `<p class="sub">เชื่อมด้วยแท็ก ${esc(post.shared.join(', '))}</p>` : ''}
      ${knowledgeCard(post, 'knowledge', new URLSearchParams(), 'h3')}</div>`).join('')}</div>
  </section>`;
}

function knowledgeDetail(post, page, params) {
  const editable = post.status !== 'archived' && (post.author_id === state.user.id || (isManager() && post.status === 'published'));
  const archivable = isManager() && post.status === 'published';
  const author = knowledgePerson(post.author_id, post.author_name);
  return `${textLink(knowledgeBack(page, params), '← กลับไปยังรายการ')}
    <article class="knowledge-detail">
      <header class="knowledge-detail-header">
        ${postMenu('knowledge', post)}
        <div class="knowledge-card-labels">${pill(knowledgeTypeLabel(post.type), knowledgeTypeColors[post.type])}
          ${post.source ? pill(post.source.toUpperCase()) : ''}${pill(...knowledgeStatus[post.status])}</div>
        <h1 tabindex="-1">${esc(post.title)}</h1>
        ${post.context ? `<p class="knowledge-detail-context">${esc(post.context)}</p>` : ''}
        ${post.summary ? `<p class="knowledge-detail-summary">${esc(post.summary)}</p>` : ''}
        <div class="knowledge-quick-info">
          <section class="knowledge-detail-section"><h2>ผู้ติดต่อที่แนะนำ</h2>
            <p>${post.contact_name ? knowledgePerson(post.contact_id, post.contact_name) : author}</p>
            <small>${post.contact_id === post.author_id ? 'ผู้แชร์โพสต์นี้' :
              post.contact_name ? `ผู้แชร์ ${author}` : 'เริ่มสอบถามจากผู้แชร์'}</small>
            ${post.status === 'published' ? action('ask-author', 'ถามผู้แชร์ในความคิดเห็น') : ''}
          </section>
          ${knowledgeOriginalLinks(post.links)}
        </div>
        ${knowledgeTags(post.tags)}
        ${knowledgeReactions(post)}
        ${postRoute(post)}
        <div data-evidence="knowledge:${esc(post.id)}"></div>
        ${editable || archivable ? `<div class="row-actions">
          ${editable ? action('knowledge-edit', 'แก้ไขโพสต์', post.id) : ''}
          ${archivable ? action('knowledge-archive', 'จัดเก็บโพสต์', post.id) : ''}
        </div>` : ''}
      </header>
      <div class="knowledge-detail-layout">
        <div class="knowledge-detail-body">
          ${knowledgeReading(post)}
          ${post.business_idea ? `<section class="knowledge-detail-section"><h2>ไอเดียต่อยอดเชิงธุรกิจ</h2><p class="knowledge-prose">${esc(post.business_idea)}</p></section>` : ''}
          ${post.archive_reason ? `<section class="knowledge-detail-section"><h2>เหตุผลที่จัดเก็บ</h2><p class="knowledge-prose">${esc(post.archive_reason)}</p></section>` : ''}
        </div>
        <aside class="knowledge-detail-people" aria-label="ข้อมูลการเผยแพร่">
          <section class="knowledge-detail-section"><h2>ข้อมูลการเผยแพร่</h2>
            <dl class="knowledge-dates">
              ${description('สร้างเมื่อ', timeLabel(post.created_at))}
              ${description('เผยแพร่เมื่อ', timeLabel(post.published_at))}
              ${description('แก้ไขล่าสุด', timeLabel(post.updated_at))}
            </dl>
          </section>
        </aside>
      </div>
    </article>
    ${knowledgeAppliedNotes(post)}${knowledgeFlagReasons(post)}${knowledgeComments(post)}
    ${post.status === 'published' && post.tags.length ? '<div id="knowledge-related"></div>' : ''}`;
}

function knowledgeArchive(post) {
  formDialog('จัดเก็บโพสต์', post.title,
    hidden('version', post.updated_at) + field('reason', 'เหตุผลที่จัดเก็บ', '', { type: 'textarea', max: 500 }),
    '/api/knowledge/' + encodeURIComponent(post.id) + '/archive', 'knowledge-archive', {
      submit: '<button type="submit" class="btn primary">จัดเก็บโพสต์</button>',
    });
}

async function knowledgeMergeTags() {
  const lists = await Promise.all([request('/api/knowledge'), request('/api/knowledge?status=archived')]);
  return [...new Set(lists.flatMap((list) => list.tags))].sort((a, b) => a.localeCompare(b, 'th'));
}

function knowledgeMerge(tags) {
  if (tags.length < 2) {
    showNotice('ต้องมีแท็กในโพสต์ที่เผยแพร่หรือจัดเก็บอย่างน้อย 2 แท็กจึงจะรวมได้');
    return;
  }
  const choices = tags.map((tag) => [tag, tag]);
  formDialog('รวมแท็ก', 'ย้ายโพสต์ไปยังแท็กปลายทาง สมาชิกยังค้นด้วยชื่อแท็กเดิมได้',
    select('from', 'แท็กที่จะรวม', '', choices, { placeholder: 'เลือกแท็กเดิม' }) +
    select('to', 'แท็กปลายทาง', '', choices, { placeholder: 'เลือกแท็กปลายทาง' }),
    '/api/knowledge/tags/merge', 'knowledge-merge', {
      submit: '<button type="submit" class="btn primary">รวมแท็ก</button>',
    });
}

function knowledgeMetrics(data) {
  return `<section class="panel knowledge-metrics" aria-labelledby="knowledge-metrics-title">
    <header class="panelhead"><h2 id="knowledge-metrics-title">${icon('dashboard')}ภาพรวมการแชร์ความรู้</h2></header>
    <div class="section-body"><p>${textLink(link('knowledge'), `เผยแพร่แล้ว ${data.total} โพสต์`)}</p>
      <ul>${knowledgeTypeOptions.map(([type, name]) => {
        const total = data.by_type.find((item) => item.type === type)?.total || 0;
        return `<li>${textLink(link(type === 'aar' ? 'aar' : 'knowledge', type === 'aar' ? {} : { type }), `${name} ${total}`)}</li>`;
      }).join('')}</ul></div></section>`;
}

function loadWorkKnowledge(sequence) {
  const holder = document.getElementById('work-knowledge-posts');
  if (!holder) return;
  const query = new URLSearchParams(holder.dataset.query);
  void loadExtra('/api/knowledge?' + query, holder.id, (result) => workKnowledgePosts(result, query), sequence);
}

// Drawn by React (web/knowledge); `knowledgeList` and `knowledgeDetail` above are the old screen.
// Set while a React detail page is on screen: draws it again from fresh data, without a loading state or a new request.
let redrawKnowledge = null;
const loadKnowledge = (page, params, sequence) => {
  const detail = params.has('id');
  return loadReactSection({
    name: 'knowledge', label: 'คลังความรู้', url: knowledgeEndpoint(page, params), element: 'knowledge-content', sequence,
    errorHeading: detail ? heading('เปิดโพสต์ไม่ได้', '', textLink(knowledgeBack(page, params), 'กลับไปยังรายการ')) : '',
    legacy: (result) => detail ? knowledgeDetail(result, page, params) : knowledgeList(result, page, params),
    loading: detail ? 'กำลังโหลดโพสต์…' : 'กำลังโหลดคลังความรู้…',
    taken: (result) => { if (detail) shownPost = result; },
    mount: (element, data, onError) => {
      const draw = (current) => reactPages.mountKnowledge(element, {
        data: current, page, query: params.toString(), user: { id: state.user.id, role: state.user.role },
        members: state.members.map((member) => ({ id: member.id, display_name: member.display_name })),
        openPortfolios: state.members.filter((member) => member.portfolio_open).map((member) => member.id), personHref, originalSource,
      }, onError);
      let unmount = draw(data);
      redrawKnowledge = (next) => {
        unmount();
        shownPost = next;
        unmount = draw(next);
        // The leaves the shell fills are empty again after a redraw.
        const sequence = routeRender;
        void loadEvidencePanels(sequence);
        void loadTopic(sequence);
        if (document.getElementById('knowledge-related')) void loadRelatedKnowledge(shownPost, sequence);
      };
      return () => { redrawKnowledge = null; unmount(); };
    },
  });
};
