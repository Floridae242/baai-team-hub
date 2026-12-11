// Clicks, changes, keys, searches and moving between pages.
document.addEventListener('input', (event) => {
  if (event.target.matches('[data-search-input]')) applySearch(true);
});

document.addEventListener('click', (event) => {
  if (event.target.closest('.skip')) {
    event.preventDefault();
    document.getElementById('main')?.focus();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!event.target.closest('.nav-more')) setMenu(false);
  if (!button) return;
  const { action: name, id } = button.dataset;
  if (name === 'nav-more') setMenu(button.getAttribute('aria-expanded') !== 'true');
  else if (name === 'clear-search') {
    const input = app.querySelector('[data-search-input]');
    input.value = '';
    applySearch(true);
    input.focus();
  }
  else if (name === 'logout') {
    button.disabled = true;
    void request('/auth/logout', {}).then(() => location.replace(workspaceLoginPath(null, 'signedout'))).catch((error) => {
      button.disabled = false;
      showNotice(error.message, true);
    });
  }
  else if (name === 'my-cm') void showCoachStats();
  else if (name === 'ask-author') {
    const box = document.getElementById('comment-body');
    box?.scrollIntoView({ block: 'center' });
    box?.focus();
  }
  else if (name === 'achv-wear' || name === 'achv-rules') void achievementDialog(name);
  else if (name === 'post-like') void toggleReaction(button, 'like');
  else if (name === 'post-bookmark') void toggleReaction(button, 'bookmark');
  else if (name === 'post-applied') void toggleReaction(button, 'applied');
  else if (name === 'post-unflag') void withdrawFlag(button);
  else if (name === 'post-share') void sharePost(button);
  else if (name === 'post-to-portfolio') void postToPortfolio(button);
  else if (name === 'trash') void trashDialog(id);
  else if (name === 'trash-restore') void restoreFromTrash(button);
  else if (['knowledge-edit', 'knowledge-archive', 'knowledge-merge', 'post-flag', 'post-applied-note'].includes(name)) {
    const sequence = routeRender;
    const openForm = { 'knowledge-edit': knowledgeEditor, 'knowledge-archive': knowledgeArchive, 'knowledge-merge': knowledgeMerge, 'post-flag': knowledgeFlagDialog, 'post-applied-note': knowledgeAppliedNoteDialog }[name];
    button.disabled = true;
    const data = name === 'knowledge-merge' ? knowledgeMergeTags() : request('/api/knowledge/' + encodeURIComponent(id));
    void data.then((result) => {
      button.disabled = false;
      if (sequence === routeRender && !modal.open) openForm(result);
    }).catch((error) => {
      button.disabled = false;
      if (sequence === routeRender) showNotice(error.message, true);
    });
  }
  else if (['topic-helpful', 'topic-status', 'topic-solution'].includes(name)) {
    const [operation, payload] = {
      'topic-helpful': ['helpful', { enabled: button.getAttribute('aria-pressed') !== 'true' }],
      'topic-status': ['status', { status: button.dataset.status }],
      'topic-solution': ['solution', { reply_id: button.dataset.replyId, accepted: button.dataset.accepted === 'true' }],
    }[name];
    const again = `[data-action="${name}"][data-id="${CSS.escape(id)}"]` +
      (button.dataset.replyId ? `[data-reply-id="${CSS.escape(button.dataset.replyId)}"]` : '');
    button.disabled = true;
    void request('/api/community/' + encodeURIComponent(id) + '/' + operation, payload)
      .then(() => {
        pendingFocus = again;
        render();
        if (operation === 'solution') showNotice(payload.accepted ? 'เลือกคำตอบที่ช่วยได้แล้ว' : 'ยกเลิกการเลือกคำตอบแล้ว');
      }).catch((error) => { button.disabled = false; showNotice(error.message, true); });
  }
  else if (name === 'close') closeDialog();
  else if (name === 'knowledge-preview-back' && !saving) switchKnowledgePreview(button.form, false);
  else if (name === 'retry') void refresh(true);
  else if (name === 'render') render();
  else if (forms[name]) forms[name](id);
});

document.addEventListener('change', async (event) => {
  const control = event.target;
  if (control.dataset.filter) {
    const { page, params } = route();
    params.delete('id');
    if (control.value) params.set(control.dataset.filter, control.value);
    else params.delete(control.dataset.filter);
    pendingFocus = '#' + control.id;
    location.hash = link(page, params);
  } else if (control.name === 'needs_followup') {
    syncFollowup(control.form);
  } else if (control.name === 'type' && control.form?.dataset.kind === 'knowledge-write') {
    syncKnowledgeGuidance(control.form);
  }
});

modal.addEventListener('input', (event) => {
  draftChanged = true;
  const control = event.target;
  if (control.form?.dataset.kind === 'knowledge-write' && control.hasAttribute('aria-invalid')) {
    setKnowledgeFieldError(control);
  }
});
modal.addEventListener('cancel', (event) => { event.preventDefault(); closeDialog(); });
modal.addEventListener('close', () => { draftChanged = false; });
window.addEventListener('beforeunload', (event) => {
  if (modal.open && draftChanged) event.preventDefault();
});
window.addEventListener('hashchange', (event) => {
  rememberPlace(event);
  if (modal.open) {
    // pushState puts the form's page back without another hashchange.
    if (saving || (draftChanged && !window.confirm(discardQuestion))) {
      history.pushState(null, '', event.oldURL);
      return;
    }
    draftChanged = false;
    modal.close();
  }
  if (portfolioUnsaved() && !location.hash.includes('edit=') && !window.confirm(discardQuestion)) {
    history.pushState(null, '', event.oldURL);
    return;
  }
  if (state && location.pathname !== '/login') render(true);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || modal.open) return;
  const button = app.querySelector('.nav-more[aria-expanded="true"]');
  if (!button) return;
  setMenu(false);
  button.focus();
});
app.addEventListener('submit', (event) => {
  const { target } = event;
  if (target.dataset.commentForm) {
    event.preventDefault();
    void submitComment(target);
    return;
  }
  if (target.dataset.trashFilter) {
    event.preventDefault();
    const params = new URLSearchParams(target.dataset.trashFilter === 'team' ? { scope: 'team' } : {});
    for (const [key, value] of new FormData(target)) {
      if (value.trim()) params.set(key, value.trim());
    }
    const destination = link('trash', params);
    if (location.hash === destination) render(true);
    else location.hash = destination;
    return;
  }
  const knowledgePage = target.dataset.knowledgeSearch;
  if (knowledgePage) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(target)) {
      if (value.trim()) params.set(key, value.trim());
    }
    const destination = link(knowledgePage, params);
    if (location.hash === destination) render(true);
    else location.hash = destination;
    return;
  }
  if (target.id !== 'community-search') return;
  event.preventDefault();
  const { params } = route();
  const query = new FormData(target).get('q').trim();
  params.delete('page');
  if (query) params.set('q', query);
  else params.delete('q');
  location.hash = link('community', params);
});

modal.addEventListener('change', (event) => {
  if (event.target.name === 'title' && event.target.form.querySelector('[data-similar]')) void suggestSimilar(event.target);
});
// Closing a dialog by following a link inside it, such as an existing topic.
modal.addEventListener('click', (event) => {
  if (!event.target.closest('[data-similar] a')) return;
  draftChanged = false;
  modal.close();
});
