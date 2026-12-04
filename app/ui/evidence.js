// One "add evidence" control for portfolio cards, knowledge posts, CTC rounds and NDP proposals.
const evidenceAccept = '.pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.csv,.txt';
const evidenceMax = 5 * 1024 * 1024;
const evidenceHelp = 'PDF, PNG, JPG, WEBP, DOCX, XLSX, PPTX, CSV, TXT · ไม่เกิน 5 MB ต่อไฟล์ · สูงสุด 10 รายการ';
const editors = new WeakMap();

const fileUrl = (id) => '/api/files/' + encodeURIComponent(id);
const sizeLabel = (size) => size > 1048576 ? (size / 1048576).toFixed(1) + ' MB' : Math.ceil(size / 1024) + ' KB';
const isImage = (item) => item.mime?.startsWith('image/');
const fromServer = (row) => ({ kind: row.kind, file_id: row.file_id, url: row.url, post_id: row.post_id, label: row.label, note: row.note,
  name: row.file_name || row.post_title || row.url, mime: row.mime, size: row.size, post_type: row.post_type, other_refs: Number(row.other_refs) || 0, status: 'done' });

function evidenceList(items) {
  if (!items.length) return '<p class="sub">ยังไม่มีหลักฐานแนบ</p>';
  return `<ul class="evidence-list">${items.map(fromServer).map((item) => {
    const title = item.label || item.name;
    const link_ = item.kind === 'file' ?
      `<a class="textbtn" target="_blank" rel="noopener" href="${esc(fileUrl(item.file_id))}">${esc(title)}</a>
       <span class="sub">${item.mime === 'application/pdf' || isImage(item) ? 'เปิดดู' : 'ดาวน์โหลด'} · ${sizeLabel(item.size)}</span>` :
      item.kind === 'link' ? `<a class="textbtn" target="_blank" rel="noopener noreferrer" href="${esc(item.url)}">${esc(title)}</a>
       <span class="sub">ลิงก์ภายนอก ใช้สิทธิ์ของต้นทาง</span>` :
      `${textLink(link('knowledge', { id: item.post_id }), title)}<span class="sub">${esc(knowledgeTypeLabel(item.post_type))} ใน Hub</span>`;
    return `<li>${isImage(item) ? `<img class="evidence-thumb" src="${esc(fileUrl(item.file_id))}" alt="" loading="lazy">` : icon(item.kind === 'file' ? 'document' : 'external-link')}
      <div>${link_}${item.note ? `<p>${esc(item.note)}</p>` : ''}</div></li>`;
  }).join('')}</ul>`;
}

// The form keeps this markup; startEvidence fills it and holds the list.
const evidenceFields = (withCover) => `<fieldset class="evidence" data-evidence-editor${withCover ? ' data-with-cover' : ''}>
  <legend>หลักฐานและไฟล์แนบ</legend>
  ${state.uploads ? `<p class="field-hint">${evidenceHelp}</p>
  <div class="evidence-drop" data-evidence-drop><label class="btn secondary">เลือกไฟล์จากเครื่อง
    <input type="file" class="sr-only" multiple accept="${evidenceAccept}" data-evidence-files></label>
    <span class="sub">หรือลากไฟล์มาวางที่นี่</span></div>` : `<p class="uploads-off">ยังไม่ได้เปิดใช้การอัปโหลดไฟล์ แนบลิงก์ SharePoint หรือเลือกรายการใน Hub แทนได้</p>`}
  <div class="evidence-add"><label for="evidence-url">ลิงก์ SharePoint หรือแหล่งอ้างอิง</label>
    <input id="evidence-url" type="url" maxlength="1000" placeholder="https://"><button type="button" class="btn secondary" data-ev="link">เพิ่มลิงก์</button></div>
  <div class="evidence-add"><label for="evidence-search">เลือกรายการใน Hub</label>
    <input id="evidence-search" type="search" maxlength="120" placeholder="ชื่อ AAR, Insight, Research หรือ POC">
    <button type="button" class="btn secondary" data-ev="search">ค้นใน Hub</button></div>
  <ul class="evidence-results" data-evidence-results></ul>
  <ol class="evidence-items" data-evidence-items></ol>
  <p class="field-error" data-evidence-message role="status"></p>
  <p class="field-hint">“เอาออก” คือเลิกแนบกับรายการนี้ รายการอื่นที่ใช้ไฟล์เดียวกันยังเห็นไฟล์ สิ่งที่เอาออกหลังบันทึกจะอยู่ในถังขยะของทีมและกู้คืนได้ ลิงก์ภายนอกลบเฉพาะการอ้างอิงใน Hub</p>
  ${withCover ? '<div class="formgroup"><label for="field-cover_file_id">ภาพปกการ์ด (จากรูปที่แนบ)</label><select id="field-cover_file_id" name="cover_file_id"></select></div>' : ''}
</fieldset>`;

function drawEvidence(editor) {
  const { items, cover } = editors.get(editor);
  const statusText = { done: 'พร้อมบันทึก', uploading: 'กำลังอัปโหลด…', failed: 'อัปโหลดไม่สำเร็จ' };
  editor.querySelector('[data-evidence-items]').innerHTML = items.map((item, index) => `<li class="evidence-row ${item.status}">
    <div class="evidence-title"><b>${esc(item.name)}</b> <span class="sub">${item.kind === 'file' ? sizeLabel(item.size) + ' · ' : ''}${statusText[item.status]}${item.error ? ' · ' + esc(item.error) : ''}</span>
      ${item.other_refs ? `<span class="field-hint">มีอีก ${item.other_refs} รายการใช้ไฟล์นี้ การเอาออกที่นี่ไม่กระทบรายการเหล่านั้น</span>` : ''}</div>
    <label class="sr-only" for="ev-label-${index}">ชื่อที่แสดงของ ${esc(item.name)}</label>
    <input id="ev-label-${index}" data-ev-field="label" data-index="${index}" maxlength="150" placeholder="ชื่อที่แสดง" value="${esc(item.label)}">
    <label class="sr-only" for="ev-note-${index}">คำอธิบายของ ${esc(item.name)}</label>
    <input id="ev-note-${index}" data-ev-field="note" data-index="${index}" maxlength="300" placeholder="คำอธิบาย" value="${esc(item.note)}">
    <div class="row-actions">${item.status === 'failed' && item.file ? `<button type="button" class="btn secondary" data-ev="retry" data-index="${index}">ลองใหม่</button>` : ''}
      <button type="button" class="textbtn" data-ev="up" data-index="${index}" aria-label="เลื่อน ${esc(item.name)} ขึ้น"${index ? '' : ' disabled'}>ขึ้น</button>
      <button type="button" class="textbtn" data-ev="down" data-index="${index}" aria-label="เลื่อน ${esc(item.name)} ลง"${index < items.length - 1 ? '' : ' disabled'}>ลง</button>
      <button type="button" class="textbtn" data-ev="remove" data-index="${index}" aria-label="เอา ${esc(item.name)} ออกจากรายการนี้">เอาออก</button></div></li>`).join('');
  const select = editor.querySelector('select[name="cover_file_id"]');
  if (select) {
    const images = items.filter((item) => item.status === 'done' && isImage(item));
    select.innerHTML = options(images.map((item) => [item.file_id, item.label || item.name]), cover, 'ไม่มีภาพปก');
  }
}

function startEvidence(form, rows, cover = '') {
  const editor = form.querySelector('[data-evidence-editor]');
  editors.set(editor, { items: rows.map(fromServer), cover });
  drawEvidence(editor);
}

const evidenceMessage = (editor, message) => { editor.querySelector('[data-evidence-message]').textContent = message; };

async function sendFile(editor, item) {
  item.status = 'uploading';
  item.error = '';
  drawEvidence(editor);
  try {
    const response = await fetch('/api/files', { method: 'POST', body: item.file, headers: {
      'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(item.file.name), 'X-Upload-Key': item.key } });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'ลองอีกครั้ง');
    Object.assign(item, { file_id: result.id, mime: result.mime, size: result.size, status: 'done' });
  } catch (error) {
    item.status = 'failed';
    item.error = error instanceof TypeError ? 'ตรวจการเชื่อมต่อ' : error.message;
  }
  drawEvidence(editor);
}

function addFiles(editor, files) {
  const { items } = editors.get(editor);
  const refused = [];
  for (const file of files) {
    const extension = '.' + file.name.split('.').at(-1).toLowerCase();
    if (!evidenceAccept.split(',').includes(extension)) refused.push(file.name + ' (ชนิดไฟล์ไม่รองรับ)');
    else if (file.size > evidenceMax || !file.size) refused.push(file.name + ' (ว่างหรือเกิน 5 MB)');
    else if (items.length >= 10) refused.push(file.name + ' (ครบ 10 รายการแล้ว)');
    else {
      // The key stays with this file, so retrying it cannot create a second copy.
      const item = { kind: 'file', name: file.name, size: file.size, mime: file.type, file, key: crypto.randomUUID(), label: '', note: '' };
      items.push(item);
      draftChanged = true;
      void sendFile(editor, item);
    }
  }
  evidenceMessage(editor, refused.length ? 'ไม่ได้เพิ่ม: ' + refused.join(', ') : '');
}

async function searchHub(editor) {
  const box = editor.querySelector('[data-evidence-results]');
  box.innerHTML = '<li role="status">กำลังค้น…</li>';
  try {
    const query = editor.querySelector('#evidence-search').value.trim();
    const { posts } = await request('/api/knowledge' + (query ? '?' + new URLSearchParams({ q: query }) : ''));
    editors.get(editor).found = posts;
    box.innerHTML = posts.slice(0, 6).map((post, index) => `<li><span>${esc(knowledgeTypeLabel(post.type))} · ${esc(post.title)}</span>
      <button type="button" class="textbtn" data-ev="hub" data-index="${index}">แนบ</button></li>`).join('') || '<li>ไม่พบรายการ</li>';
  } catch (error) {
    box.innerHTML = `<li role="alert">${esc(error.message)}</li>`;
  }
}

function evidenceAction(editor, name, index) {
  const data = editors.get(editor);
  const { items } = data;
  if (name === 'search') return void searchHub(editor);
  if (name === 'retry') return void sendFile(editor, items[index]);
  if (name === 'link') {
    const input = editor.querySelector('#evidence-url');
    const url = input.value.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) return evidenceMessage(editor, 'ใส่ลิงก์ที่ขึ้นต้นด้วย https:// หรือ http://');
    items.push({ kind: 'link', url, name: url, label: '', note: '', status: 'done' });
    input.value = '';
  }
  if (name === 'hub') {
    const post = data.found[index];
    if (!items.some((item) => item.post_id === post.id)) items.push({ kind: 'hub', post_id: post.id, name: post.title, label: '', note: '', status: 'done' });
  }
  if (name === 'remove') items.splice(index, 1);
  if (name === 'up') items.splice(index - 1, 0, ...items.splice(index, 1));
  if (name === 'down') items.splice(index + 1, 0, ...items.splice(index, 1));
  draftChanged = true;
  evidenceMessage(editor, '');
  drawEvidence(editor);
}

// Null means the form is not ready: something is still uploading or has failed.
function evidenceItems(form) {
  const editor = form.querySelector('[data-evidence-editor]');
  if (editors.get(editor).items.some((item) => item.status !== 'done')) return null;
  return editors.get(editor).items.map(({ kind, file_id, url, post_id, label, note }) => ({ kind, file_id, url, post_id, label, note }));
}

modal.addEventListener('click', (event) => {
  const button = event.target.closest('[data-ev]');
  if (button) evidenceAction(button.closest('[data-evidence-editor]'), button.dataset.ev, Number(button.dataset.index));
});
modal.addEventListener('change', (event) => {
  const editor = event.target.closest('[data-evidence-editor]');
  if (!editor) return;
  if (event.target.matches('[data-evidence-files]')) {
    addFiles(editor, [...event.target.files]);
    event.target.value = '';
  } else if (event.target.name === 'cover_file_id') editors.get(editor).cover = event.target.value;
});
modal.addEventListener('input', (event) => {
  const { evField, index } = event.target.dataset;
  if (evField) editors.get(event.target.closest('[data-evidence-editor]')).items[index][evField] = event.target.value;
});
modal.addEventListener('keydown', (event) => {
  // Enter in these boxes adds the entry instead of saving the whole form.
  const button = { 'evidence-url': 'link', 'evidence-search': 'search' }[event.target.id];
  if (event.key !== 'Enter' || !button) return;
  event.preventDefault();
  evidenceAction(event.target.closest('[data-evidence-editor]'), button);
});
for (const type of ['dragover', 'drop']) {
  modal.addEventListener(type, (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    // A file dropped anywhere else in the dialog must not replace the page.
    event.preventDefault();
    const editor = event.target.closest('[data-evidence-drop]')?.closest('[data-evidence-editor]');
    if (type === 'drop' && editor) addFiles(editor, [...event.dataTransfer.files]);
  });
}

async function loadEvidencePanels(sequence) {
  for (const holder of app.querySelectorAll('[data-evidence]:empty')) {
    const [kind, id] = holder.dataset.evidence.split(':');
    try {
      const result = await request(`/api/attachments/${kind}/${encodeURIComponent(id)}`);
      if (sequence !== routeRender || !holder.isConnected) return;
      holder.innerHTML = `<section class="evidence-panel" aria-label="หลักฐานและไฟล์แนบ"><h3>หลักฐานและไฟล์แนบ</h3>
        ${evidenceList(result.items)}${result.can_edit ? `<button type="button" class="btn secondary" data-action="evidence" data-id="${esc(kind + ':' + id)}">จัดการไฟล์แนบ</button>` : ''}</section>`;
    } catch (error) {
      if (holder.isConnected) holder.innerHTML = `<p role="alert">โหลดไฟล์แนบไม่สำเร็จ: ${esc(error.message)}</p>${action('render', 'ลองอีกครั้ง')}`;
    }
  }
}

async function evidenceDialog(target) {
  const [kind, id] = target.split(':');
  try {
    const result = await request(`/api/attachments/${kind}/${encodeURIComponent(id)}`);
    formDialog('จัดการไฟล์แนบ', 'ผู้ที่เปิดรายการนี้ได้จะเปิดไฟล์ได้',
      hidden('expected_json', JSON.stringify(result.items.map((item) => item.id))) + evidenceFields(false),
      `/api/attachments/${kind}/${encodeURIComponent(id)}`, 'evidence', { requiredNote: 'ช่องที่ต้องกรอก' });
    startEvidence(modal.querySelector('form'), result.items);
  } catch (error) {
    showNotice(error.message, true);
  }
}
