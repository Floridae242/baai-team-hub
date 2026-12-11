// Saving a form, then the first load.
modal.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saving) return;
  const form = event.target;
  const { kind, endpoint } = form.dataset;
  if (kind.startsWith('admin-')) return void admSubmit(form);
  if (kind === 'note') return void submitNote(form);
  let body = Object.fromEntries(new FormData(form));
  for (const checkbox of form.querySelectorAll('input[type="checkbox"]')) body[checkbox.name] = checkbox.checked;
  if (kind === 'aar-round') body = aarRoundBody(body);
  if (kind === 'assessment') body.level = Number(body.level);
  if (kind === 'knowledge-flag') body.enabled = body.enabled === 'true';
  if (kind === 'assignment') body.assigned = body.assignment === 'add';
  if (kind === 'member' && body.google_email) body.identity_subject = 'google:' + body.google_email.trim();
  const submit = event.submitter || form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('.formerror');
  errorBox.hidden = true;
  if (form.querySelector('[data-evidence-editor]')) {
    const items = evidenceItems(form);
    if (!items) {
      errorBox.textContent = 'มีไฟล์ที่ยังอัปโหลดไม่เสร็จหรือไม่สำเร็จ ลองใหม่หรือเอาออกก่อนบันทึก';
      errorBox.hidden = false;
      errorBox.focus();
      return;
    }
    body[kind === 'card' ? 'evidence' : 'items'] = items;
  }
  if (form.querySelector('[data-mention-ids]')) body.mentions = mentionsIn(form, body.body);
  if (body.expected_json !== undefined) body.expected = JSON.parse(body.expected_json);
  if (kind === 'shift') body.days = Number(body.days);
  let knowledgeFields;
  if (kind === 'knowledge-write') {
    body = knowledgeWriteBody(body, submit.value);
    if (form.dataset.aarRound) body.aar_round_id = form.dataset.aarRound;
    if (form.dataset.aarCards) body.aar_card_ids = form.dataset.aarCards.split(',');
    if (!validateKnowledgeWrite(form, body)) return;
    if (body.status === 'preview') {
      knowledgePreview(form, body);
      return;
    }
    knowledgeFields = form.querySelector('.form-scroll');
    knowledgeFields.inert = true;
  }
  const submitText = submit.textContent;
  const submitButtons = form.querySelectorAll('[type="submit"]');
  saving = true;
  submitButtons.forEach((button) => { button.disabled = true; });
  submit.textContent = 'กำลังบันทึก…';
  form.setAttribute('aria-busy', 'true');
  try {
    const saved = await request(endpoint, body);
    let message = 'บันทึกสำเร็จ';
    let postLink = '';
    // Editing from the calendar or home stays there.
    const stay = ['admin', 'calendar', 'overview'].includes(route().page) && ['update', 'demand'].includes(kind);
    const destination = stay ? undefined : { update: 'ctc', proposal: 'ndp', demand: 'skills', assessment: 'skills',
      topic: 'community', reply: 'community' }[kind];
    const done = { 'help-new': 'ส่งคำขอแล้ว ติดตามได้ที่ “คำขอที่ส่ง”', 'help-move': 'สถานะคำขอ', 'help-availability': 'ความพร้อมของคุณ',
      'score-rules': 'กติกาคะแนน', card: 'ผลงาน', evidence: 'ไฟล์แนบ', shift: `เลื่อนกำหนดส่ง ${saved.changed} รอบ`,
      'topic-entry-save': 'ข้อมูลในหัวข้อ', 'topic-comment-save': 'ความคิดเห็น', 'topic-profile-save': 'ข้อมูลไซต์',
      'demand-confirm': 'ยืนยันช่วงใช้จริงแล้ว', 'aar-round': 'รอบ AAR', 'aar-card': 'การ์ด AAR', period: 'รอบรายงาน', demand: 'หัวข้อและช่วงที่ต้องใช้ทักษะ', update: 'รายงานและวันติดตาม' }[kind];
    if (done) message = 'บันทึกสำเร็จ · ' + done;
    // Land on what was just written.
    const added = { 'topic-entry-save': ['updates', 'e-'], 'topic-comment-save': ['chat', 'c-'] }[kind];
    if (added) history.replaceState(null, '', topicHref({ section: added[0], item: added[1] + saved.id }));
    if (destination) {
      const itemId = kind === 'update' ? decodeURIComponent(endpoint.split('/')[3]) : saved.id;
      const params = destination === 'community' ? route().params : new URLSearchParams();
      params.set('id', itemId);
      if (kind === 'reply' || kind === 'topic') params.delete('replies');
      if (kind === 'update') params.set('site', state.periods.find((p) => p.id === itemId).site_id);
      history.replaceState(null, '', link(destination, params));
    }
    if (kind === 'site' && route().page === 'ctc') {
      history.replaceState(null, '', link('ctc', { site: saved.id }));
    }
    if (kind === 'aar-round') {
      history.replaceState(null, '', link('aar-round', { id: saved.id }));
      if (!body.version) message = await aarCopyLink(saved.id) ? 'เปิดรอบแล้ว คัดลอกลิงก์ไว้ส่งให้ผู้ร่วมรอบ' : 'เปิดรอบแล้ว คัดลอกลิงก์ไม่สำเร็จ ใช้ปุ่ม “คัดลอกลิงก์รอบ”';
    }
    // A draft summary written from the board leaves the person on the board.
    if (kind === 'knowledge-write' && route().page === 'aar-round' && body.status === 'draft') {
      message = 'บันทึกฉบับร่างแล้ว';
    } else if (kind === 'knowledge-write') {
      const { page, params } = route();
      const destination = body.status === 'draft' ? 'my-knowledge' : page === 'aar' && body.type === 'aar' ? 'aar' : 'knowledge';
      const next = destination === page ? params : new URLSearchParams();
      next.set('id', saved.id);
      postLink = link(destination, next);
      history.replaceState(null, '', postLink);
      message = body.status === 'draft' ? 'บันทึกฉบับร่างแล้ว' :
        submitText === 'เผยแพร่' ? 'เผยแพร่ความรู้แล้ว' : 'บันทึกการแก้ไขแล้ว';
    } else if (kind === 'knowledge-archive') {
      const { params } = route();
      history.replaceState(null, '', link('knowledge', { status: 'archived', id: params.get('id') }));
      message = 'จัดเก็บโพสต์แล้ว';
    } else if (kind === 'achievement-equip') {
      message = 'เปลี่ยนตราและกรอบแล้ว';
    } else if (kind === 'achievement-rules') {
      message = 'บันทึกกติกาแต้มแล้ว มีผลกับเหตุการณ์ครั้งต่อไป';
    } else if (kind === 'knowledge-applied-note') {
      message = body.note ? 'บันทึกแล้ว ผู้เขียนเห็นข้อความนี้พร้อมชื่อคุณ' : 'ถอนข้อความแล้ว';
    } else if (kind === 'knowledge-flag') {
      message = 'ส่งเหตุผลแล้ว ผู้เขียนเห็นเหตุผลโดยไม่เห็นชื่อคุณ';
    } else if (kind === 'comment-delete') {
      message = 'ลบความคิดเห็นแล้ว';
    } else if (kind === 'trash') {
      afterTrash(body.id);
      message = 'ย้ายไปถังขยะแล้ว กู้คืนได้จากหน้าถังขยะ';
    } else if (kind === 'knowledge-merge') {
      const { params } = route();
      if (params.get('tag') === body.from) {
        params.set('tag', body.to);
        params.delete('page');
        history.replaceState(null, '', link('knowledge', params));
      }
      message = 'รวมแท็กแล้ว';
    }
    draftChanged = false;
    modal.close();
    justSaved = kind === 'update' ? decodeURIComponent(endpoint.split('/')[3]) : saved?.id;
    const refreshed = await refresh(true);
    // What the person just earned, with the reason, in words (not only an animation).
    if (saved.award) message += ` · +${saved.award.points} แต้ม · ${saved.award.name}`;
    showNotice(refreshed ? message : 'บันทึกสำเร็จ แต่โหลดข้อมูลล่าสุดไม่สำเร็จ', !refreshed, postLink, !postLink || submitText === 'เผยแพร่');
  } catch (error) {
    if (knowledgeFields) {
      knowledgeFields.inert = false;
      if (showKnowledgeWriteError(form, error)) return;
    }
    if (error.status === 409 && await showLatest(form, kind, endpoint, errorBox)) return;
    errorBox.textContent = (knowledgeFields || kind.startsWith('aar-')) && !error.status
      ? 'บันทึกไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองบันทึกอีกครั้ง'
      : error.message;
    errorBox.insertAdjacentHTML('beforeend', expiredSessionLink(error));
    errorBox.hidden = false;
    errorBox.focus();
  } finally {
    saving = false;
    submitButtons.forEach((button) => { button.disabled = false; });
    submit.textContent = submitText;
    form.removeAttribute('aria-busy');
    if (knowledgeFields) knowledgeFields.inert = false;
  }
});

void refresh();
