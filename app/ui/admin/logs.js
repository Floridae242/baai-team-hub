// Admin Center: system status and logs. What is on screen is kept here, so re-drawing the page
// (after saving a note, for example) does not lose the reading position or the pause.
const logTabs = [['', 'การทำงานของระบบ'], ['history', 'ประวัติการเปลี่ยนแปลง'], ['notes', 'บันทึกผู้ดูแล']];
const logFilterKeys = ['module', 'level', 'outcome', 'from', 'to', 'q', 'recent'];
const logLevelColors = { info: 'gray', warning: 'orange', error: 'red' };
const logLevelSymbols = { info: 'info', warning: 'status-warning', error: 'status-blocked' };
let logView = null;
let logTimer = null;

const logTabLinks = (current) => `<nav class="row-actions log-tabs" aria-label="ประเภทบันทึก">${logTabs.map(([tab, label]) =>
  `<a class="btn ${tab === current ? 'primary' : 'secondary'}" href="${esc(admLink('logs', tab ? { tab } : {}))}"${tab === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;

const logQuery = (params) => new URLSearchParams(logFilterKeys.filter((key) => params.get(key)).map((key) => [key, params.get(key)]));
const onLogList = () => {
  const { page, params } = route();
  return page === 'admin' && params.get('view') === 'logs' && !params.get('tab');
};

async function admLogs(params) {
  const tab = params.get('tab') || '';
  if (tab === 'history') return logTabLinks(tab) + await admAudit(params);
  if (tab === 'notes') return logTabLinks(tab) + await logNotes();
  const query = logQuery(params);
  const key = query.toString();
  const summary = await request('/api/admin/logs/summary');
  if (logView?.key !== key) {
    const data = await request('/api/admin/logs?' + query);
    logView = { key, query, items: data.items, waiting: [], cursor: data.latest_seq, hasMore: data.has_more,
      loadedAt: data.loaded_at, paused: false, open: null, detail: null, failed: false };
  }
  logView.summary = summary;
  const choose = (name, label, items) => `<div class="formgroup"><label for="log-${name}">${label}</label>
    <select id="log-${name}" data-filter="${name}">${options(items.map((item) => [item.value, item.label]), params.get(name) || '', 'ทั้งหมด')}</select></div>`;
  const date = (name, label) => `<div class="formgroup"><label for="log-${name}">${label}</label>
    <input id="log-${name}" type="date" data-filter="${name}" value="${esc(params.get(name) || '')}"></div>`;
  return logTabLinks(tab) + '<div id="log-overview"></div>' +
    `<form class="adm-filters" data-adm-form="filter" role="search">
      <div class="formgroup"><label for="log-q">รหัสอ้างอิง/เหตุการณ์</label>
        <input id="log-q" name="q" type="search" maxlength="80" value="${esc(params.get('q') || '')}"></div>
      ${choose('module', 'โมดูล', summary.modules)}${choose('level', 'ระดับ', summary.levels)}${choose('outcome', 'ผลลัพธ์', summary.outcomes)}
      ${date('from', 'ตั้งแต่')}${date('to', 'ถึง')}
      <button type="submit" class="btn secondary">ค้นหา</button>
      ${[...query.keys()].length ? textLink(admLink('logs'), 'ล้างตัวกรอง') : ''}</form>
    <div id="log-live"></div>`;
}

// Called once the page frame is on screen.
function showLogs() {
  drawLogs();
  // Rows kept from an earlier visit catch up at once.
  void pollLogs().then(scheduleLogs);
}

function logOverview(summary) {
  const jobs = summary.jobs.map((job) => `<li><a href="${esc(admLink('logs', { q: job.job_id ?? job.code }))}">${esc(job.label)}</a>
    ${pill(job.outcome_name, job.outcome === 'failed' ? 'red' : job.outcome === 'success' ? 'green' : 'orange')}
    <span class="field-hint">เริ่ม ${job.started_at ? esc(timeLabel(job.started_at)) : '-'} · จบ ${job.finished_at ? esc(timeLabel(job.finished_at)) : 'ยังไม่จบ'}</span></li>`).join('');
  const sources = summary.sources.map((source) => `<li><b>${esc(source.label)}</b> ${pill(...admStatusState[source.state])}
    <span class="field-hint">${esc(source.detail)}</span></li>`).join('');
  return `<div class="adm-cards"><a class="adm-card" data-card="errors_hour" href="${esc(admLink('logs', { level: 'error', recent: 1 }))}">
      <strong class="adm-count">${summary.errors_hour}</strong><span>ข้อผิดพลาดใน 1 ชั่วโมง</span><span class="adm-go">ดูเหตุการณ์</span></a></div>` +
    panel('งานล่าสุด', `<div class="section-body">${jobs ? `<ul class="log-list">${jobs}</ul>` : '<p class="sub">ยังไม่มีงานที่ระบบบันทึกไว้</p>'}</div>`, '', 'status-pending') +
    panel('แหล่งข้อมูล', `<div class="section-body"><ul class="log-list">${sources}</ul>
      <p class="field-hint">เก็บเหตุการณ์ทางเทคนิคในฐานข้อมูล ${summary.retention_days} วัน บันทึกผู้ดูแลและประวัติการเปลี่ยนแปลงไม่ถูกลบ</p></div>`, '', 'info');
}

const logDetails = (event) => event.restricted ? '<p class="field-hint">รายละเอียดของเหตุการณ์เซิร์ฟเวอร์จำกัดสิทธิ์ ส่งรหัสเหตุการณ์และเวลาให้ DevSecOps</p>' :
  event.details.length ? `<dl class="log-facts">${event.details.map((item) => `<div><dt>${esc(item.label)}</dt><dd>${esc(item.value)}</dd></div>`).join('')}</dl>` : '';

function logDetail(detail) {
  const { event } = detail;
  const reference = event.request_id ?? event.job_id;
  return `<div class="log-detail">
    <p><b>เกิดอะไรขึ้น</b> ${esc(event.label)} · ${esc(event.outcome_name)}</p>
    <p><b>เมื่อไหร่</b> ${esc(timeLabel(event.at))}${event.repeats > 1 ? ` ถึง ${esc(timeLabel(event.last_at))} รวม ${event.repeats} ครั้ง` : ''}</p>
    <p><b>เกี่ยวกับ</b> ${esc(event.module_name)}${event.user_name ? ' · ' + esc(event.user_name) : ''}</p>
    ${event.target ? `<p><b>รายการที่เกี่ยวข้อง</b> ${textLink(event.target.href, event.target.title)}</p>` : ''}
    ${event.next ? `<p><b>ตรวจต่อ</b> ${esc(event.next)}</p>` : ''}
    <p class="field-hint">${reference ? `รหัสอ้างอิง ${esc(reference)} · ` : ''}สภาพแวดล้อม ${esc(event.environment === 'unspecified' ? 'ไม่ได้ระบุ' : event.environment)} · รุ่น ${esc(event.version)}</p>
    ${logDetails(event)}
    ${detail.related.length ? `<p><b>เหตุการณ์ในคำขอหรืองานเดียวกัน</b></p><ul class="log-list">${detail.related.map((item) =>
      `<li>${esc(item.label)} · ${esc(item.outcome_name)} · ${esc(timeLabel(item.at))}</li>`).join('')}</ul>` : ''}
    ${detail.notes.length ? `<p><b>บันทึกผู้ดูแล</b></p>${detail.notes.map(logNoteView).join('')}` : ''}
    <div class="row-actions"><button type="button" class="btn secondary" data-log="note" data-id="${event.id}" data-reference="${esc(reference ?? '')}">เพิ่มบันทึกผู้ดูแล</button></div></div>`;
}

function logRow(event) {
  const open = logView.open === event.id;
  return `<article class="compact-item log-row" data-event="${event.id}"><div class="itemtop"><h3>${esc(event.label)}</h3>
    <div class="badges">${pill(event.level_name, logLevelColors[event.level], logLevelSymbols[event.level])}${pill(event.outcome_name)}</div></div>
    <p class="field-hint">${esc(timeLabel(event.last_at))} · ${esc(event.module_name)} · <code>${esc(event.code)}</code>${event.repeats > 1 ? ` · ${event.repeats} ครั้ง` : ''}${event.notes ? ` · บันทึก ${event.notes}` : ''}</p>
    <div class="row-actions"><button type="button" class="btn secondary" data-log="open" data-id="${event.id}" aria-expanded="${open}">${open ? 'ปิดรายละเอียด' : 'ดูรายละเอียด'}</button></div>
    ${open ? (logView.detail ? logDetail(logView.detail) : '<div class="loading-block" role="status"><span>กำลังโหลด…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div>') : ''}</article>`;
}

function drawLogStatus() {
  const target = document.getElementById('log-status');
  if (!target) return;
  const loaded = esc(timeLabel(logView.loadedAt));
  target.innerHTML = logView.failed ? `<span role="alert">โหลดล่าสุดไม่สำเร็จ ข้อมูลที่เห็นเป็นของ ${loaded}</span>` :
    logView.paused ? `หยุดชั่วคราว · ข้อมูลเมื่อ ${loaded}` : logView.query.get('to') ? `กำลังดูข้อมูลย้อนหลัง · โหลดเมื่อ ${loaded}` : `ติดตามสด · อัปเดตล่าสุดเมื่อ ${loaded}`;
  const button = document.getElementById('log-new');
  button.hidden = !logView.waiting.length;
  button.textContent = `มี ${logView.waiting.length} เหตุการณ์ใหม่`;
}

const logEmpty = () => empty(logView.query.toString() ? 'ไม่พบเหตุการณ์ที่ตรงกับตัวกรอง' : 'ยังไม่มีเหตุการณ์');

function drawLogs() {
  const live = document.getElementById('log-live');
  if (!live || !logView) return;
  document.getElementById('log-overview').innerHTML = logOverview(logView.summary);
  live.innerHTML = `<div class="log-bar"><p id="log-status" class="field-hint" aria-live="polite"></p>
      <div class="row-actions"><button type="button" class="btn secondary" data-log="pause" aria-pressed="${logView.paused}">${logView.paused ? 'ติดตามสดต่อ' : 'หยุดชั่วคราว'}</button>
      <button type="button" class="btn primary" id="log-new" data-log="show" hidden></button></div></div>` +
    panel('เหตุการณ์ล่าสุด', `<div id="log-rows">${logView.items.map(logRow).join('') || logEmpty()}</div>
      ${logView.hasMore ? '<div class="section-body"><button type="button" class="btn secondary" data-log="older">โหลดรายการเก่ากว่า</button></div>' : ''}`, '', 'info');
  drawLogStatus();
}

function drawLogRows() {
  const rows = document.getElementById('log-rows');
  if (rows) rows.innerHTML = logView.items.map(logRow).join('') || logEmpty();
  drawLogStatus();
}

// The reader is at the top while the first row has not scrolled off the screen.
const atLogTop = () => (document.getElementById('log-rows')?.getBoundingClientRect().top ?? 0) >= 0;

// Rows already on screen update in place; new ones wait unless the reader is at the top with nothing open.
function takeLogs(found) {
  const shown = new Map(logView.items.map((item) => [item.id, item]));
  const queued = new Map(logView.waiting.map((item) => [item.id, item]));
  for (const item of found) {
    if (shown.has(item.id)) shown.set(item.id, item);
    else queued.set(item.id, item);
  }
  logView.items = logView.items.map((item) => shown.get(item.id));
  logView.waiting = [...queued.values()].sort((a, b) => b.id - a.id);
  if (logView.waiting.length && atLogTop() && logView.open === null && !modal.open) showWaitingLogs();
  else drawLogRows();
}

function showWaitingLogs() {
  logView.items = [...logView.waiting, ...logView.items];
  logView.waiting = [];
  drawLogRows();
}

async function pollLogs() {
  const view = logView;
  if (!view || view.paused || document.hidden || !onLogList() || view.query.get('to')) return;
  try {
    // A little overlap catches rows committed out of order; duplicates are merged by id.
    const query = new URLSearchParams(view.query);
    query.set('after', Math.max(0, view.cursor - 5));
    const data = await request('/api/admin/logs?' + query);
    const summary = await request('/api/admin/logs/summary');
    if (view !== logView || view.paused || !onLogList()) return;
    const known = new Map([...view.items, ...view.waiting].map((item) => [item.id, item.seq]));
    view.cursor = data.latest_seq;
    view.loadedAt = data.loaded_at;
    view.failed = false;
    view.summary = summary;
    document.getElementById('log-overview').innerHTML = logOverview(summary);
    const changed = data.items.filter((item) => known.get(item.id) !== item.seq);
    if (changed.length) takeLogs(changed);
    else drawLogStatus();
  } catch {
    if (view !== logView || !onLogList()) return;
    view.failed = true;
    drawLogStatus();
  }
}

function scheduleLogs() {
  clearTimeout(logTimer);
  if (!onLogList()) return;
  logTimer = setTimeout(async () => {
    await pollLogs();
    scheduleLogs();
  }, window.baaiLogInterval || 15000);
}

async function openLog(id) {
  logView.open = logView.open === id ? null : id;
  logView.detail = null;
  drawLogRows();
  if (logView.open === null) return;
  const detail = await request('/api/admin/logs/event?id=' + id);
  if (logView.open !== id) return;
  logView.detail = detail;
  drawLogRows();
  document.querySelector(`[data-event="${id}"] [data-log="open"]`)?.focus({ preventScroll: true });
}

async function olderLogs() {
  const view = logView;
  const query = new URLSearchParams(view.query);
  query.set('before', Math.min(...view.items.map((item) => item.id)));
  const data = await request('/api/admin/logs?' + query);
  if (view !== logView) return;
  view.items = [...view.items, ...data.items];
  view.hasMore = data.has_more;
  drawLogs();
}

function logNoteView(note) {
  return `<article class="compact-item"><p class="evidence">${esc(note.body)}</p>
    <p class="field-hint">${esc(note.author_name)} · ${esc(timeLabel(note.created_at))}${note.reference ? ' · รหัสอ้างอิง ' + esc(note.reference) : ''}${note.updated_at !== note.created_at ? ' · แก้ล่าสุด ' + esc(timeLabel(note.updated_at)) : ''}</p>
    ${note.revisions.length ? `<details><summary>ประวัติการแก้ไข ${note.revisions.length} ครั้ง</summary><ul class="log-list">${note.revisions.map((item) =>
      `<li><span class="evidence">${esc(item.body)}</span> <span class="field-hint">แก้โดย ${esc(item.editor_name)} เมื่อ ${esc(timeLabel(item.edited_at))}</span></li>`).join('')}</ul></details>` : ''}
    <div class="row-actions"><button type="button" class="btn secondary" data-log="edit" data-id="${esc(note.id)}">แก้บันทึก</button></div></article>`;
}

let shownNotes = [];

async function logNotes() {
  shownNotes = (await request('/api/admin/logs/notes')).items;
  return panel('บันทึกผู้ดูแล', shownNotes.map(logNoteView).join('') || empty('ยังไม่มีบันทึก'),
    '<button type="button" class="btn primary" data-log="note">เพิ่มบันทึก</button>', 'document');
}

const noteHint = '<p class="field-hint">ห้ามใส่รหัสผ่าน โทเคน หรือรายละเอียดลูกค้า</p>';

function noteDialog(eventId, reference) {
  formDialog('เพิ่มบันทึกผู้ดูแล', eventId ? 'บันทึกประกอบเหตุการณ์นี้' : 'ข้อสังเกต การประสานงาน หรือผลการแก้ไข',
    hidden('event_id', eventId || '') + area('body', 'บันทึก', '') +
    field('reference', 'รหัสอ้างอิงที่เกี่ยวข้อง', reference || '', { required: false, max: 80 }) + noteHint, '/api/admin/note', 'note');
}

function noteEditDialog(id) {
  const note = [...shownNotes, ...(logView?.detail?.notes ?? [])].find((item) => item.id === id);
  if (!note) return;
  formDialog('แก้บันทึกผู้ดูแล', 'ข้อความเดิมยังอยู่ในประวัติการแก้ไข',
    hidden('id', note.id) + hidden('version', note.updated_at) + area('body', 'บันทึก', note.body) + noteHint, '/api/admin/note', 'note');
}

// Saving a note must not redraw the page the admin is reading.
async function submitNote(form) {
  const button = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.formerror');
  errorBox.hidden = true;
  saving = true;
  button.disabled = true;
  try {
    await request(form.dataset.endpoint, Object.fromEntries(new FormData(form)));
    draftChanged = false;
    modal.close();
    await afterNote();
    showNotice('บันทึกแล้ว');
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
    errorBox.focus();
  } finally {
    saving = false;
    button.disabled = false;
  }
}

// After saving, reload only what the note changed.
async function afterNote() {
  if (!onLogList()) return render();
  const id = logView.open;
  if (id === null) return;
  logView.detail = await request('/api/admin/logs/event?id=' + id);
  logView.items = logView.items.map((item) => (item.id === id ? { ...item, notes: logView.detail.notes.length } : item));
  drawLogRows();
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-log]');
  if (!button) return;
  const { log, id, reference } = button.dataset;
  const failed = (error) => showNotice(error.message, true);
  if (log === 'open') void openLog(Number(id)).catch(failed);
  else if (log === 'older') void olderLogs().catch(failed);
  else if (log === 'show') showWaitingLogs();
  else if (log === 'note') noteDialog(id, reference);
  else if (log === 'edit') noteEditDialog(id);
  else if (log === 'pause') {
    logView.paused = !logView.paused;
    button.textContent = logView.paused ? 'ติดตามสดต่อ' : 'หยุดชั่วคราว';
    button.setAttribute('aria-pressed', String(logView.paused));
    drawLogStatus();
    // Resuming is asking to see what came in meanwhile.
    if (!logView.paused) {
      void pollLogs().then(() => {
        if (logView.open === null) showWaitingLogs();
        scheduleLogs();
      });
    }
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && onLogList()) void pollLogs().then(scheduleLogs);
});
