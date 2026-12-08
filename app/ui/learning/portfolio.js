// Portfolio showcase and its "แต่งพอร์ต" editor.
const sceneNames = { office: 'ห้องทำงานยามเย็น', aar: 'ห้องอ่านบทเรียน', ctc: 'ห้องดูแลไซต์', ndp: 'ห้องทดลอง' };
const accentNames = { violet: 'ม่วง', mint: 'มินต์', peach: 'พีช', rose: 'กุหลาบ' };
const frameNames = { plain: 'เรียบ', pixel: 'พิกเซล', double: 'เส้นคู่' };
const focusNames = { top: 'ด้านบน', center: 'กลางภาพ', bottom: 'ด้านล่าง' };
const cardTypeNames = { project: 'โปรเจกต์', poc: 'POC', aar: 'AAR', certificate: 'ใบรับรอง', learning: 'บันทึกการเรียนรู้' };
const sectionNames = { featured: 'ผลงานเด่น', collection: 'คอลเลกชันผลงาน', projects: 'โปรเจกต์', certificates: 'ใบรับรอง', learning: 'บันทึกการเรียนรู้', timeline: 'เส้นทางการเรียนรู้' };
const sectionTypes = { projects: 'project', certificates: 'certificate', learning: 'learning' };
let portfolioData;
let portfolioDraft = null;

const portfolioUrl = (member) => '/api/portfolio' + (member ? '?' + new URLSearchParams({ member }) : '');
const names = (value) => Object.entries(value);

function portfolioCard(card, featured, owner) {
  const evidence = card.evidence.length ? (featured ? evidenceList(card.evidence) :
    `<details><summary>หลักฐาน ${card.evidence.length} รายการ</summary>${evidenceList(card.evidence)}</details>`) : '';
  return `<article class="pf-card${featured ? ' pf-featured' : ''}">
    ${card.cover_file_id ? `<img class="pf-card-cover" src="${esc(fileUrl(card.cover_file_id))}" alt="" loading="lazy">` : ''}
    <div class="pf-card-body"><p class="pf-meta">${pill(cardTypeNames[card.type], 'blue')} <span>${card.happened_on ? esc(dateLabel(card.happened_on)) : 'ยังไม่ระบุวันที่'}</span></p>
    <h3>${esc(card.title)}</h3>
    <dl class="metadata">${description('บทบาทของฉัน', card.role_text)}${description('สิ่งที่ทีมเอาไปใช้ต่อได้', card.outcome)}</dl>
    ${evidence}<p class="sub">เพิ่มโดยเจ้าของพอร์ต</p>
    ${owner ? action('portfolio-card', 'แก้ไขผลงาน', card.id) : ''}
    ${portfolioData.owner.id !== state.user.id ? managerTrash('card', card.id, 'ลบการ์ดนี้') : ''}</div></article>`;
}

function portfolioTimeline(data, cards) {
  const items = [
    ...cards.filter((card) => card.happened_on).map((card) => ({ date: card.happened_on, label: cardTypeNames[card.type], title: card.title })),
    ...data.posts.map((post) => ({ date: bangkokDay(post.published_at), label: 'แชร์ ' + knowledgeTypeLabel(post.type), title: post.title, url: link('knowledge', { id: post.id }) })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const mayReadTimeline = data.can_edit || state.user.role === 'lead';
  const all = link('learning', data.can_edit ? { tab: 'timeline' } : { tab: 'timeline', member: data.owner.id });
  return `${items.length ? `<ul class="pf-line">${items.map((item) => `<li><b>${esc(longDay(item.date))}</b> <span class="sub">${esc(item.label)}</span>
    ${item.url ? textLink(item.url, item.title) : `<span>${esc(item.title)}</span>`}</li>`).join('')}</ul>` : '<p class="sub">ยังไม่มีรายการที่มีวันที่</p>'}
    ${mayReadTimeline ? textLink(all, 'เปิด Timeline และกรองตามหัวข้อ') : ''}`;
}

// `data` supplies the cards and posts; `layout` is the saved profile or the editor's draft.
function showcase(data, layout, editing = false) {
  const owner = data.can_edit && !editing;
  const byId = new Map(data.cards.map((card) => [card.id, card]));
  const ordered = layout.order.map((id) => byId.get(id)).filter(Boolean);
  const cards = ordered.filter((card) => !layout.hidden.includes(card.id));
  const featured = cards.find((card) => card.id === layout.featured);
  const shown = layout.sections.filter((section) => section.shown);
  const ownSections = shown.map((section) => sectionTypes[section.key]).filter(Boolean);
  const featuredShown = shown.some((section) => section.key === 'featured');
  const add = owner ? `<div class="pf-add">${action('portfolio-card', '+ เพิ่มผลงาน')}</div>` : '';
  const grid = (list) => list.length ? `<div class="pf-grid">${list.map((card) => portfolioCard(card, false, owner)).join('')}</div>` : '';
  const sections = shown.map(({ key }) => {
    let body;
    if (key === 'featured') body = featured ? portfolioCard(featured, true, owner) : owner ? `<p class="sub">เลือกผลงานเด่นได้ใน “แต่งพอร์ต”</p>${add}` : '';
    else if (key === 'timeline') body = portfolioTimeline(data, cards);
    else if (key === 'collection') {
      body = grid(cards.filter((card) => !(featuredShown && card === featured) && !ownSections.includes(card.type))) + add;
    } else body = grid(cards.filter((card) => card.type === sectionTypes[key] && !(featuredShown && card === featured)));
    return body ? `<section class="pf-section pf-in-${key}"><h3>${sectionNames[key]}</h3>${body}</section>` : '';
  }).join('');
  const image = layout.cover_mode === 'image' && layout.cover_file_id;
  const skills = (layout.skills || '').split(',').map((item) => item.trim()).filter(Boolean);
  const hiddenCount = owner ? ordered.length - cards.length : 0;
  return `<section class="showcase accent-${layout.accent} frame-${layout.frame}" aria-label="พอร์ตของ ${esc(data.owner.display_name)}">
    <div class="pf-cover scene-${layout.scene} focus-${layout.focus}">${image ? `<img src="${esc(fileUrl(layout.cover_file_id))}" alt="">` : ''}</div>
    <header class="pf-id"><span class="pf-avatar">${layout.avatar_file_id ? `<img src="${esc(fileUrl(layout.avatar_file_id))}" alt="">` : mascot('welcome', true)}</span>
      <div><h2>${esc(data.owner.display_name)}</h2><p>${pill(labels.role[data.owner.role])}</p>
      <p>${esc(layout.intro || (owner ? 'ยังไม่มีคำแนะนำตัว เพิ่มได้ใน “แต่งพอร์ต”' : ''))}</p>
      ${skills.length ? `<p class="pf-skills">${skills.map((item) => pill(item)).join('')}</p>` : ''}</div>
      <div class="pf-ask"><h3>เรื่องที่ถามฉันได้</h3><p>${esc(layout.ask_me || 'ยังไม่ระบุ')}</p></div></header>
    ${sections}
    ${hiddenCount ? `<p class="sub">ซ่อนจากหน้าพอร์ต ${hiddenCount} ใบ ดูได้ใน “แต่งพอร์ต”</p>` : ''}
  </section>`;
}

const savedLayout = (data) => ({ ...data.profile, order: data.cards.map((card) => card.id),
  hidden: data.cards.filter((card) => card.hidden).map((card) => card.id), featured: data.cards.find((card) => card.featured)?.id || '' });

// New cards join an unsaved layout at the end, so adding one does not lose the other changes.
function mergeDraft(data) {
  if (!portfolioDraft) return (portfolioDraft = { ...savedLayout(data), version: data.profile.updated_at, dirty: false, preview: 'desktop' });
  const ids = data.cards.map((card) => card.id);
  portfolioDraft.order = [...portfolioDraft.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !portfolioDraft.order.includes(id))];
  if (!ids.includes(portfolioDraft.featured)) portfolioDraft.featured = '';
  return portfolioDraft;
}

function portfolioView(data, params) {
  portfolioData = data;
  if (data.can_edit && params.get('edit')) {
    mergeDraft(data);
    return portfolioEditor();
  }
  portfolioDraft = null;
  return `<div class="pf-tools">${data.can_edit ? buttonLink(link('learning', { edit: 1 }), 'แต่งพอร์ต', 'primary', 'edit') :
    textLink(link('learning'), 'กลับพอร์ตของฉัน') + action('portfolio-consult', 'ขอคำปรึกษา', data.owner.id, 'primary')}
    ${textLink(link('members'), 'รายชื่อสมาชิก')}</div><div class="pf-frame">${showcase(data, savedLayout(data))}</div>`;
}

const pfSelect = (key, title, choices) => `<div class="formgroup"><label for="pf-${key}">${title}</label>
  <select id="pf-${key}" data-pf="${key}">${options(choices, portfolioDraft[key] || '')}</select></div>`;
const pfText = (key, title, max, hint = '') => `<div class="formgroup"><label for="pf-${key}">${title}</label>
  <textarea id="pf-${key}" data-pf="${key}" maxlength="${max}" rows="2" placeholder="${hint}">${esc(portfolioDraft[key])}</textarea></div>`;
const pfImage = (key, title) => `<div class="formgroup">${state.uploads ?
  `<label for="pf-file-${key}">${title} <span class="sub">PNG, JPG, WEBP ไม่เกิน 5 MB</span></label>
  <input type="file" id="pf-file-${key}" data-pf-image="${key}" accept=".png,.jpg,.jpeg,.webp">` :
  `<p><b>${title}</b></p><p class="uploads-off">ยังไม่ได้เปิดใช้การอัปโหลดไฟล์ ใช้ภาพฉากของ Hub แทนได้</p>`}
  ${portfolioDraft[key] ? `<button type="button" class="textbtn" data-pf-act="clear-image" data-id="${key}">เอารูปออก</button>` : ''}</div>`;

function orderRow(list, id, title, shown, index, total, extra = '') {
  return `<li draggable="true" data-pf-list="${list}" data-id="${esc(id)}">
    <label class="check"><input type="checkbox" data-pf-show="${list}" data-id="${esc(id)}"${shown ? ' checked' : ''}>${esc(title)}</label>
    <span class="row-actions"><button type="button" class="textbtn" data-pf-act="up" data-list="${list}" data-id="${esc(id)}" aria-label="เลื่อน ${esc(title)} ขึ้น"${index ? '' : ' disabled'}>ขึ้น</button>
    <button type="button" class="textbtn" data-pf-act="down" data-list="${list}" data-id="${esc(id)}" aria-label="เลื่อน ${esc(title)} ลง"${index < total - 1 ? '' : ' disabled'}>ลง</button>${extra}</span></li>`;
}

function portfolioEditor() {
  const draft = portfolioDraft;
  const byId = new Map(portfolioData.cards.map((card) => [card.id, card]));
  return `<div class="pf-editor"><div class="pf-controls" aria-label="ตัวแต่งพอร์ต">
    <div class="pf-save row-actions"><button type="button" class="btn primary" data-pf-act="save">บันทึกการจัดวาง</button>
      <button type="button" class="btn secondary" data-pf-act="cancel">ยกเลิก</button>
      <button type="button" class="textbtn" data-pf-act="reset">คืนค่าการตกแต่งเริ่มต้น</button></div>
    <p class="field-error" id="pf-error" role="alert"></p>
    <p class="field-hint">การตกแต่งยังไม่มีผลจนกว่าจะบันทึก ส่วนการเพิ่มหรือแก้ผลงานบันทึกทันที คืนค่าเริ่มต้นไม่ลบผลงาน ไฟล์ หรือบันทึกการเรียนรู้</p>
    <details open><summary>ภาพและสี</summary>${pfImage('avatar_file_id', 'รูปโปรไฟล์')}
      ${pfSelect('cover_mode', 'ภาพปก', [['scene', 'ฉากจากชุดภาพ'], ['image', 'รูปที่อัปโหลด']])}${pfImage('cover_file_id', 'อัปโหลดภาพปก')}
      ${pfSelect('scene', 'ฉาก', names(sceneNames))}${pfSelect('focus', 'ตำแหน่งการครอบภาพ', names(focusNames))}
      ${pfSelect('accent', 'สีเน้น', names(accentNames))}${pfSelect('frame', 'กรอบ', names(frameNames))}</details>
    <details open><summary>ใครเปิดพอร์ตได้</summary>${pfSelect('audience', 'ผู้ชมพอร์ต', [['team', 'ทุกคนในทีม'], ['lead', 'ฉันและหัวหน้าทีม']])}
      <p class="field-hint">การ์ดที่ซ่อน บันทึกการเรียนรู้ และการประเมินตนเองไม่แสดงให้เพื่อนร่วมทีม</p></details>
    <details open><summary>แนะนำตัว</summary>${pfText('intro', 'คำแนะนำตัว', 500)}${pfText('skills', 'ทักษะที่อยากโชว์', 300, 'คั่นด้วยจุลภาค')}
      ${pfText('ask_me', 'เรื่องที่ถามฉันได้', 300)}</details>
    <details open><summary>ผลงาน (${draft.order.length})</summary>
      ${pfSelect('featured', 'ผลงานเด่น', [['', 'ไม่เลือก'], ...draft.order.map((id) => [id, byId.get(id).title])])}
      <ul class="pf-order">${draft.order.map((id, index) => orderRow('order', id, byId.get(id).title, !draft.hidden.includes(id), index, draft.order.length,
        action('portfolio-card', 'แก้ไข', id))).join('')}</ul>${action('portfolio-card', '+ เพิ่มผลงาน')}</details>
    <details><summary>ส่วนบนหน้าพอร์ต</summary><ul class="pf-order">${draft.sections.map((section, index) =>
      orderRow('sections', section.key, sectionNames[section.key], section.shown, index, draft.sections.length)).join('')}</ul></details>
  </div>
  <div class="pf-preview"><nav class="filter-links" aria-label="ตัวอย่าง">${[['desktop', 'Desktop'], ['mobile', 'Mobile']].map(([key, title]) =>
    `<button type="button" data-pf-act="preview" data-id="${key}" aria-pressed="${draft.preview === key}">${title}</button>`).join('')}</nav>
    <div class="pf-frame preview-${draft.preview}" id="pf-preview">${showcase(portfolioData, draft, true)}</div></div></div>`;
}

function redrawEditor(previewOnly = false, focus = '') {
  const holder = document.getElementById('portfolio');
  if (!holder) return;
  if (previewOnly) document.getElementById('pf-preview').innerHTML = showcase(portfolioData, portfolioDraft, true);
  else {
    const open = [...holder.querySelectorAll('.pf-controls details')].map((node) => node.open);
    holder.innerHTML = portfolioEditor();
    holder.querySelectorAll('.pf-controls details').forEach((node, index) => { node.open = open[index] ?? node.open; });
    if (focus) holder.querySelector(focus)?.focus();
  }
}

function moveEntry(list, id, to) {
  const items = [...portfolioDraft[list]];
  const from = items.findIndex((item) => (item.key ?? item) === id);
  if (from < 0 || to < 0 || to >= items.length) return;
  items.splice(to, 0, ...items.splice(from, 1));
  portfolioDraft[list] = items;
  portfolioDraft.dirty = true;
}

const layoutBody = () => {
  const { dirty, preview, updated_at, ...body } = portfolioDraft;
  return body;
};

async function leaveEditor(message) {
  portfolioDraft = null;
  history.replaceState(null, '', link('learning'));
  render(true);
  if (message) showNotice(message);
}

async function portfolioAction(button) {
  const { pfAct, id, list } = button.dataset;
  const error = document.getElementById('pf-error');
  if (pfAct === 'up' || pfAct === 'down') {
    const at = portfolioDraft[list].findIndex((item) => (item.key ?? item) === id);
    moveEntry(list, id, at + (pfAct === 'up' ? -1 : 1));
    redrawEditor(false, `[data-pf-act="${pfAct}"][data-list="${list}"][data-id="${CSS.escape(id)}"]`);
  } else if (pfAct === 'preview') {
    portfolioDraft.preview = id;
    redrawEditor(false, `[data-pf-act="preview"][data-id="${id}"]`);
  } else if (pfAct === 'clear-image') {
    portfolioDraft[id] = null;
    if (id === 'cover_file_id') portfolioDraft.cover_mode = 'scene';
    portfolioDraft.dirty = true;
    redrawEditor();
  } else if (pfAct === 'cancel') {
    if (!portfolioDraft.dirty || window.confirm(discardQuestion)) await leaveEditor();
  } else if (pfAct === 'save' || pfAct === 'reset') {
    if (pfAct === 'reset' && !window.confirm('คืนค่าสี ฉาก กรอบ และการเรียงส่วนเป็นค่าเริ่มต้นหรือไม่? ผลงานและไฟล์ยังอยู่ครบ')) return;
    button.disabled = true;
    error.textContent = '';
    try {
      await request(pfAct === 'save' ? '/api/portfolio' : '/api/portfolio/reset',
        pfAct === 'save' ? layoutBody() : { version: portfolioDraft.version });
      await leaveEditor(pfAct === 'save' ? 'บันทึกการจัดวางพอร์ตแล้ว' : 'คืนค่าการตกแต่งเริ่มต้นแล้ว');
    } catch (failure) {
      button.disabled = false;
      error.innerHTML = esc(failure.message) + (failure.status === 409 ?
        ' <button type="button" class="textbtn" data-pf-act="reload">ใช้ข้อมูลล่าสุด (ทิ้งการแต่งที่ยังไม่บันทึก)</button>' : '');
    }
  } else if (pfAct === 'reload') {
    portfolioDraft = null;
    render();
  }
}

async function portfolioImage(input) {
  const [file] = input.files;
  if (!file) return;
  const error = document.getElementById('pf-error');
  error.textContent = 'กำลังอัปโหลดรูป…';
  try {
    if (file.size > evidenceMax) throw new Error('รูปใหญ่เกิน 5 MB');
    const response = await fetch('/api/files', { method: 'POST', body: file, headers: {
      'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), 'X-Upload-Key': crypto.randomUUID() } });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    if (!result.mime.startsWith('image/')) throw new Error('เลือกไฟล์รูปภาพ');
    const key = input.dataset.pfImage;
    portfolioDraft[key] = result.id;
    if (key === 'cover_file_id') portfolioDraft.cover_mode = 'image';
    portfolioDraft.dirty = true;
    redrawEditor();
  } catch (failure) {
    error.textContent = failure.message;
  }
}

function portfolioCardForm(id) {
  const card = portfolioData.cards.find((item) => item.id === id) || { type: 'project', evidence: [] };
  formDialog(card.id ? 'แก้ไขผลงาน' : 'เพิ่มผลงาน', 'ผู้ที่เปิดพอร์ตของคุณได้จะเห็นรายการนี้ ตั้งผู้ชมได้ใน “แต่งพอร์ต”',
    hidden('version', card.updated_at) + select('type', 'ประเภท', card.type, names(cardTypeNames)) +
    field('title', 'ชื่อผลงาน', card.title, { max: 150 }) +
    field('role_text', 'บทบาทของฉัน', card.role_text, { max: 200, required: false }) +
    area('outcome', 'สิ่งที่ทีมเอาไปใช้ต่อได้', card.outcome, false) +
    field('happened_on', 'วันที่', card.happened_on, { type: 'date', required: false }) + evidenceFields(true),
    '/api/portfolio-cards' + (card.id ? '/' + encodeURIComponent(card.id) : ''), 'card',
    card.id ? { additionalActions: `<div class="row-actions">${action('portfolio-delete', 'ลบการ์ดนี้', card.id)}</div>` } : {});
  startEvidence(modal.querySelector('form'), card.evidence, card.cover_file_id || '');
}

async function deletePortfolioCard(id) {
  if (!window.confirm('ย้ายการ์ดผลงานนี้ไปถังขยะ? กู้คืนพร้อมไฟล์แนบได้จากหน้าถังขยะ บันทึกการเรียนรู้และโพสต์ใน Hub ยังอยู่')) return;
  try {
    await request(`/api/portfolio-cards/${encodeURIComponent(id)}/delete`, {});
    draftChanged = false;
    modal.close();
    render(true);
    showNotice('ย้ายการ์ดไปถังขยะแล้ว');
  } catch (error) {
    showNotice(error.message, true);
  }
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-pf-act]');
  if (button && portfolioDraft) void portfolioAction(button);
});
app.addEventListener('input', (event) => {
  const key = event.target.dataset.pf;
  if (!portfolioDraft || !key || event.target.tagName !== 'TEXTAREA') return;
  portfolioDraft[key] = event.target.value;
  portfolioDraft.dirty = true;
  redrawEditor(true);
});
app.addEventListener('change', (event) => {
  const { pf, pfShow, pfImage: image, id } = event.target.dataset;
  if (!portfolioDraft) return;
  if (image) return void portfolioImage(event.target);
  if (pf && event.target.tagName === 'SELECT') portfolioDraft[pf] = event.target.value;
  else if (pfShow === 'order') {
    portfolioDraft.hidden = event.target.checked ? portfolioDraft.hidden.filter((item) => item !== id) : [...portfolioDraft.hidden, id];
  } else if (pfShow === 'sections') {
    portfolioDraft.sections = portfolioDraft.sections.map((item) => item.key === id ? { ...item, shown: event.target.checked } : item);
  } else return;
  portfolioDraft.dirty = true;
  redrawEditor(true);
});
// Dragging is an extra; the up and down buttons do the same from a keyboard or phone.
let dragged;
app.addEventListener('dragstart', (event) => { dragged = event.target.closest?.('[data-pf-list]'); });
app.addEventListener('dragover', (event) => {
  if (dragged && event.target.closest('[data-pf-list]')?.dataset.pfList === dragged.dataset.pfList) event.preventDefault();
});
app.addEventListener('drop', (event) => {
  const target = event.target.closest('[data-pf-list]');
  if (!portfolioDraft || !dragged || target?.dataset.pfList !== dragged.dataset.pfList) return;
  event.preventDefault();
  const list = target.dataset.pfList;
  moveEntry(list, dragged.dataset.id, portfolioDraft[list].findIndex((item) => (item.key ?? item) === target.dataset.id));
  dragged = null;
  redrawEditor();
});
window.addEventListener('beforeunload', (event) => { if (portfolioUnsaved()) event.preventDefault(); });
