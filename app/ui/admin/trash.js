// Trash bin: the shared delete button, the confirmation, and the two trash screens.
let trashSequence = 0;

const trashButton = (type, id, label = 'ลบ') =>
  `<button type="button" class="btn secondary" data-action="trash" data-id="${esc(type + ':' + id)}">${esc(label)}</button>`;
// The "⋯" menu on a post: its author and the managers get it, on lists and detail pages.
const postMenu = (type, post) => (isManager() || post.author_id === state.user.id ?
  `<details class="more-menu"><summary aria-label="ตัวเลือกเพิ่มเติมของ ${esc(post.title)}">⋯</summary>
    <div class="more-items">${trashButton(type, post.id, 'ลบโพสต์')}</div></details>` : '');
const managerTrash = (type, id, label = 'ลบ') => (isManager() ? trashButton(type, id, label) : '');
// Replaced by a banner when the missing item turns out to be in a trash this person may see.
const trashSlot = (type, id, fallback) => `<div data-trash-state="${esc(type + ':' + id)}">${fallback}</div>`;

async function trashDialog(target) {
  const [type, id] = target.split(':');
  try {
    const plan = await request('/api/trash/delete', { type, id, preview: true });
    const effects = plan.lines.length ?
      `<p><strong>ผลที่จะเกิด</strong></p><ul>${plan.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` :
      '<p>ไม่มีรายการย่อยที่ได้รับผล</p>';
    formDialog('ย้ายไปถังขยะ', `${plan.type_label}: ${plan.title}`,
      hidden('type', type) + hidden('id', id) + hidden('expected', plan.expected) + effects +
      '<p class="field-hint">กู้คืนได้จากถังขยะ รายการย่อยจะกลับมาพร้อมกัน</p>' + area('reason', 'เหตุผล', '', plan.needs_reason),
      '/api/trash/delete', 'trash', { submit: '<button type="submit" class="btn primary">ย้ายไปถังขยะ</button>' });
  } catch (error) {
    showNotice(error.message, true);
  }
}

// Leaves the page of the item that was just deleted, then reloads.
function afterTrash(id) {
  const { page, params } = route();
  for (const key of ['id', 'site']) {
    if (params.get(key) !== id) continue;
    params.delete(key);
    history.replaceState(null, '', link(page, params));
  }
}

async function restoreFromTrash(button) {
  const [type, id] = button.dataset.id.split(':');
  button.disabled = true;
  try {
    const result = await request('/api/trash/restore', { type, id });
    showNotice(result.already ? 'รายการนี้ถูกกู้คืนแล้ว' : 'กู้คืนแล้ว');
    await refresh();
  } catch (error) {
    button.disabled = false;
    showNotice(error.message, true);
  }
}

const restoreButton = (item) => `<button type="button" class="btn primary" data-action="trash-restore" data-id="${esc(item.type + ':' + item.id)}">กู้คืน</button>`;
const trashFacts = (item) => `ลบโดย ${item.deleted_by_name ?? 'ไม่ทราบ'} · ${timeLabel(item.deleted_at)}${item.reason ? ' · เหตุผล: ' + item.reason : ''}`;
const trashRowView = (item) => `<article class="compact-item trash-row">
  <div class="itemtop"><h3>${esc(item.title)}</h3>${pill(item.type_label, 'blue')}</div>
  <p class="sub">${item.creator_name ? 'ผู้สร้าง ' + esc(item.creator_name) + ' · ' : ''}${esc(trashFacts(item))}</p>
  ${item.blocked ? `<p class="field-hint">${esc(item.blocked)}</p>` : ''}
  <div class="row-actions">${item.can_restore ? restoreButton(item) : '<span class="field-hint">ผู้ดูแลหรือหัวหน้าทีมเป็นผู้กู้คืน</span>'}</div></article>`;

function trashPage(params) {
  const scope = isManager() && params.get('scope') === 'team' ? 'team' : 'mine';
  const sequence = ++trashSequence;
  const drawn = routeRender;
  queueMicrotask(() => void (reactSection('trash') ? loadTrash(params, scope, drawn) : trashLoad(params, scope, sequence)));
  const tabs = isManager() ? buttonLink(link('trash'), 'ของฉัน', scope === 'mine' ? 'primary' : 'secondary') +
    buttonLink(link('trash', { scope: 'team' }), 'ของทีม', scope === 'team' ? 'primary' : 'secondary') : '';
  return heading(scope === 'team' ? 'ถังขยะของทีม' : 'ถังขยะของฉัน',
    scope === 'team' ? 'รายการที่ถูกลบของทีม กู้คืนได้ ยังไม่มีการลบถาวร' : 'โพสต์ หัวข้อ ความคิดเห็น และการ์ดของคุณที่คุณลบเอง',
    tabs ? `<div class="row-actions">${tabs}</div>` : '') + '<div id="trash-content"><div class="loading-block" role="status"><span>กำลังโหลด…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
}

function trashQuery(params, scope) {
  const query = new URLSearchParams({ scope });
  for (const key of ['type', 'by', 'from', 'to', 'q']) if (params.get(key)) query.set(key, params.get(key));
  return query;
}

// Drawn by React (web/trash); `trashLoad` below is the old screen.
const loadTrash = (params, scope, sequence) => loadReactSection({
  name: 'trash', label: 'ถังขยะ', url: '/api/trash?' + trashQuery(params, scope), element: 'trash-content', sequence,
  legacy: (data) => trashContentHtml(data, params, scope), loading: 'กำลังโหลด…',
  mount: (element, data, onError) => reactPages.mountTrash(element, { data, scope, query: params.toString() }, onError),
});

function trashContentHtml(data, params, scope) {
  const chosen = (key) => params.get(key) || '';
  const pick = (name, label, items, any) => `<div class="formgroup"><label for="trash-${name}">${label}</label>
    <select id="trash-${name}" name="${name}">${options(items, chosen(name), any)}</select></div>`;
  const input = (name, label, type) => `<div class="formgroup"><label for="trash-${name}">${label}</label>
    <input id="trash-${name}" name="${name}" type="${type}" maxlength="120" value="${esc(chosen(name))}"></div>`;
  return `<form class="adm-filters" data-trash-filter="${scope}" role="search">
    ${input('q', 'ค้นชื่อรายการ', 'search')}${pick('type', 'ประเภท', data.types.map((item) => [item.value, item.label]), 'ทุกประเภท')}
    ${scope === 'team' ? pick('by', 'ผู้ลบ', data.people.map((item) => [item.id, item.display_name]), 'ทุกคน') : ''}
    ${input('from', 'ลบตั้งแต่วันที่', 'date')}${input('to', 'ถึงวันที่', 'date')}
    <button type="submit" class="btn secondary">ค้นหา</button></form>
    ${scope === 'mine' ? `<p class="field-hint">กู้คืนเองได้ภายใน ${data.days} วันนับจากวันที่ลบ</p>` : ''}` +
    panel(`${data.total} รายการ`, data.items.map(trashRowView).join('') || empty('ไม่มีรายการในถังขยะ'), '', 'document');
}

async function trashLoad(params, scope, sequence) {
  let html;
  try {
    html = trashContentHtml(await request('/api/trash?' + trashQuery(params, scope)), params, scope);
  } catch (error) {
    html = `<p role="alert">${esc(error.message)}</p>${action('render', 'ลองอีกครั้ง')}`;
  }
  const target = sequence === trashSequence && document.getElementById('trash-content');
  if (target) target.innerHTML = html;
}

async function fillTrashSlot(slot) {
  const [type, id] = slot.dataset.trashState.split(':');
  try {
    const item = await request('/api/trash/item?' + new URLSearchParams({ type, id }));
    slot.innerHTML = `<div class="trash-banner" role="status"><p><strong>รายการนี้อยู่ในถังขยะ</strong> ${esc(item.type_label)}: ${esc(item.title)}</p>
      <p class="sub">${esc(trashFacts(item))}</p>${item.blocked ? `<p class="field-hint">${esc(item.blocked)}</p>` : ''}
      <div class="row-actions">${item.can_restore ? restoreButton(item) : '<span class="field-hint">ติดต่อผู้ดูแลหรือหัวหน้าทีมเพื่อกู้คืน</span>'}</div></div>`;
  } catch {
    // Not in a trash this person may see: the page keeps saying it was not found.
  }
}
new MutationObserver(() => {
  for (const slot of document.querySelectorAll('[data-trash-state]:not([data-checked])')) {
    slot.dataset.checked = '1';
    void fillTrashSlot(slot);
  }
}).observe(document.body, { childList: true, subtree: true });
