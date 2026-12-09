const knowledgeGuidance = {
  insight: {
    title: 'เช่น วิธีตรวจไฟล์จากไซต์ก่อนทำรายงาน',
    summary: 'บอกปัญหาที่เจอและวิธีที่ช่วยแก้ เช่น เทียบยอดรวมกับไฟล์ต้นทางก่อนส่งรายงาน',
    tags: 'เช่น CTC, ตรวจยอดขาย',
    body: 'เล่าว่าเจออะไร ลองทำอะไร และทีมจะนำไปใช้อย่างไร เช่น ตรวจยอดรวมก่อน แล้วค่อยเจาะรายการที่ต่าง',
  },
  research: {
    title: 'เช่น เปรียบเทียบ Import กับ DirectQuery',
    summary: 'สรุปข้อค้นพบที่มีผลต่อการตัดสินใจ เช่น ใช้ Import เมื่อข้อมูลไม่ต้องอัปเดตทันที',
    tags: 'เช่น Power BI, DirectQuery',
    body: 'ระบุคำถาม สิ่งที่พบ แหล่งอ้างอิง และสิ่งที่ยังต้องตรวจ เช่น ความเร็วเมื่อมีคนใช้งานพร้อมกัน',
  },
  poc: {
    title: 'เช่น ทดลองตรวจยอดขายอัตโนมัติด้วย Power Query',
    summary: 'สรุปสิ่งที่ทดลองและผลที่ได้ เช่น พบแถวซ้ำได้ก่อนเผยแพร่แดชบอร์ด',
    tags: 'เช่น NDP, Power Query',
    body: 'ระบุสมมติฐาน วิธีทดลอง ผล ข้อจำกัด และขั้นถัดไป เช่น ลองกับไฟล์จากหลายไซต์ก่อนใช้จริง',
  },
  aar: {
    title: 'เช่น บทเรียนจากการส่งแดชบอร์ดยอดขาย',
    summary: 'สรุปว่าเกิดอะไรขึ้นและบทเรียนที่นำไปใช้ต่อได้ เช่น ตรวจนิยามยอดขายกับไซต์ก่อนทำรายงาน',
    tags: 'เช่น Power BI, DAX',
    body: 'เล่าเป้าหมาย ผลที่เกิดขึ้นจริง สิ่งที่ทำได้ดี และสิ่งที่ควรปรับ ปิดท้ายด้วย “สิ่งที่ควรทำครั้งหน้า” เช่น นัดตรวจนิยามยอดขายก่อนสร้างแดชบอร์ด · ขึ้นบรรทัดด้วย “- ” เป็นรายการ “## ” เป็นหัวข้อย่อย และครอบด้วย ** เพื่อเน้น',
  },
};
// The first question each type answers. A team's own template (team settings) wins over these; the "X:" lines match
// the headings the reading page lifts, and a line left empty is dropped when the post is saved.
const knowledgeStarters = {
  insight: ['เจออะไร', 'ลองทำอะไร', 'นำไปใช้ต่อได้อย่างไร', 'ข้อควรระวัง'],
  research: ['ค้นเรื่องอะไร', 'พบอะไร', 'ข้อจำกัด', 'นำไปใช้ต่อได้อย่างไร'],
  poc: ['ทดลองอะไร', 'ผลเป็นอย่างไร', 'ใช้ได้ภายใต้เงื่อนไขไหน', 'นำไปใช้ต่อได้อย่างไร', 'ข้อควรระวัง'],
  aar: ['เกิดอะไรจริง', 'ทำได้ดีเพราะอะไร', 'ควรปรับอะไร', 'ข้อควรระวัง', 'สิ่งที่ควรทำครั้งหน้า'],
};
const knowledgeStarterText = (type) => (knowledgeStarters[type] || []).map((line) => line + ': ').join('\n\n');
const knowledgeStarterValues = () => Object.keys(knowledgeStarters).map(knowledgeStarterText);
const knowledgeTagHint = 'คั่นแท็กด้วยจุลภาค สูงสุด 8 แท็ก';

function knowledgeEditor(post = {}, defaultType = 'insight') {
  const type = post.type || defaultType;
  const guide = knowledgeGuidance[type];
  const contacts = state.members.map((person) => [person.id, person.display_name]);
  if (post.contact_id && !contacts.some(([id]) => id === post.contact_id)) {
    contacts.push([post.contact_id, post.contact_name || 'ผู้ติดต่อเดิม']);
  }
  const editorField = (key, label, value, config = {}) => field(key, label, value, { ...config, inlineError: true });
  const extra =
    editorField('source', 'ที่มา', post.source, { choices: knowledgeSourceOptions, required: false, placeholder: 'ไม่ระบุ' }) +
    editorField('context', 'บริบทโครงการหรือรหัสไซต์', post.context, { max: 250, required: false }) +
    editorField('links', 'ลิงก์ต้นฉบับ', post.links?.join('\n'), { type: 'textarea', max: 5004, required: false,
      hint: 'ใส่ลิงก์ HTTPS หรือ HTTP หนึ่งลิงก์ต่อบรรทัด สูงสุด 5 ลิงก์' }) +
    editorField('contact_id', 'ผู้ติดต่อที่แนะนำ', post.contact_id, { choices: contacts, required: false, placeholder: 'ใช้ชื่อผู้แชร์' }) +
    editorField('business_idea', 'ไอเดียต่อยอดเชิงธุรกิจ', post.business_idea, { type: 'textarea', max: 500, required: false });
  const fields = hidden('version', post.updated_at) +
    editorField('type', 'ประเภท', type, { choices: knowledgeTypeOptions }) +
    editorField('title', 'ชื่อเรื่อง', post.title, { max: 150, hint: guide.title }) +
    '<div class="knowledge-editor-poc" data-poc-guide' + (type === 'poc' ? '' : ' hidden') + '></div>' +
    editorField('body', 'เนื้อหา', post.body, { type: 'textarea', max: 7000, hint: guide.body }) +
    editorField('summary', 'สรุปสั้น', post.summary, { type: 'textarea', max: 500, hint: guide.summary }) +
    editorField('tags', 'แท็ก', post.tags?.join(', '), { max: 414, hint: knowledgeTagHint + ' ' + guide.tags + teamTagHint() }) +
    `<details class="optional"${post.id && (post.source || post.context || post.links?.length || post.contact_id || post.business_idea) ? ' open' : ''}>
      <summary>ข้อมูลเพิ่มเติม (ไม่บังคับ)</summary><div>${extra}</div></details>`;
  const editingPublished = post.status === 'published';
  const publish = `<button type="submit" class="btn primary" name="status" value="published">${editingPublished ? 'บันทึกการแก้ไข' : 'เผยแพร่'}</button>`;
  const draft = editingPublished ? '' : '<button type="submit" class="btn secondary" name="status" value="draft">บันทึกฉบับร่าง</button>';
  const preview = '<button type="submit" class="btn secondary" name="status" value="preview" aria-controls="knowledge-editor-preview">ดูตัวอย่าง</button>';
  const context = !post.id && post.source
    ? `ที่มา ${post.source.toUpperCase()}${post.context ? ' · ' + post.context : ''} · เปลี่ยนได้ในข้อมูลเพิ่มเติม`
    : 'แชร์เฉพาะข้อมูลที่ทีมเปิดอ่านได้ เอกสารต้นฉบับยังใช้สิทธิ์ของระบบต้นทาง';
  formDialog(post.id ? 'แก้ไขโพสต์' : 'แชร์ความรู้', context,
    fields, '/api/knowledge' + (post.id ? '/' + encodeURIComponent(post.id) : ''), 'knowledge-write', {
      cancel: '',
      submit: preview + draft + publish,
      customValidation: true,
      requiredNote: editingPublished ? 'ช่องที่ต้องกรอก' : 'ช่องที่ต้องกรอกเมื่อเผยแพร่ ฉบับร่างใช้ชื่อเรื่องและประเภท',
      additionalContent: '<section id="knowledge-editor-preview" class="form-scroll" aria-labelledby="knowledge-preview-heading" hidden></section>',
      additionalActions: `<div class="row-actions" data-preview-actions hidden>
        <button type="button" class="btn secondary" data-action="knowledge-preview-back">กลับไปแก้ไข</button>${publish}</div>`,
    });
  const form = modal.querySelector('form');
  if (!post.id) form.dataset.newPost = '';
  syncKnowledgeGuidance(form);
}

function syncKnowledgeGuidance(form) {
  const type = form.elements.type.value;
  const guide = knowledgeGuidance[type];
  if (!guide) return;
  for (const [key, hint] of Object.entries(guide)) {
    form.querySelector('#field-' + key + '-hint').textContent = key === 'tags' ? knowledgeTagHint + ' ' + hint + teamTagHint() : hint;
  }
  applyTemplate(form);
  const poc = form.querySelector('[data-poc-guide]');
  if (type === 'poc' && !poc.hasChildNodes()) {
    poc.innerHTML = mascot('ndp', true) + '<p>เริ่มจากการทดลองหนึ่งอย่าง แล้วบอกว่าผลช่วยให้ทีมตัดสินใจอะไรได้</p>';
  }
  poc.hidden = type !== 'poc';
}

// Starter lines the author left empty ("ข้อควรระวัง:" alone) would read as stray text, so they are not saved.
function withoutEmptyStarters(copy) {
  const names = new Set(Object.values(knowledgeStarters).flat());
  return copy.split(/\n\s*\n/u).filter((part) => {
    const line = part.trim().replace(/[:：]$/u, '');
    return !(names.has(line) && /[:：]\s*$/u.test(part.trim()));
  }).join('\n\n');
}

function knowledgeWriteBody(body, status) {
  return {
    ...body,
    body: withoutEmptyStarters(body.body),
    status,
    tags: body.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    links: body.links.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
  };
}

function setKnowledgeFieldError(control, message = '') {
  const error = control.parentElement.querySelector('.field-error');
  if (!error) return;
  const hint = control.parentElement.querySelector('.field-hint');
  const description = [message && error.id, hint?.id].filter(Boolean).join(' ');
  error.textContent = message;
  error.hidden = !message;
  if (message) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
  if (description) control.setAttribute('aria-describedby', description);
  else control.removeAttribute('aria-describedby');
}

function validateKnowledgeWrite(form, body) {
  const errors = {};
  if (!body.title.trim()) errors.title = 'กรอกชื่อเรื่อง';
  if (!Object.hasOwn(knowledgeGuidance, body.type)) errors.type = 'เลือกประเภทโพสต์';
  if (body.status === 'published') {
    if (!body.summary.trim()) errors.summary = 'กรอกสรุปสั้น';
    if (!body.tags.length) errors.tags = 'ใส่อย่างน้อย 1 แท็ก';
    if (!body.body.trim()) errors.body = 'กรอกเนื้อหาที่ต้องการแชร์';
  }
  if (body.tags.length > 8) errors.tags = 'ใส่ได้ไม่เกิน 8 แท็ก';
  else if (body.tags.some((tag) => tag.length > 50)) errors.tags = 'ใช้แท็กที่ยาวไม่เกิน 50 ตัวอักษรต่อแท็ก';
  if (body.links.length > 5) errors.links = 'ใส่ได้ไม่เกิน 5 ลิงก์';
  else {
    for (const [index, link] of body.links.entries()) {
      const url = URL.canParse(link) ? new URL(link) : null;
      if (link.length > 1000 || url?.href.length > 1000) {
        errors.links = `ย่อลิงก์ที่ ${index + 1} ให้ไม่เกิน 1,000 ตัวอักษร`;
      } else if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
        errors.links = `ใช้ลิงก์ HTTPS หรือ HTTP ที่ไม่มีชื่อผู้ใช้หรือรหัสผ่านในลิงก์ที่ ${index + 1}`;
      }
      if (errors.links) break;
    }
  }

  let firstInvalid;
  for (const control of form.querySelectorAll('.formgroup > [name]')) {
    const error = errors[control.name];
    setKnowledgeFieldError(control, error);
    if (error) firstInvalid ??= control;
  }
  if (firstInvalid) focusKnowledgeField(firstInvalid);
  return !firstInvalid;
}

const knowledgeErrorFields = {
  title: /หัวข้อ|ชื่อเรื่อง/,
  type: /ประเภทเนื้อหา/,
  summary: /สรุปสั้น/,
  tags: /แท็ก/,
  body: /เนื้อหา/,
  source: /ที่มา/,
  context: /บริบทโครงการ/,
  links: /ลิงก์/,
  contact_id: /ผู้ติดต่อ/,
  business_idea: /ไอเดียต่อยอด/,
};

function showKnowledgeWriteError(form, error) {
  if (error.status !== 400) return false;
  const key = Object.keys(knowledgeErrorFields).find((key) => knowledgeErrorFields[key].test(error.message));
  const control = key && form.elements[key];
  if (!control) return false;
  setKnowledgeFieldError(control, error.message);
  focusKnowledgeField(control);
  return true;
}

function focusKnowledgeField(control) {
  const form = control.form;
  if (!form.querySelector('#knowledge-editor-preview').hidden) switchKnowledgePreview(form, false, false);
  const details = control.closest('details');
  if (details) details.open = true;
  control.focus();
}

function knowledgePreview(form, body) {
  const author = state.user.display_name;
  const contactSelect = form.elements.contact_id;
  const contact = contactSelect.value ? contactSelect.selectedOptions[0].textContent : author;
  const preview = form.querySelector('#knowledge-editor-preview');
  const section = (title, copy) => copy.trim()
    ? `<section><h4>${esc(title)}</h4><p class="knowledge-preview-copy">${esc(copy.trim())}</p></section>` : '';
  const audience = body.type !== 'aar' ? '' :
    `<p class="field-hint">ใครเห็น: เมื่อเผยแพร่ สมาชิกที่ใช้งานอยู่ในทีมทุกคนเห็นเนื้อหานี้ ฉบับร่างเห็นเฉพาะคุณ ส่วนการ์ดและไฟล์บนกระดานรอบ AAR ยังเห็นเฉพาะผู้ร่วมรอบ</p>`;
  preview.innerHTML = `<h3 id="knowledge-preview-heading" tabindex="-1">ตัวอย่างโพสต์</h3>${audience}
    <article class="knowledge-preview-card">
      <div class="knowledge-card-labels">${pill(knowledgeTypes[body.type][0])}${body.source ? pill(body.source.toUpperCase()) : ''}</div>
      <h4 class="knowledge-preview-title">${esc(body.title.trim())}</h4>
      ${body.summary.trim() ? `<p class="knowledge-preview-copy">${esc(body.summary.trim())}</p>` : ''}
      ${body.tags.length ? `<ul class="knowledge-preview-tags" aria-label="แท็ก">${body.tags.map((tag) => `<li>${esc(tag)}</li>`).join('')}</ul>` : ''}
      <dl class="knowledge-preview-meta"><div><dt>ผู้แชร์</dt><dd>${esc(author)}</dd></div>
        <div><dt>ผู้ติดต่อที่แนะนำ</dt><dd>${esc(contact)}</dd></div></dl>
      ${section('บริบทโครงการหรือรหัสไซต์', body.context)}
      ${body.type === 'aar' && body.body.trim() ? `<section><h4>เนื้อหา</h4>${richText(body.body.trim())}</section>` : section('เนื้อหา', body.body)}
      ${section('ไอเดียต่อยอดเชิงธุรกิจ', body.business_idea)}
      ${body.links.length ? `<section><h4>ลิงก์ต้นฉบับ</h4><ul>${body.links.map((url) => `<li>${esc(url)}</li>`).join('')}</ul></section>` : ''}
    </article>`;
  switchKnowledgePreview(form, true);
}

function switchKnowledgePreview(form, show, focus = true) {
  form.querySelector('.form-scroll').hidden = show;
  form.querySelector('.formfooter .row-actions').hidden = show;
  const preview = form.querySelector('#knowledge-editor-preview');
  preview.hidden = !show;
  form.querySelector('[data-preview-actions]').hidden = !show;
  if (show) preview.scrollTop = 0;
  if (focus) {
    const target = show ? preview.querySelector('h3') : form.querySelector('[value="preview"]');
    target.focus();
  }
}
