// Team settings.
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
    <div class="itemtop"><h3>${esc(member.display_name)}</h3><div class="badges">${!state.user.team_open && member.can_propose ? pill('ส่งข้อเสนอ NDP ได้', 'blue') : ''}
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

// Drawn by React (web/settings); `settingsContent` above is the old screen. The heading stays the shell's.
const loadSettings = (sequence) => loadReactSection({
  name: 'settings', label: 'ตั้งค่าทีม', url: '/api/settings', element: 'settings-content', sequence, holderId: 'react-settings',
  legacy: (value) => { config = value; return settingsContent(value); }, loading: 'กำลังโหลดการตั้งค่า…',
  taken: (value) => { config = value; },
  mount: (element, value, onError) => {
    giveShellLabels();
    return reactPages.mountSettings(element, { config: value, sites: state.sites, periods: state.periods, isAdmin: isAdminRole(), teamOpen: Boolean(state.user.team_open) }, onError);
  },
});
