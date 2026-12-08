// Skills the team needs and self-assessment.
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

// Drawn by React (web/skills); `skills` above is the old screen.
const skillsView = (params) => statePageView('skills', 'ทักษะ', skills, params);
statePages.skills = {
  label: 'ทักษะ',
  mount: (element, params, onError) => reactPages.mountSkills(element, { state, query: params.toString() }, onError),
};

function loadSkillResults(params, sequence) {
  if (!document.getElementById('skill-results')) return;
  void loadExtra('/api/skills/' + encodeURIComponent(params.get('id')), 'skill-results', (value) => resultTable(value.results), sequence);
}
