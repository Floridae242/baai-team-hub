// The calendar is drawn by React (web/). The old screen in calendar.js stays for when that is switched off:
// the BAAI_LEGACY_PAGES setting, `?ui=legacy` in the address, or a React bundle that does not load or draw.
let reactPages;
let reactLoading;
let reactBroken = false;
let unmountReact;

const reactCalendar = () => !reactBroken && new URLSearchParams(location.search).get('ui') !== 'legacy' &&
  !state?.legacy_pages?.includes('calendar');

const loadReactPages = () => reactLoading ??= import('/assets/team-hub-react.js').then((pages) => { reactPages = pages; });

const calendarView = (params) => reactCalendar() ?
  `<div id="react-page" data-stack="react">${loadingBlock('กำลังเปิดปฏิทิน…')}</div>` : calendar(params);

// Called before the shell replaces the page, so React lets go of the old elements first.
function leaveReactPage() {
  unmountReact?.();
  unmountReact = undefined;
  leaveReactSections();
}

function useOldCalendar(error) {
  console.error('React calendar unavailable', error);
  reactBroken = true;
  showNotice('เปิดปฏิทินแบบใหม่ไม่สำเร็จ ใช้แบบเดิมแทน', false, '', false);
  render();
}

function mountReactCalendar(element, params) {
  element.textContent = '';
  try {
    unmountReact = reactPages.mountCalendar(element, {
      state, query: params.toString(), narrow: matchMedia('(max-width: 760px)').matches,
      labels: { reports: labels.reports, priority: labels.priority, helpStatus, helpKinds, entries: entryLabels },
      open: (hash, control) => { pendingFocus = control; location.hash = hash; },
    }, (error) => setTimeout(() => useOldCalendar(error)));
  } catch (error) {
    setTimeout(() => useOldCalendar(error));
  }
}

function enterReactPage(page, params, focus, sequence) {
  const element = page === 'calendar' && document.getElementById('react-page');
  if (!element) return;
  if (reactPages) return mountReactCalendar(element, params);
  // Not here yet: fill this part when it is, as a page does with data that is still loading.
  void loadReactPages().then(() => {
    if (sequence !== routeRender) return;
    mountReactCalendar(element, params);
    if (focus && document.activeElement === document.body) element.querySelector('h1')?.focus();
    restoreFocus();
    restoreScroll();
    markSaved();
  }, (error) => { if (sequence === routeRender) useOldCalendar(error); });
}

// Opening the calendar directly asks for the bundle while the team data is still on its way.
if (location.hash.startsWith('#calendar') && reactCalendar()) loadReactPages().catch(() => {});

// A large team's state does not carry every task, so the month on screen is read on its own and added to it.
// Both calendars (React and the old one) draw from `state.tasks`.
async function loadMonthTasks(params, sequence) {
  if (!state.tasks_partial) return;
  const month = calendarSettings(params).month;
  const owner = state;
  owner.taskMonths ??= new Set();
  if (owner.taskMonths.has(month)) return;
  try {
    const result = await request('/api/calendar/tasks?month=' + month, undefined, routeSignal());
    if (state !== owner) return;
    owner.taskMonths.add(month);
    const known = new Set(owner.tasks.map((task) => task.id));
    const added = result.tasks.filter((task) => !known.has(task.id));
    if (result.partial) showNotice('เดือนนี้มีงานมากเกินกว่าจะแสดงครบ ใช้ตัวกรองที่หัวข้องานเพื่อดูส่วนที่เหลือ', false, '', false);
    if (!added.length) return;
    owner.tasks = [...owner.tasks, ...added];
    if (sequence === routeRender) render(document.activeElement?.tagName === 'H1');
  } catch (error) {
    if (sequence === routeRender) showNotice(error.message, false, '', false);
  }
}
