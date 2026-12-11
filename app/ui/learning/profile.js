// Member profile (work contact), separate from the Learning Portfolio, and the problem report.
let profileData;
let profileAvatar = null;

const profilePage = (params) => heading(params.get('member') && params.get('member') !== state.user.id ? 'โปรไฟล์สมาชิก' : 'โปรไฟล์ของฉัน',
  'ข้อมูลติดต่องาน · ผลงานและหลักฐานอยู่ใน Learning Portfolio') +
  '<div id="profile-content" aria-live="polite"><div class="loading-block" role="status"><span>กำลังโหลดโปรไฟล์…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';

const profileUrl = (params) => '/api/profile' + (params.get('member') ? '?' + new URLSearchParams({ member: params.get('member') }) : '');

// "ความสำเร็จของฉัน": the cumulative points (separate from the leaderboard's sharing score), what was earned and why.
function achievementsPanel(me) {
  const next = me.next ? `อีก ${me.next.needed} แต้ม จะปลดล็อกกรอบ “${me.next.name}”` : 'ปลดล็อกกรอบครบทุกแบบแล้ว';
  const items = [...me.rules.map((rule) => ({ name: rule.name, text: rule.unlocked ? 'ได้รับแล้ว ' + timeLabel(rule.earned_at) : 'ยังไม่ได้รับ · ' + rule.how,
    points: rule.enabled ? `+${rule.points} แต้ม` : 'ปิดอยู่', open: rule.unlocked })),
  ...me.frames.map((frame) => ({ name: 'กรอบ ' + frame.name, text: frame.unlocked ? 'ปลดล็อกแล้ว' : 'ยังไม่ปลดล็อก · ' + frame.how, points: '', open: frame.unlocked }))];
  return `<div class="section-body achievements">
    <p class="achv-points"><b>แต้มสะสม</b> <span class="achv-total">${me.points}</span> แต้ม</p>
    <p class="sub">แยกจากคะแนนแบ่งปันบนกระดานคะแนน</p>
    <p class="achv-next">${esc(next)}</p>
    <progress class="achv-progress" max="${me.frame_at}" value="${Math.min(me.points, me.frame_at)}" aria-label="ความคืบหน้าถึงกรอบถัดไป"></progress>
    <ul class="achv-list">${items.map((item) => `<li class="achv-item" data-unlocked="${item.open}"><b>${esc(item.name)}</b>
      <span class="sub">${esc(item.points)}</span> <span>${esc(item.text)}</span></li>`).join('')}</ul>
    <h3>ประวัติแต้ม</h3>
    ${me.history.length ? `<ol class="achv-history">${me.history.map((row) => `<li${row.revoked_at ? ' class="is-revoked"' : ''}>
      <b>${row.revoked_at ? 'ถอนคืนแล้ว' : '+' + row.points + ' แต้ม'}</b> · ${esc(row.reason)} · ${esc(timeLabel(row.granted_at))}</li>`).join('')}</ol>` :
    '<p class="sub">ยังไม่มีแต้ม เริ่มจากเผยแพร่บทเรียน AAR หรือช่วยเพื่อนในทีม</p>'}
    <div class="row-actions"><button type="button" class="btn secondary" data-action="achv-wear">เลือกตราและกรอบที่ใส่</button>
      ${me.can_configure ? '<button type="button" class="btn secondary" data-action="achv-rules">ปรับกติกาแต้ม</button>' : ''}</div></div>`;
}

async function achievementDialog(name) {
  let me;
  let worn;
  try {
    const { achievements } = await request('/api/profile');
    ({ me } = achievements);
    worn = achievements.equipped;
  } catch (error) {
    showNotice(error.message, true);
    return;
  }
  if (name === 'achv-wear') {
    formDialog('เลือกตราและกรอบที่ใส่', 'ที่โปรไฟล์ของคุณ',
      select('badge', 'ตรา', worn.badge?.id || '', me.rules.filter((rule) => rule.unlocked).map((rule) => [rule.id, rule.name]), { required: false, placeholder: 'ไม่ใส่' }) +
      select('frame', 'กรอบรูปโปรไฟล์', worn.frame?.id || '', me.frames.filter((frame) => frame.unlocked).map((frame) => [frame.id, frame.name]), { required: false, placeholder: 'ไม่ใส่' }),
      '/api/achievement-equip', 'achievement-equip');
    return;
  }
  formDialog('ปรับกติกาแต้ม', 'มีผลกับเหตุการณ์ครั้งต่อไป แต้มที่ให้ไปแล้วไม่เปลี่ยน',
    hidden('version', me.version || '') + me.rules.map((rule) => pair(
      field('points_' + rule.id, rule.name, String(rule.points), { type: 'number', max: 3 }), toggle('on_' + rule.id, 'เปิดใช้', rule.enabled))).join('') +
    field('frame_at', 'แต้มสะสมที่ปลดล็อกกรอบ', String(me.frame_at), { type: 'number', max: 5 }),
    '/api/achievement-rules', 'achievement-rules');
}

const frameClass = (data) => data.achievements.equipped.frame ? ' frame-' + data.achievements.equipped.frame.id : '';

function profileIdentity(data) {
  const { owner } = data;
  const own = data.can_edit && state.employee;
  const group = own && (state.employee.employeeGroupName || state.employee.employeeGroup);
  return `<div class="profile-card">
    ${data.avatar_file_id ? `<img class="profile-photo${frameClass(data)}" src="/api/files/${esc(encodeURIComponent(data.avatar_file_id))}" alt="รูปโปรไฟล์ของ ${esc(owner.display_name)}">` :
    `<span class="profile-photo${frameClass(data)}" aria-hidden="true">${icon('profile')}</span>`}
    <dl class="metadata">${description('ชื่อในทีม', owner.display_name)}
      ${description('ชื่อในข้อมูลพนักงาน', own ? state.employee.name : '')}
      ${description('ตราที่ใส่', data.achievements.equipped.badge?.name || '')}${description('กรอบ', data.achievements.equipped.frame?.name || '')}
      ${description('ทีม', state.user.team_name)}${description('สิทธิ์ใน Hub', labels.role[owner.role])}
      ${description('กลุ่มพนักงาน', group || '')}${description('ตำแหน่ง', own ? state.employee.positionDescription : '')}</dl></div>
  ${data.can_edit ? `<p class="field-hint">${state.employee ? 'ชื่อ กลุ่ม และตำแหน่งมาจากข้อมูลพนักงาน ถ้าไม่ถูกต้องให้แจ้ง HR' :
    'รุ่นนี้ยังไม่มีข้อมูลพนักงานให้แสดง'} ชื่อในทีมและสิทธิ์แก้โดยผู้ดูแลทีม</p>` : ''}`;
}

function memberProfileForm(data) {
  profileAvatar = data.avatar_file_id;
  return `<form id="profile-form" class="section-body" novalidate>
    <div class="formgroup"><label for="profile-intro">แนะนำตัว</label>
      <textarea id="profile-intro" name="intro" maxlength="500" rows="2" placeholder="ตอนนี้ดูแลงานอะไรอยู่">${esc(data.intro || '')}</textarea></div>
    <div class="formgroup"><label for="profile-ask">เรื่องที่ถามฉันได้</label>
      <textarea id="profile-ask" name="ask_me" maxlength="300" rows="2" placeholder="เช่น Power BI, การส่งรายงาน CTC">${esc(data.ask_me || '')}</textarea></div>
    <div class="formgroup">${state.uploads ? `<label for="profile-avatar">รูปโปรไฟล์ <span class="sub">PNG, JPG, WEBP ไม่เกิน 5 MB</span></label>
      <input type="file" id="profile-avatar" accept=".png,.jpg,.jpeg,.webp">` :
    '<p><b>รูปโปรไฟล์</b></p><p class="uploads-off">ยังไม่ได้เปิดใช้การอัปโหลดไฟล์ ตอนนี้ Hub จะแสดงไอคอนแทนรูป</p>'}</div>
    <input type="hidden" name="version" value="${esc(data.updated_at || '')}">
    <p class="field-hint">คนอื่นเห็นส่วนนี้ตามการตั้งค่า “ผู้ชมพอร์ต” ของคุณ</p>
    <p class="field-error" id="profile-error" role="alert"></p>
    <div class="row-actions"><button type="submit" class="btn primary">บันทึกโปรไฟล์</button>
      ${buttonLink(link('overview'), 'ไว้ทำทีหลัง')}</div></form>`;
}

function profileView(data) {
  profileData = data;
  const portfolio = data.can_edit ? link('learning') : link('learning', { member: data.owner.id });
  const about = data.can_edit ? memberProfileForm(data) : !data.visible ?
    '<p class="section-body">สมาชิกคนนี้จำกัดผู้ชมพอร์ตและคำแนะนำตัว</p>' :
    data.intro || data.ask_me || data.skills ? `<dl class="metadata section-body">${description('แนะนำตัว', data.intro)}
      ${description('เรื่องที่ถามได้', data.ask_me)}${description('ทักษะ', data.skills)}</dl>` : empty('ยังไม่ได้เขียนแนะนำตัว');
  const more = data.can_edit ? `<div class="section-body"><p>เพิ่มทีหลังได้ ไม่ต้องทำครบตอนนี้</p><div class="row-actions">
      ${buttonLink(link('learning', { edit: 1 }), 'เพิ่มทักษะและปักหมุดผลงาน')}
      ${buttonLink(link('notifications'), 'ตั้งค่าการแจ้งเตือน')}
      ${buttonLink(portfolio, 'เปิด Learning Portfolio')}</div></div>` :
    `<div class="section-body row-actions">${data.visible ? buttonLink(portfolio, 'เปิด Learning Portfolio') : ''}
      ${buttonLink(link('knowledge', { author: data.owner.id }), 'โพสต์ที่แชร์')}</div>`;
  return panel('ข้อมูลสมาชิก', profileIdentity(data), '', 'profile') +
    panel(data.can_edit ? 'ส่วนที่คุณแก้ได้' : 'แนะนำตัว', about, '', 'edit') +
    (data.achievements.me ? panel('ความสำเร็จของฉัน', achievementsPanel(data.achievements.me), '', 'status-success') : '') +
    panel('ต่อจากโปรไฟล์', more, '', 'team');
}

// The report is prepared for the person to send. Nothing is stored or sent from here.
function reportPage(params) {
  const from = params.get('from') || 'overview';
  const now = localInput(new Date().toISOString());
  return heading('แจ้งปัญหา', 'กรอกแล้วกด “คัดลอกข้อความ” ส่งให้ผู้ดูแล Hub ระบบไม่ได้ส่งให้เอง') +
    panel('รายละเอียดปัญหา', `<form id="report-form" class="section-body">
      <p>ช่องทางส่ง: <b>${esc(state.support || 'ถามผู้ดูแลทีม BAAI')}</b></p>
      <div class="formgroup"><label for="report-page">หน้าที่พบปัญหา</label>
        <select id="report-page" name="page">${options(allPages.map(([id, , title]) => [id, title]), allPages.some(([id]) => id === from) ? from : 'overview')}</select></div>
      <div class="formgroup"><label for="report-time">เวลาที่พบ (เวลาไทย)</label><input id="report-time" name="time" type="datetime-local" value="${esc(now)}"></div>
      <div class="formgroup"><label for="report-symptom">อาการ</label>
        <textarea id="report-symptom" name="symptom" maxlength="1000" rows="4" placeholder="กดอะไร คาดว่าจะเห็นอะไร และเห็นอะไรแทน"></textarea></div>
      <p class="field-hint">ห้ามใส่ข้อมูลลูกค้า รหัสผ่าน หรือรหัสลับ</p>
      <button type="submit" class="btn primary">คัดลอกข้อความ</button>
      <div class="formgroup" id="report-result" hidden><label for="report-text">ข้อความสำหรับส่ง</label><textarea id="report-text" rows="8" readonly></textarea></div>
    </form>`, '', 'info');
}

// Drawn by React (web/report); `reportPage` above is the old screen. The text is built by the shell on submit.
const reportView = (params) => statePageView('report', 'แจ้งปัญหา', reportPage, params);
statePages.report = {
  label: 'แจ้งปัญหา',
  mount: (element, params, onError) => reactPages.mountReport(element, {
    from: params.get('from') || 'overview', now: localInput(new Date().toISOString()), support: state.support || '',
    pages: allPages.map(([id, , title]) => [id, title]),
  }, onError),
};

function reportText(form) {
  const { page, time, symptom } = Object.fromEntries(new FormData(form));
  const title = allPages.find(([id]) => id === page)?.[2] ?? page;
  return [
    'แจ้งปัญหา BAAI Team Hub',
    'หน้า: ' + title,
    'เวลา (ไทย): ' + String(time).replace('T', ' '),
    'อาการ: ' + (String(symptom).trim() || '-'),
    'สิทธิ์: ' + labels.role[state.user.role],
    `จอ: ${window.innerWidth}x${window.innerHeight}`,
    lastFailure?.id ? `รหัสคำขอที่ล้มเหลวล่าสุด: ${lastFailure.id} (${lastFailure.status})` : 'รหัสคำขอที่ล้มเหลว: ไม่มี',
  ].join('\n');
}

app.addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id === 'report-form') {
    event.preventDefault();
    const box = document.getElementById('report-text');
    box.value = reportText(form);
    document.getElementById('report-result').hidden = false;
    try {
      await navigator.clipboard.writeText(box.value);
      showNotice('คัดลอกแล้ว วางในช่องทางติดต่อได้เลย', false, '', false);
    } catch {
      box.select();
      showNotice('คัดลอกอัตโนมัติไม่ได้ เลือกข้อความแล้วคัดลอกเอง', true);
    }
    return;
  }
  if (form.id !== 'profile-form' || form.closest('#react-page')) return;
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  const error = document.getElementById('profile-error');
  button.disabled = true;
  error.textContent = '';
  try {
    await request('/api/profile', {
      intro: form.elements.intro.value, ask_me: form.elements.ask_me.value,
      avatar_file_id: profileAvatar, version: form.elements.version.value || null,
    });
    render();
    showNotice('บันทึกโปรไฟล์แล้ว');
  } catch (failure) {
    button.disabled = false;
    error.textContent = failure.message;
  }
});

app.addEventListener('change', async (event) => {
  if (event.target.id !== 'profile-avatar' || event.target.closest('#react-page')) return;
  const [file] = event.target.files;
  if (!file) return;
  const error = document.getElementById('profile-error');
  error.textContent = 'กำลังอัปโหลดรูป…';
  try {
    if (file.size > evidenceMax) throw new Error('รูปใหญ่เกิน 5 MB');
    const response = await fetch('/api/files', { method: 'POST', body: file, headers: {
      'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), 'X-Upload-Key': crypto.randomUUID() } });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    if (!result.mime.startsWith('image/')) throw new Error('เลือกไฟล์รูปภาพ');
    profileAvatar = result.id;
    error.textContent = 'อัปโหลดแล้ว กด “บันทึกโปรไฟล์” เพื่อใช้รูปนี้';
  } catch (failure) {
    error.textContent = failure.message;
  }
});

// Drawn by React (web/profile); `profileView` above is the old screen.
const loadProfile = (params, sequence) => loadReactSection({
  name: 'profile', label: 'โปรไฟล์', url: profileUrl(params), element: 'profile-content', sequence,
  legacy: profileView, loading: 'กำลังโหลดโปรไฟล์…',
  mount: (element, data, onError) => reactPages.mountProfile(element, {
    data, request: (url, body) => request(url, body), shell: { teamName: state.user.team_name, employee: state.employee ?? null, uploads: Boolean(state.uploads) },
    saved: () => { render(); showNotice('บันทึกโปรไฟล์แล้ว'); },
  }, onError),
});
