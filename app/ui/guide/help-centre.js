// The "วิธีใช้" page: find help by job, by page or by the name on a button.
const topicRoutes = {
  overview: '#overview', settings: '#overview?settings=1', knowledge: '#knowledge', community: '#community', calendar: '#calendar',
  ctc: '#ctc', ndp: '#ndp', skills: '#skills', learning: '#learning', help: '#help', leaderboard: '#leaderboard', members: '#members',
  profile: '#profile', notifications: '#notifications', trash: '#trash', report: '#report', admin: '#admin',
};
const topicRoles = {
  manager: ['เฉพาะหัวหน้าทีมและผู้ดูแล', () => isManager()],
  admin: ['เฉพาะผู้ดูแล', () => isAdmin()],
  lead: ['เฉพาะหัวหน้าทีม', () => isLead()],
};
const commonTasks = ['post-write', 'knowledge-search', 'ctc-update', 'skill-propose', 'skill-assess', 'find-person', 'consult',
  'calendar-who', 'post-delete', 'trash-restore'];
const pagesWithSpace = ['ctc', 'ndp', 'skills'];

const helpPageOf = (page, isSettings) => isSettings ? 'settings' : ['aar', 'aar-round', 'my-knowledge'].includes(page) ? 'knowledge' : page;

function pageFoot(page, isSettings) {
  const guide = page === 'guide' ? '' : textLink(link('guide', { page: helpPageOf(page, isSettings), from: location.hash || '#overview' }), 'วิธีใช้หน้านี้');
  const report = page === 'report' ? '' : textLink(link('report', { from: page }), 'พบปัญหาในหน้านี้? แจ้งปัญหา');
  return `<p class="page-foot">${guide}${report}</p>`;
}

// Only an address inside this app is offered as the way back.
function helpReturn(params) {
  const from = params.get('from') ?? '';
  const page = /^#([a-z-]+)(\?|$)/.exec(from)?.[1];
  return page !== 'guide' && allPages.some(([id]) => id === page) ? from : '';
}

function helpArticle(topic, open = false) {
  const [roleNote, allowed] = topicRoles[topic.who] ?? [];
  const lesson = myLessons().find((item) => item.topics?.includes(topic.id));
  const route = topicRoutes[topic.page];
  const search = [topic.title, guidePageNames[topic.page], topic.when, topic.buttons.replaceAll('|', ' '), topic.also].join(' ');
  return `<details class="help-topic" id="topic-${topic.id}" data-search-text="${esc(search)}"${open ? ' open' : ''}>
    <summary><span>${esc(topic.title)}</span>${roleNote ? pill(roleNote, 'blue') : ''}
      <small class="sub">${esc(guidePageNames[topic.page])}</small></summary>
    <div class="lesson-body">${roleNote && !allowed() ? '<p class="work-permission">บัญชีของคุณยังใช้ปุ่มในหัวข้อนี้ไม่ได้ อ่านไว้เพื่อรู้ว่าต้องขอใคร</p>' : ''}
      <p><b>ใช้เมื่อ:</b> ${esc(topic.when)}</p>
      <ol>${topic.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
      <p><b>หลังทำ:</b> ${esc(topic.after)}</p>
      <p><b>ถ้าไม่เห็นปุ่มหรือทำต่อไม่ได้:</b> ${esc(topic.missing)}</p>
      <p><b>ปุ่มและช่องในหัวข้อนี้</b></p>
      <ul class="help-buttons">${topic.buttons.split('|').map((name) => `<li>${esc(name.replaceAll('*', '…'))}</li>`).join('')}</ul>
      <div class="row-actions">${lesson ? startButton(lesson.id, 'สอนฉันทำ: ' + lesson.title, 'primary') : ''}
        ${route && (!roleNote || allowed()) && (topic.page !== 'admin' || isManager()) && (topic.page !== 'settings' || isManager()) ?
          buttonLink(route, 'ไปหน้า ' + guidePageNames[topic.page]) : ''}</div></div></details>`;
}

const topicsOf = (page) => guideTopics.filter((topic) => topic.page === page);

function helpShell(title, intro, tab, params, body) {
  const from = helpReturn(params);
  const kept = from ? { from } : {};
  const tabs = [['', 'อยากทำอะไร'], ['pages', 'วิธีใช้แต่ละหน้า'], ['buttons', 'ค้นชื่อปุ่ม']];
  return heading(title, intro, from ? buttonLink(from, 'กลับไปงานเดิม', 'primary') : '', 'welcome') +
    `<nav class="filter-links" aria-label="วิธีหาคำตอบ">${tabs.map(([id, name]) =>
      `<a href="${esc(link('guide', id ? { tab: id, ...kept } : kept))}"${id === tab ? ' aria-current="true"' : ''}>${name}</a>`).join('')}</nav>` + body;
}

function helpByPage(page, params) {
  const own = [...new Set([...topicsOf(page), ...(pagesWithSpace.includes(page) ? topicsOf('space') : []),
    ...guideTopics.filter((topic) => topic.pages?.includes(page))])];
  return helpShell('วิธีใช้: ' + guidePageNames[page], 'เปิดหัวข้อที่ตรงกับสิ่งที่อยากทำ', 'pages', params,
    panel('ในหน้านี้', own.map((topic, index) => helpArticle(topic, index === 0)).join(''), '', 'document') +
    (page === 'common' ? '' : panel(guidePageNames.common, topicsOf('common').map((topic) => helpArticle(topic)).join(''), '', 'info')));
}

function helpPageList(params) {
  const from = helpReturn(params);
  return helpShell('วิธีใช้', 'เลือกหน้าที่อยากรู้ว่ามีปุ่มอะไรบ้าง', 'pages', params,
    panel('เลือกหน้า', `<div class="section-body help-pages">${Object.entries(guidePageNames).map(([id, name]) =>
      buttonLink(link('guide', from ? { page: id, from } : { page: id }), name)).join('')}</div>`, '', 'document'));
}

function helpButtonSearch(params) {
  return helpShell('วิธีใช้', 'พิมพ์ชื่อปุ่มที่เห็นบนจอ หรือสิ่งที่อยากทำ', 'buttons', params,
    `<div class="page-tools">${searchBox('ค้นชื่อปุ่มหรือสิ่งที่อยากทำ', 'เช่น ลบ กู้คืน เดือนถัดไป ดูงานของเพื่อน', params.get('q') ?? '')}</div>
    <p class="sub" role="status" data-result-count></p>
    <div id="search-results" class="help-results">${guideTopics.map((topic) => helpArticle(topic)).join('')}
      <div data-no-match hidden>${empty('ไม่พบหัวข้อ ลองคำสั้นลง หรือกด “แจ้งปัญหา” บอกชื่อปุ่มที่หา', true)}
        <div class="empty-action">${action('clear-search', 'ล้างคำค้น')}${buttonLink(link('report', { from: 'guide' }), 'แจ้งปัญหา')}</div></div></div>`);
}

function helpHome(params) {
  const pref = tourPref();
  const resume = pref.lesson && myLessons().find((lesson) => lesson.id === pref.lesson);
  return helpShell('วิธีใช้', 'อ่านเอง หรือกด “สอนฉันทำ” ให้พาไปทีละขั้น', '', params, teamHelpPanel() +
    (resume ? `<p class="work-permission">ค้างอยู่ที่ “${esc(resume.title)}” ขั้นที่ ${pref.step + 1}
      ${startButton(resume.id, 'กลับมาเรียนต่อ', 'primary').replace('data-tour="start"', 'data-tour="resume"')}</p>` : '') +
    panel('เริ่มจากงานไหนดี', `<div class="section-body">${firstTasks()}</div>`, '', 'info') +
    panel('งานที่ใช้บ่อย', commonTasks.map((id) => helpArticle(guideTopics.find((topic) => topic.id === id))).join(''), '', 'document') +
    panel('บทเรียนทั้งหมด', myLessons().map((lesson) => `<details class="lesson" id="lesson-${lesson.id}">
      <summary><span>${esc(lesson.title)}</span>${pref.done.includes(lesson.id) ? pill('เรียนแล้ว', 'green', 'status-success') : ''}
        <small class="sub">${esc(lesson.about)}</small></summary>
      <div class="lesson-body"><p><b>ต้องเตรียม:</b> ${esc(lesson.prepare)}</p>
        <ol>${lesson.steps.map((step) => `<li><b>${esc(step.title)}</b> — ${esc(step.text)}</li>`).join('')}</ol>
        <p><b>ทำเสร็จจะเห็น:</b> ${esc(lesson.result)}</p><p><b>ไปต่อไม่ได้:</b> ${esc(lesson.stuck)}</p>
        ${startButton(lesson.id, 'สอนฉันทำ: ' + lesson.title, 'primary')}</div></details>`).join(''), '', 'document') +
    panel('คำที่เจอบ่อย', `<dl class="metadata section-body">${description('CTC', 'งานดูแลไซต์ลูกค้าเดิม')}
      ${description('NDP', 'ข้อเสนอและการทดลองเพื่อพัฒนางานใหม่')}${description('AAR', 'After Action Review คือสรุปบทเรียนหลังจบงาน')}
      ${description('POC', 'Proof of Concept คือการทดลองว่าแนวคิดใช้ได้จริงไหม')}${description('Insight', 'ข้อสังเกตหรือเคล็ดลับจากการทำงาน')}
      ${description('Agenda', 'ปฏิทินแบบเรียงเป็นรายการตามวัน')}</dl>`, '', 'info') +
    panel('ยังติดอยู่', `<div class="section-body"><p>ติดต่อ: ${esc(state.support || 'ผู้ดูแลทีม BAAI')}</p>
      ${buttonLink(link('report', { from: 'guide' }), 'แจ้งปัญหา')}</div>`, '', 'discussion'));
}

function guidePage(params) {
  const topic = guideTopics.find((item) => item.id === params.get('topic'));
  if (topic) {
    return helpShell('วิธีใช้: ' + topic.title, 'ทำตามทีละข้อ', '', params,
      panel(guidePageNames[topic.page], helpArticle(topic, true), '', 'document'));
  }
  const page = params.get('page');
  if (page && Object.hasOwn(guidePageNames, page)) return helpByPage(page, params);
  if (params.get('tab') === 'pages') return helpPageList(params);
  if (params.get('tab') === 'buttons') return helpButtonSearch(params);
  return helpHome(params);
}

// Drawn by React (web/guide); `guidePage` above is the old screen. The articles and lessons stay the shell's copy.
const guideView = (params) => statePageView('guide', 'วิธีใช้', guidePage, params);
statePages.guide = {
  label: 'วิธีใช้',
  mount: (element, params, onError) => reactPages.mountGuide(element, {
    query: params.toString(), topics: guideTopics, pageNames: guidePageNames, routes: topicRoutes, lessons: myLessons(), pref: tourPref(),
    firstTasks: firstTaskChoices(), commonTasks, pagesWithSpace, pageIds: allPages.map(([id]) => id),
    can: { manager: isManager(), admin: isAdmin(), lead: isLead() }, teamHelp: state.preferences?.team.help?.value ?? null, support: state.support || '',
  }, onError),
};
