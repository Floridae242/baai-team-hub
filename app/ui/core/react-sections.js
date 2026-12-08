// A part of a page that React draws (web/): the shell fetches its data, so errors, retry and the expired-session path are
// the ones every page has, then hands the data to a React page. The old screen of each stays for when React is switched off:
// the BAAI_LEGACY_PAGES setting, `?ui=legacy` in the address, or a React bundle that does not load or draw.
const brokenSections = new Set();
const sectionUnmounts = new Map();

const reactSection = (name) => !brokenSections.has(name) && new URLSearchParams(location.search).get('ui') !== 'legacy' &&
  !state?.legacy_pages?.includes(name);

// Called before the shell replaces the page, so React lets go of the old elements first. The last drawn goes first: a
// section lives inside the page that was drawn before it, and unmounting the page first would flush the section's pending update.
function leaveReactSections() {
  for (const unmount of [...sectionUnmounts.values()].reverse()) unmount();
  sectionUnmounts.clear();
}

function useOldSection(name, label, error) {
  console.error(`React ${name} unavailable`, error);
  brokenSections.add(name);
  showNotice(`เปิด${label}แบบใหม่ไม่สำเร็จ ใช้แบบเดิมแทน`, false, '', false);
  render();
}

/**
 * `legacy(data)` draws the old screen; `mount(element, data)` returns what removes the React one.
 * `loading` is what shows while the bundle arrives, `taken(data)` lets the old globals see the data.
 */
async function loadReactSection({ name, label, url, element, legacy, loading, taken, mount, sequence, holderId = 'react-page', errorHeading = '' }) {
  if (!reactSection(name)) return await loadExtra(url, element, legacy, sequence, errorHeading);
  let fetched;
  const target = await loadExtra(url, element, (data) => {
    fetched = data;
    taken?.(data);
    return `<div id="${holderId}"${holderId === 'react-page' ? ' data-stack="react"' : ''}>${loadingBlock(loading)}</div>`;
  }, sequence, errorHeading);
  const holder = target && fetched && target.querySelector('#' + holderId);
  if (!holder) return target;
  try {
    await loadReactPages();
    if (sequence !== routeRender) return target;
    holder.textContent = '';
    sectionUnmounts.set(name, mount(holder, fetched, (error) => setTimeout(() => useOldSection(name, label, error))));
  } catch (error) {
    if (sequence === routeRender) setTimeout(() => useOldSection(name, label, error));
    return target;
  }
  restoreFocus();
  restoreScroll();
  markSaved();
  return target;
}

// A whole page that React draws from the team state the shell already holds (no request of its own). The shell puts
// a holder on the page; the places it fills in itself afterwards (topic space, attachments, results) are empty leaves
// in the React page, so they are filled again once React has drawn.
const statePageView = (name, label, legacy, params) => reactSection(name) ?
  `<div id="react-page" data-stack="react">${loadingBlock(`กำลังเปิด${label}…`)}</div>` : legacy(params);

const giveShellLabels = () => reactPages.setShellLabels({ labels, rubric, helpStatus, helpKinds, type: labels.type, workCopy: workKnowledgeCopy });

function drawStatePage(name, params) {
  const element = document.getElementById('react-page');
  element.textContent = '';
  giveShellLabels();
  sectionUnmounts.set(name, statePages[name].mount(element, params,
    (error) => setTimeout(() => useOldSection(name, statePages[name].label, error))));
}

function enterStatePage(page, params, focus, sequence) {
  if (!statePages[page] || !reactSection(page) || !document.getElementById('react-page')) return;
  const { label } = statePages[page];
  const draw = () => {
    try {
      drawStatePage(page, params);
    } catch (error) {
      setTimeout(() => useOldSection(page, label, error));
      return false;
    }
    return true;
  };
  if (reactPages) return void draw();
  void loadReactPages().then(() => {
    if (sequence !== routeRender || !draw()) return;
    applySearch();
    if (focus && document.activeElement === document.body) app.querySelector('h1')?.focus();
    restoreFocus();
    void loadStateParts(params, sequence);
    restoreScroll();
    markSaved();
  }, (error) => { if (sequence === routeRender) useOldSection(page, label, error); });
}

// The places a React page leaves for the shell, filled in the same way as on the old screens.
function loadStateParts(params, sequence) {
  void loadEvidencePanels(sequence);
  void loadTopic(sequence);
  loadSkillResults(params, sequence);
  loadWorkKnowledge(sequence);
  if (document.getElementById('finder')) void loadFinder(params, sequence);
  if (document.getElementById('knowledge-recent')) loadOverviewParts(sequence);
  if (document.getElementById('react-page') && route().page === 'learning') loadLearningParts(params, sequence);
}
