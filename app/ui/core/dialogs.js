// Someone else saved first: keep what was typed, show theirs, and let the person decide.
async function showLatest(form, kind, endpoint, errorBox) {
  const id = decodeURIComponent(endpoint.split('/')[3] ?? '');
  const sources = {
    'topic-entry-save': () => request(topicBase()).then((data) => data.entries.find((item) => item.id === id)),
    'topic-profile-save': () => request(topicBase()).then((data) => data.profile),
    'topic-comment-save': () => request(topicBase()).then((data) => data.comments.find((item) => item.id === id)),
    'aar-card': () => request('/api/aar-rounds/' + encodeURIComponent(shownRound.id)).then((data) => data.cards.find((item) => item.id === id)),
    proposal: () => request('/api/proposals/' + encodeURIComponent(id)),
    demand: () => request('/api/skills/' + encodeURIComponent(id)),
    'demand-confirm': () => request('/api/skills/' + encodeURIComponent(id)),
  };
  if (!sources[kind] || !form.elements.version?.value && kind !== 'topic-profile-save') return false;
  let latest;
  try {
    latest = await sources[kind]();
  } catch {
    return false;
  }
  if (!latest) return false;
  const values = { ...latest.details, ...latest };
  const lines = [...form.elements].filter((control) => control.name && control.type !== 'hidden' && !control.disabled && values[control.name])
    .map((control) => `${control.closest('.formgroup')?.querySelector('label')?.textContent.replace('*', '').trim() ?? control.name}: ${
      control.name === 'owner_id' ? memberName(values[control.name]) :
        control.name === 'section' ? Object.fromEntries(aarSectionOptions())[values[control.name]] : values[control.name]}`);
  // Moving a card sends its words unchanged, so take the newest ones.
  if (kind === 'aar-card' && form.elements.body.type === 'hidden') form.elements.body.value = latest.body;
  form.elements.version.value = latest.updated_at;
  errorBox.innerHTML = `<p><strong>มีคนบันทึกก่อนคุณ ข้อความของคุณยังอยู่ในฟอร์ม</strong></p>
    <p class="latest-version">${esc('ข้อมูลล่าสุดในระบบ' + (latest.updated_by_name ? ' โดย ' + latest.updated_by_name : '') + '\n' + lines.join('\n'))}</p>
    <p>ตรวจแล้วกด “บันทึก” อีกครั้งเพื่อบันทึกทับด้วยข้อมูลของคุณ</p>`;
  errorBox.hidden = false;
  errorBox.focus();
  return true;
}

function closeDialog() {
  if (saving) return;
  if (draftChanged && !window.confirm(discardQuestion)) return;
  modal.close();
}

async function withSettings(openForm) {
  try {
    config = await request('/api/settings');
    openForm();
  } catch (error) {
    showNotice(error.message, true);
  }
}

const forms = {
  topic: topicForm,
  reply: replyForm,
  'knowledge-write': (type) => knowledgeEditor({}, type || 'insight'),
  'work-knowledge-write': openWorkKnowledge,
  'aar-new': () => aarRoundForm(),
  'aar-edit': () => aarRoundForm(shownRound),
  'aar-card': (section) => aarCardForm({ section }),
  'aar-card-edit': (id) => aarCardForm(aarCardById(id)),
  'aar-card-move': (id) => aarMoveForm(aarCardById(id)),
  'aar-summarize': aarSummarize,
  'aar-share': aarShare,
  bootstrap: () => formDialog('ตั้งค่าบัญชีผู้ดูแล', 'บัญชีนี้ได้รับอนุญาตให้เริ่มตั้งค่าทีม',
    field('display_name', 'ชื่อผู้ดูแล', '', { max: 100 }), '/api/bootstrap', 'bootstrap'),
  update: (id) => updateForm(state.periods.find((p) => p.id === id)),
  proposal: (id) => proposalForm(state.proposals.find((p) => p.id === id)),
  demand: (id) => demandForm(state.demands.find((d) => d.id === id)),
  'demand-confirm': (id) => confirmForm(state.demands.find((d) => d.id === id)),
  assessment: (id) => assessmentForm(state.demands.find((d) => d.id === id)),
  learning: (id) => learningForm(myLearning.find((record) => record.id === id)),
  'comment-edit': commentEditForm,
  'comment-delete': commentDeleteForm,
  site: (id) => siteForm(state.sites.find((site) => site.id === id), Boolean(id)),
  // Both forms need the team settings, which other screens may not have loaded.
  member: (id) => withSettings(() => memberForm(config.members.find((m) => m.id === id), Boolean(id))),
  assign: (id) => withSettings(() => assignmentForm(state.sites.find((site) => site.id === id))),
  period: (id) => periodForm(state.periods.find((p) => p.id === id)),
  'next-period': nextPeriodForm,
  event: eventDialog,
  evidence: evidenceDialog,
  'view-settings': viewDialog,
  'portfolio-card': portfolioCardForm,
  'portfolio-delete': deletePortfolioCard,
  shift: shiftForm,
  'followup-date': (id) => {
    updateForm(state.periods.find((p) => p.id === id));
    modal.querySelector('[name="followup_on"]').focus();
  },
  'portfolio-consult': (id) => helpForm('consult', id, { people: [{ id, display_name: portfolioData.owner.display_name }],
    skills: { must: [], nice: [] }, q: '', end: '' }),
  'help-consult': (id) => helpForm('consult', id),
  'help-assign': (id) => helpForm('assign', id),
  'help-move': helpMoveForm,
  'help-availability': availabilityForm,
  'score-rules': scoreRulesForm,
  'add-demand': (date) => demandForm({ starts_on: date, ends_on: date }),
  'add-period': (date) => periodForm({ starts_on: date, ends_on: date, due_at: new Date(date + 'T17:00:00+07:00').toISOString() }),
};

function applySearch(updateRoute = false) {
  const input = app.querySelector('[data-search-input]');
  if (!input) return;
  const query = input.value.trim().normalize('NFC').toLocaleLowerCase('th');
  const terms = query.split(/\s+/).filter(Boolean);
  const rows = app.querySelectorAll('[data-search-text]');
  let count = 0;
  for (const row of rows) {
    const text = row.dataset.searchText.normalize('NFC').toLocaleLowerCase('th');
    row.hidden = !terms.every((term) => text.includes(term));
    if (!row.hidden) count++;
  }
  const status = app.querySelector('[data-result-count]');
  // The list may still be loading; it is searched again once it arrives.
  if (!status) return;
  const message = `${count} รายการ`;
  if (status.textContent !== message) status.textContent = message;
  const noMatch = app.querySelector('[data-no-match]');
  if (noMatch) noMatch.hidden = count !== 0;
  input.parentElement.querySelector('button').hidden = !input.value;
  if (!updateRoute) return;

  const { page, params } = route();
  if (query) params.set('q', input.value.trim());
  else params.delete('q');
  history.replaceState(null, '', link(page, params));
  for (const anchor of app.querySelectorAll('[data-keep-search]')) {
    const next = new URLSearchParams(anchor.hash.split('?')[1]);
    if (params.has('q')) next.set('q', params.get('q'));
    else next.delete('q');
    anchor.href = link(page, next);
  }
}
