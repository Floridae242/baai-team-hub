const monthName = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', month: 'long', year: 'numeric' });
let myLearning = [];
const bangkokMonth = () => localInput(new Date().toISOString()).slice(0, 7);

function recentMonths() {
  const [year, month] = bangkokMonth().split('-').map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 15));
    return [date.toISOString().slice(0, 7), monthName.format(date)];
  });
}

function learning(params) {
  const canSeeSharing = state.user.role !== 'member';
  const month = params.get('month') || bangkokMonth();
  const tabs = pageTabs('learning', params, [['', 'พอร์ต'], ['timeline', 'Timeline'], ...(canSeeSharing ? [['monthly', 'ภาพรวมรายเดือน']] : [])], 'มุมมองการเรียนรู้');
  const top = heading('การแชร์และการเรียนรู้', 'บันทึกหลักสูตรหรือใบรับรองของคุณ และดูผลงานที่ทีมแชร์เพื่อหาคนสอบถาม',
    action('learning', 'เพิ่มการเรียนรู้', '', 'primary'), 'skills') + `<p>${buttonLink(link('members'), 'ดูพอร์ตเพื่อนร่วมทีม', 'secondary', 'team')}</p>` + tabs;
  if (params.get('tab') === 'timeline') {
    return top + panel('Timeline รายเดือน', '<div class="section-body" id="timeline-results" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดกิจกรรม…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>');
  }
  if (canSeeSharing && params.get('tab') === 'monthly') {
    return top + panel('ภาพรวมการแชร์รายเดือน', '<div class="section-body" id="monthly-results" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดจำนวนรายเดือน…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>');
  }
  // Someone else's portfolio shows only what its owner publishes, never my own records under their name.
  if (params.get('member') && params.get('member') !== state.user.id && state.user.role !== 'lead') {
    return heading('พอร์ตของเพื่อนร่วมทีม', 'ผลงานเด่น ทักษะ และเรื่องที่สอบถามได้', '', 'skills') +
      '<div id="portfolio" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดพอร์ต…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
  }
  return top +
    '<div id="portfolio" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดพอร์ต…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>' +
    (params.get('edit') ? '' : '<div id="learning-results" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดพอร์ตการเรียนรู้…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>' +
    (canSeeSharing ? panel('การแชร์รายคน', `<div class="section-body">
      <div class="select-control"><label for="select-month">เดือน (เวลาไทย)</label>
        <select id="select-month" data-filter="month">${options(recentMonths(), month)}</select></div>
      <p class="field-hint">นับเฉพาะโพสต์ที่เผยแพร่อยู่ ไม่รวมฉบับร่างและโพสต์ที่จัดเก็บ เรียงตามชื่อ</p>
      <div id="sharing-results" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดจำนวนการแชร์…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>
    </div>`, '', 'dashboard') + '<div id="learning-team" aria-live="polite"></div>' : ''));
}

function sharingTable(data) {
  return `<div class="matrixwrap" tabindex="0" role="region" aria-label="ตารางการแชร์รายคน"><table class="sharing">
    <thead><tr><th scope="col">สมาชิก</th><th scope="col">รวม</th>
    ${knowledgeTypeOptions.map(([, name]) => `<th scope="col">${name}</th>`).join('')}</tr></thead>
    <tbody>${data.members.map((row) => `<tr>
      <th scope="row">${textLink(link('knowledge', { author: row.user_id }), row.display_name)}</th>
      <td><strong>${row.total}</strong></td>${knowledgeTypeOptions.map(([type]) => `<td>${row.by_type[type]}</td>`).join('')}
    </tr>`).join('')}</tbody></table></div>`;
}

function learningRecord(record, editable = false) {
  return `<article class="compact-item">
    <div class="itemtop record-top"><h3>${esc(record.title)}</h3>${pill('สมาชิกแจ้งเอง · ยังไม่ยืนยัน', 'gray')}</div>
    <p>${esc(record.issuer)} · เรียนจบ ${esc(dateLabel(record.completed_on))}</p>
    <div class="row-actions">${record.evidence_url ?
      `<a class="textbtn" target="_blank" rel="noopener noreferrer" href="${esc(record.evidence_url)}">เปิดหลักฐาน</a>` : ''}
    ${editable ? action('learning', 'แก้ไข', record.id) : ''}</div>
  </article>`;
}

// Members with nothing recorded share one line, so the list stays short.
function teamPortfolio(members) {
  const recorded = members.filter((member) => member.records.length).map((member) => `<article class="compact-item">
    <div class="itemtop"><h3>${esc(member.display_name)}</h3>${pill(`${member.records.length} รายการ`)}</div>
    ${member.user_id === state.user.id ? '' : textLink(link('learning', { member: member.user_id }), 'ดูพอร์ตแบบโชว์เคส')}
    ${member.records.map((record) => learningRecord(record)).join('')}
  </article>`).join('');
  const empties = members.filter((member) => !member.records.length).map((member) => member.display_name);
  return panel('พอร์ตของทีม', recorded + (empties.length ?
    `<p class="section-body sub">ยังไม่ได้บันทึก (${empties.length} คน): ${esc(empties.join(', '))}</p>` : ''), '', 'team');
}

function learningRecords(data) {
  myLearning = data.mine;
  const team = document.getElementById('learning-team');
  if (team) team.innerHTML = data.team ? teamPortfolio(data.team) : '';
  return panel('พอร์ตของฉัน', data.mine.map((record) => learningRecord(record, true)).join('') ||
    empty('ยังไม่มีรายการ เลือกเพิ่มการเรียนรู้เพื่อเริ่มบันทึก'), '', 'self-assessment');
}

function learningForm(record = {}) {
  formDialog(record.id ? 'แก้ไขการเรียนรู้' : 'เพิ่มการเรียนรู้', 'คุณและหัวหน้าทีมเห็นรายการนี้',
    (record.id ? hidden('version', record.updated_at) : '') +
    field('title', 'ชื่อหลักสูตรหรือใบรับรอง', record.title, { max: 150 }) +
    field('issuer', 'ผู้ออกหรือแหล่งเรียน', record.issuer, { max: 100 }) +
    field('completed_on', 'วันที่เรียนจบ', record.completed_on, { type: 'date' }) +
    field('evidence_url', 'ลิงก์หลักฐาน', record.evidence_url, { type: 'url', required: false, max: 1000 }),
    '/api/learning' + (record.id ? '/' + encodeURIComponent(record.id) : ''), 'learning');
}

// Drawn by React (web/learning); `learning` above is the old screen. Each section below is fetched by the shell and
// drawn into the places the page leaves (`#portfolio` is in react.js).
const learningView = (params) => statePageView('learning', 'การเรียนรู้', learning, params);
statePages.learning = {
  label: 'การเรียนรู้',
  mount: (element, params, onError) => reactPages.mountLearning(element, {
    query: params.toString(), user: { id: state.user.id, role: state.user.role }, months: recentMonths(), thisMonth: bangkokMonth(),
  }, onError),
};

// A section is React's only while its page is: the page's own rollback turns its sections back too.
const learningSection = (name, label, params, sequence, { url, element, legacy, loading, taken, mount }) => reactSection('learning') ?
  loadReactSection({ name, label, url, element, legacy, loading, taken, mount, sequence, holderId: 'react-' + name }) :
  loadExtra(url, element, legacy, sequence);

function loadLearningParts(params, sequence) {
  if (document.getElementById('portfolio')) void loadPortfolio(params, sequence);
  if (document.getElementById('learning-results')) {
    void learningSection('learning-records', 'พอร์ตการเรียนรู้', params, sequence, {
      url: '/api/learning', element: 'learning-results', legacy: learningRecords, loading: 'กำลังโหลดพอร์ตการเรียนรู้…',
      taken: (data) => { myLearning = data.mine; },
      mount: (element, data, onError) => reactPages.mountLearningRecords(element, {
        data, userId: state.user.id, team: document.getElementById('learning-team'),
      }, onError),
    });
  }
  if (document.getElementById('sharing-results')) {
    const month = params.get('month') ? '?' + new URLSearchParams({ month: params.get('month') }) : '';
    void learningSection('sharing', 'ตารางการแชร์', params, sequence, {
      url: '/api/knowledge/contributions' + month, element: 'sharing-results', legacy: sharingTable, loading: 'กำลังโหลดจำนวนการแชร์…',
      mount: (element, data, onError) => reactPages.mountSharing(element, { data }, onError),
    });
  }
  if (document.getElementById('timeline-results')) {
    const member = params.get('member') ? '?' + new URLSearchParams({ member: params.get('member') }) : '';
    void learningSection('timeline', 'Timeline', params, sequence, {
      url: '/api/learning/timeline' + member, element: 'timeline-results', legacy: (data) => timeline(data, params), loading: 'กำลังโหลดกิจกรรม…',
      mount: (element, data, onError) => reactPages.mountTimeline(element, {
        data, query: params.toString(), role: state.user.role, members: state.members.map((item) => ({ id: item.id, display_name: item.display_name })),
      }, onError),
    }).then(() => { if (sequence === routeRender) restoreFocus(); });
  }
  if (document.getElementById('monthly-results')) {
    void learningSection('monthly', 'ภาพรวมรายเดือน', params, sequence, {
      url: '/api/knowledge/monthly', element: 'monthly-results', legacy: monthlySharing, loading: 'กำลังโหลดจำนวนรายเดือน…',
      mount: (element, data, onError) => reactPages.mountMonthly(element, { data }, onError),
    });
  }
}
