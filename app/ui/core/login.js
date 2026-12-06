const signInErrors = {
  employee: 'ไม่พบข้อมูลพนักงาน กรุณาติดต่อ HR ให้ตรวจว่าอีเมลในข้อมูลพนักงานตรงกับบัญชีที่ใช้ แล้วลองใหม่หลังแก้ไขประมาณ 1 ชั่วโมง',
  hub: 'เชื่อมต่อระบบข้อมูลพนักงานไม่ได้ รอ 1–2 นาทีแล้วกดเข้าสู่ระบบอีกครั้ง',
  failed: 'ลงชื่อเข้าใช้ไม่สำเร็จ ลองอีกครั้งด้วยบัญชีที่ได้รับสิทธิ์',
  expired: 'เซสชันหมดอายุ กรุณาลงชื่อเข้าใช้อีกครั้ง',
};

function returnToWorkspace() {
  if (location.pathname === '/login') return workspaceReturn(new URLSearchParams(location.search).get('next'));
  return workspaceReturn('/' + location.hash);
}

const signInProviders = {
  entra: { name: 'Microsoft', mark: icon('profile'), kind: 'btn primary',
    note: 'หากเข้าด้วยบัญชี ZyGen ได้แล้วแต่ยังไม่มีสิทธิ์ ให้ติดต่อผู้ดูแลทีม BAAI' },
};
const providerFor = (auth) => ({ ...signInProviders, ...developerProviders() })[auth];

function signInActions(demo, signIn, auth, next) {
  const developer = developerSignIn(demo, signIn, next);
  if (developer !== null) return developer;
  const provider = providerFor(auth) || signInProviders.entra;
  return `<a class="${provider.kind} sign-in-cta" target="_top" href="${esc('/auth/login?' + new URLSearchParams({ next }))}">
      ${provider.mark}เข้าสู่ระบบด้วย ${provider.name}</a>
    <p class="sign-in-note">${provider.note}</p>`;
}

const supportLine = (support) => support ? `ติดต่อ ${support}` : 'ติดต่อผู้ดูแลทีม BAAI';

// What to do next differs for each way of being turned away.
const accessSteps = {
  not_member: (who) => `ส่งรหัสบัญชีด้านล่างให้ผู้ดูแลทีม BAAI (${who}) แล้วกด “ลองอีกครั้ง” เมื่อได้รับแจ้งว่าเพิ่มแล้ว`,
  revoked: (who) => `ถ้าคิดว่าปิดผิดคน ${who} แล้วกด “ลองอีกครั้ง” หลังได้รับการเปิดสิทธิ์`,
  employee: (who) => `ติดต่อ HR ให้ตรวจว่าอีเมลในข้อมูลพนักงานตรงกับบัญชีที่ใช้ ระบบอ่านข้อมูลใหม่ภายใน 1 ชั่วโมง ถ้ายังเข้าไม่ได้ ${who}`,
  hub: (who) => `ข้อมูลของคุณยังอยู่ รอ 1–2 นาทีแล้วกด “ลองอีกครั้ง” ถ้าเกิน 15 นาที ${who}`,
};

function renderLogin({ demo = false, signIn, auth, support } = {}) {
  const result = new URLSearchParams(location.search).get('signin');
  const reference = /^[0-9a-f-]{36}$/.exec(new URLSearchParams(location.search).get('ref') ?? '')?.[0];
  const errors = { ...signInErrors, ...developerSignInErrors() };
  const message = Object.hasOwn(errors, result) ? errors[result] : '';
  const next = returnToWorkspace();
  const account = signInAccountName(auth, demo);
  document.title = 'ลงชื่อเข้าใช้ · BAAI Team Hub';
  leaveReactPage();
  app.innerHTML = `<main id="main" tabindex="-1" class="sign-in-layout">
    <div class="sign-in-art" aria-hidden="true"></div>
    <div class="sign-in-brand">${brandIcon}<span><strong>BAAI Team Hub</strong><small>ZyGen</small></span></div>
    <div class="sign-in-card">
      <p class="sign-in-tagline">แชร์สิ่งที่รู้ · เรียนรู้ไปด้วยกัน</p>
      <h1 tabindex="-1">ยินดีต้อนรับสู่ BAAI Team Hub</h1>
      <p class="sign-in-lead">เข้าสู่ระบบด้วย${account}ที่ได้รับสิทธิ์ เพื่อดูความรู้ ชุมชน และงานของทีมไว้ในที่เดียว</p>
      ${!demo && message ? `<p class="sign-in-status sign-in-error" role="alert">${esc(message)}${reference ? `<br><span class="reference">รหัสอ้างอิง ${reference}</span>` : ''}</p>` : ''}
      ${!demo && result === 'signedout' ? '<p class="sign-in-status" role="status">ออกจาก BAAI Team Hub แล้ว</p>' : ''}
      ${signInActions(demo, signIn, auth, next)}
      ${!demo && support && message ? `<p class="sign-in-note">ช่องทางติดต่อ: ${esc(support)}</p>` : ''}
    </div>
    <p class="sign-in-footer">© 2026 ZyGen · BAAI Team Hub</p>
  </main>`;
  app.querySelector('h1').focus();
}

function renderAccessError(error, focus) {
  document.title = 'การเข้าถึง · BAAI Team Hub';
  const illustration = error.status === 403 ? 'locked' : error.status ? 'alert' : 'offline';
  leaveReactPage();
  app.innerHTML = `<main id="main" class="startup" tabindex="-1"><div class="login-brand">${brandIcon}<span>ZyGen</span></div>
    <h1 tabindex="-1">BAAI Team Hub</h1><p class="sub">ชุมชนและพื้นที่ทำงานภายในทีม BAAI</p>
    <div class="access-status">
      <p role="alert">${esc(error.message)}</p>${beeIllustration(illustration)}
    </div>
    ${error.canBootstrap ? '<p>บัญชีนี้ได้รับอนุญาตให้เป็นผู้ดูแลคนแรก กด “ตั้งค่าบัญชีผู้ดูแล”</p>' :
      accessSteps[error.access] ? `<p>${esc(accessSteps[error.access](supportLine(error.support)))}</p>` : ''}
    ${error.identitySubject && !error.canBootstrap ? `<p class="sub">แจ้งรหัสบัญชีนี้กับผู้ดูแล</p><p><code>${esc(error.identitySubject)}</code></p>` : ''}
    <div class="row-actions">${action('retry', 'ลองอีกครั้ง', '', 'primary')}
    ${error.canBootstrap ? action('bootstrap', 'ตั้งค่าบัญชีผู้ดูแล') : ''}
    ${developerRecovery(error)}
    ${providerFor(error.auth) ? action('logout', 'ออกจาก BAAI Team Hub') : ''}</div>
  </main>`;
  if (focus) app.querySelector('h1').focus();
}

function expiredSessionLink(error) {
  if (error.status !== 401 || error.signIn !== '/auth/login') return '';
  return `<a class="textbtn" href="${esc(workspaceLoginPath(returnToWorkspace(), 'expired'))}">ลงชื่อเข้าใช้อีกครั้ง</a>`;
}
