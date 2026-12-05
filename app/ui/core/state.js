// Page elements, shared state, the address and requests.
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

async function request(url, body, signal) {
  const { response, result } = await exchange(url, body, signal);
  if (response.status >= 500 || result.reference) lastFailure = { id: response.headers.get('x-request-id'), at: Date.now(), status: response.status };
  if (!response.ok) {
    throw Object.assign(new Error(result.error || 'โหลดข้อมูลไม่สำเร็จ'), {
      status: response.status, identitySubject: result.identity_subject, canBootstrap: result.can_bootstrap,
      demo: result.demo, auth: result.auth, signIn: result.sign_in, access: result.access, support: result.support,
    });
  }
  return result;
}
