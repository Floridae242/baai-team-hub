// Behaviour every page shares: how long to wait for the system, what to say when it does not answer,
// keeping the reader's place, and pointing at what was just saved.
const requestLimits = { read: 20000, write: 45000 };
const unreachable = {
  read: 'เชื่อมต่อระบบไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง',
  // A write may have arrived even though the answer did not, so the person is told to look before repeating it.
  write: 'ยังไม่ได้รับคำตอบจากระบบ ข้อความที่กรอกยังอยู่ ตรวจในรายการว่าบันทึกแล้วหรือยังก่อนกดบันทึกอีกครั้ง',
};

async function exchange(url, body, signal) {
  const writing = body !== undefined;
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, window.baaiRequestTimeout || requestLimits[writing ? 'write' : 'read']);
  signal?.addEventListener('abort', stop, { once: true });
  let response;
  try {
    response = await fetch(url, { signal: controller.signal, ...(writing ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    } : {}) });
    if (response.redirected && !response.headers.get('Content-Type')?.includes('application/json')) {
      throw Object.assign(new Error('กรุณาลงชื่อเข้าใช้และเปิดจากลิงก์ภายในทีม'), { status: 401 });
    }
    return { response, result: await response.json() };
  } catch (error) {
    // Left the page: the caller drops the result.
    if (signal?.aborted || error.status) throw error;
    // No status: nothing usable came back, whether the network, the wait or a proxy page was the cause.
    throw new Error(unreachable[writing ? 'write' : 'read']);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

let routeAbort;
const routeSignal = () => routeAbort?.signal;
// Reads asked for by the page being left are no longer wanted.
function newRouteSignal() {
  routeAbort?.abort();
  routeAbort = new AbortController();
  return routeAbort.signal;
}

const loadingBlock = (label) => `<div class="loading-block" role="status"><span>${label}</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div>`;

// The main column scrolls on a narrow screen and the window on a wide one.
function scroller() {
  const main = document.getElementById('main');
  return main && /auto|scroll/.test(getComputedStyle(main).overflowY) ? main : document.scrollingElement;
}

const places = new Map();
const detailKeys = ['id', 'site'];
let pendingPlace = null;
let renderedHash = '';

function rememberPlace(event) {
  const from = new URL(event.oldURL).hash;
  places.set(from, scroller().scrollTop);
  const [fromPage, fromQuery = ''] = from.split('?');
  const [toPage, toQuery = ''] = location.hash.split('?');
  const closed = fromPage === toPage && detailKeys.some((key) =>
    new URLSearchParams(fromQuery).has(key) && !new URLSearchParams(toQuery).has(key));
  // Going back in history, or closing a detail to its list, returns to the same spot.
  const revisit = history.state?.visited || closed;
  pendingPlace = revisit && places.has(location.hash) ? places.get(location.hash) : null;
}

// Content can arrive in parts, so this is tried again until the page is tall enough.
function restoreScroll() {
  history.replaceState({ ...history.state, visited: true }, '');
  if (pendingPlace === null) return;
  scroller().scrollTop = pendingPlace;
  if (Math.abs(scroller().scrollTop - pendingPlace) < 2) pendingPlace = null;
}

// Containers whose old list stays on screen, dimmed, while the same page fetches a newer one.
const keptContainers = ['community-content', 'leaderboard', 'notice-content'];

// Called before the page is replaced; the data-page mark still describes what is on screen.
function keepWhileUpdating(page, params) {
  const shown = app.querySelector('.content')?.dataset.page;
  const same = shown === page && !params.has('id') && renderedHash && !new URLSearchParams(renderedHash.split('?')[1]).has('id');
  renderedHash = location.hash || '#';
  if (!same) return [];
  return keptContainers.map((id) => [id, document.getElementById(id)]).filter(([, element]) => element && !element.querySelector('.loading-block'))
    .map(([id, element]) => [id, element.innerHTML]);
}

function showKept(kept) {
  for (const [id, html] of kept) {
    const element = document.getElementById(id);
    if (!element) continue;
    element.innerHTML = '<p class="updating-note" role="status">กำลังอัปเดต…</p>' + html;
    element.classList.add('is-updating');
    element.setAttribute('aria-busy', 'true');
  }
}

function settled(element) {
  element.classList.remove('is-updating');
  element.removeAttribute('aria-busy');
}

let justSaved;
// Points once at what was just written, wherever it is drawn.
function markSaved() {
  if (!justSaved) return;
  const found = app.querySelectorAll(`[data-record="${CSS.escape(String(justSaved))}"]`);
  if (!found.length) return;
  found.forEach((element) => element.classList.add('just-saved'));
  justSaved = undefined;
}

let bellCheckedAt = 0;
// Nothing polls for notifications; coming back to the tab asks once and changes only the bell.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !state || Date.now() - bellCheckedAt < (window.baaiBellInterval ?? 30000)) return;
  bellCheckedAt = Date.now();
  let unread;
  try {
    ({ unread } = await request('/api/notifications'));
  } catch {
    return;
  }
  if (unread === undefined || unread === state.unread) return;
  const more = unread > state.unread;
  state.unread = unread;
  const bell = app.querySelector('.bell');
  if (!bell) return;
  bell.setAttribute('aria-label', `การแจ้งเตือน ยังไม่อ่าน ${unread} รายการ`);
  bell.querySelector('.bell-count')?.remove();
  if (unread) bell.insertAdjacentHTML('beforeend', `<span class="bell-count" aria-hidden="true">${unread > 99 ? '99+' : unread}</span>`);
  const list = document.getElementById('notice-content');
  if (more && list && !list.querySelector('.new-notices')) {
    list.insertAdjacentHTML('afterbegin', `<p class="new-notices">${action('render', `มีการแจ้งเตือนใหม่ ยังไม่อ่าน ${unread} รายการ · แสดง`)}</p>`);
  }
});
