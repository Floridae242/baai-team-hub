// Screens used only while developing: demo accounts and Google. A deployable build uses ui/modes-uat.js.
// Only function declarations here, so they exist before any screen is drawn.
function developerSignIn(demo, signIn, next) {
  if (demo) {
    return `<p class="sign-in-status" role="status">โหมดทดลอง · ใช้ข้อมูลสมมติ</p>
      <button type="button" class="google-button sign-in-cta" disabled aria-describedby="google-pending">
        ${googleMark()}เข้าสู่ระบบด้วย Google</button>
      <p id="google-pending" class="sign-in-note">ปุ่ม Google จะใช้ได้เมื่อผู้ดูแลระบบตั้งค่า Google OAuth แล้ว</p>
      <a class="btn primary sign-in-cta" target="_top" href="${esc(next)}">${icon('profile')}เข้าพื้นที่ทดลอง</a>`;
  }
  if (signIn !== '/auth/login') {
    return `<a class="btn primary sign-in-cta" target="_top" href="/signin-with-chatgpt?return_to=%2F">${icon('profile')}ลงชื่อเข้าใช้</a>`;
  }
  return null;
}

// Inline because the content security policy allows no external images.
function googleMark() {
  return `<svg class="google-mark" viewBox="0 0 48 48" width="22" height="22" aria-hidden="true" focusable="false">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>`;
}

function developerProviders() {
  return { google: { name: 'Google', mark: googleMark(), kind: 'google-button', note: 'เข้าได้เฉพาะบัญชีที่ผู้ดูแลทีม BAAI เพิ่มไว้' } };
}

function developerSignInErrors() {
  return { account: 'บัญชีนี้ใช้ไม่ได้ ใช้บัญชี Gmail หรือ Google Workspace ที่ผู้ดูแลเพิ่มไว้' };
}

function signInAccountName(auth, demo) {
  return auth === 'google' || demo ? 'บัญชี Google ' : 'บัญชีบริษัท';
}

function developerControls() {
  return state.demo ? '<div class="demo-control"><label for="demo-role">บัญชีทดลอง</label><select id="demo-role"></select></div>' : '';
}

function developerBanner() {
  return state.demo ? `<div class="banner">${icon('info')}ข้อมูลทดลอง · ใช้สำหรับลองระบบ</div>` : '';
}

function fillDeveloperControls() {
  if (!state.demo) return;
  document.getElementById('demo-role').innerHTML = options([
    ['member', 'สมาชิก'], ['lead', 'หัวหน้าทีม'], ['admin', 'ผู้ดูแล'], ['colleague', 'สมาชิกคนที่ 2'],
  ], { 'demo-lead': 'lead', 'demo-admin': 'admin', 'demo-colleague': 'colleague' }[state.user.id] || 'member');
}

function developerRecovery(error) {
  return error.demo ? action('demo-admin', 'กลับบัญชีผู้ดูแลทดลอง') : '';
}

// The sample knowledge post links to a page the demo server serves itself.
function originalSource(url) {
  const sample = state.demo && url === 'https://example.com/baai/aar-power-bi';
  return sample ? { href: '/demo-sources/aar-power-bi', label: 'เอกสารต้นฉบับตัวอย่าง' } : { href: url, label: new URL(url).hostname };
}

function memberSignInFields() {
  return state.auth === 'google' ? { note: 'คนที่เพิ่มไว้จะเข้าสู่ระบบด้วยบัญชี Google อีเมลนี้ได้',
    input: field('google_email', 'อีเมล Google', '', { type: 'email', max: 240 }) } : null;
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action="demo-admin"]');
  if (!button) return;
  button.disabled = true;
  void request('/__demo', { role: 'admin' }).then(() => refresh(true)).catch((error) => {
    button.disabled = false;
    showNotice(error.message, true);
  });
});

document.addEventListener('change', async (event) => {
  const control = event.target;
  if (control.id !== 'demo-role') return;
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
});
