let shownPost;

const postApi = (id, operation) => `/api/knowledge/${encodeURIComponent(id)}/${operation}`;
const likeLabel = (count) => `ถูกใจ ${count}`;
const bookmarkLabel = (saved) => saved ? 'บันทึกไว้แล้ว' : 'บันทึกไว้อ่าน';
const appliedLabel = (count) => `นำไปใช้แล้ว ${count}`;
const reactionLabels = {
  like: (post) => likeLabel(post.like_count),
  bookmark: (post) => bookmarkLabel(post.bookmarked),
  applied: (post) => appliedLabel(post.applied_count),
};
const reactionState = { like: 'liked', bookmark: 'bookmarked', applied: 'applied' };

const toggleButton = (name, pressed, symbol, label, id) =>
  `<button type="button" class="btn secondary" data-action="${name}" data-id="${esc(id)}" aria-pressed="${pressed}">
    ${icon(symbol)}<span>${esc(label)}</span></button>`;

// The author sees how many colleagues used the lesson, but cannot mark their own post.
const appliedControl = (post) => post.author_id === state.user.id
  ? `<span class="sub knowledge-applied-count">${esc(appliedLabel(post.applied_count))}</span>`
  : toggleButton('post-applied', post.applied, 'status-success', appliedLabel(post.applied_count), post.id);

// Telling the author a lesson should be corrected. The author cannot flag their own post.
const appliedNoteControl = (post) => post.author_id === state.user.id ? ''
  : `<button type="button" class="btn secondary" data-action="post-applied-note" data-id="${esc(post.id)}">${icon('document')}<span>${post.my_applied_note ? 'แก้เรื่องที่นำไปใช้' : 'เล่าว่านำไปใช้อย่างไร'}</span></button>`;
const flagControl = (post) => post.author_id === state.user.id ? ''
  : `<button type="button" class="btn secondary" data-action="post-flag" data-id="${esc(post.id)}">${icon('status-warning')}<span>${post.flagged ? 'ควรแก้ · แจ้งแล้ว' : 'ควรแก้'}</span></button>`;

// Only the author and managers get the reasons, and the reasons carry no name.
function knowledgeFlagReasons(post) {
  if (post.status !== 'published' || !post.flag_reasons.length) return '';
  return `<section class="panel knowledge-flags" aria-labelledby="flags-title">
    <h2 id="flags-title">ผู้อ่านแจ้งว่าควรแก้ (${post.flag_reasons.length})</h2>
    <ul>${post.flag_reasons.map((item) => `<li><p class="knowledge-prose">${esc(item.reason)}</p>
      <p class="sub">${esc(timeLabel(item.created_at))}</p></li>`).join('')}</ul>
    <p class="sub">ไม่แสดงชื่อผู้แจ้ง</p>
  </section>`;
}

// How a reader used the lesson. A note of enough substance is what counts for the author; an empty note takes it back.
function knowledgeAppliedNoteDialog(post) {
  formDialog('เล่าว่านำไปใช้อย่างไร', post.title,
    field('note', 'ใช้กับงานอะไร และได้ผลอย่างไร', post.my_applied_note || '', { type: 'textarea', max: 500, required: false }) +
    '<p class="sub">เล่าอย่างน้อย 20 ตัวอักษร ผู้เขียน หัวหน้าทีม และผู้ดูแลเห็นข้อความนี้พร้อมชื่อคุณ เว้นว่างเพื่อถอนข้อความ</p>',
    postApi(post.id, 'applied-note'), 'knowledge-applied-note', { submit: '<button type="submit" class="btn primary">บันทึก</button>' });
}

// The author and managers read how people used the lesson.
function knowledgeAppliedNotes(post) {
  if (post.status !== 'published' || !post.applied_notes.length) return '';
  return `<section class="panel knowledge-applied" aria-labelledby="applied-title">
    <h2 id="applied-title">เพื่อนนำไปใช้อย่างไร (${post.applied_notes.length})</h2>
    <ul>${post.applied_notes.map((item) => `<li><p class="knowledge-prose">${esc(item.note)}</p>
      <p class="sub">${esc(item.author_name)} · ${esc(timeLabel(item.created_at))}</p></li>`).join('')}</ul>
  </section>`;
}

function knowledgeFlagDialog(post) {
  const withdraw = post.flagged
    ? `<button type="button" class="btn secondary" data-action="post-unflag" data-id="${esc(post.id)}">ถอนการแจ้ง</button>` : '';
  formDialog('แจ้งว่าควรแก้', post.title,
    hidden('enabled', 'true') + field('reason', 'ควรแก้อะไร', post.my_flag_reason || '', { type: 'textarea', max: 300 }) +
    '<p class="sub">ผู้เขียน หัวหน้าทีม และผู้ดูแลเห็นเหตุผลนี้ โดยไม่เห็นชื่อคุณ และไม่นับเป็นคะแนน</p>',
    postApi(post.id, 'flag'), 'knowledge-flag', {
      submit: withdraw + '<button type="submit" class="btn primary">ส่งเหตุผล</button>',
    });
}

async function withdrawFlag(button) {
  try {
    await request(postApi(button.dataset.id, 'flag'), { enabled: false });
  } catch (error) {
    showNotice(error.message, true);
    return;
  }
  modal.close();
  const refreshed = await refresh(true);
  showNotice(refreshed ? 'ถอนการแจ้งแล้ว' : 'ถอนการแจ้งแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ', !refreshed);
}

function knowledgeReactions(post) {
  if (post.status !== 'published') return '';
  return `<div class="row-actions knowledge-reactions">
    ${toggleButton('post-like', post.liked, 'idea', likeLabel(post.like_count), post.id)}
    ${appliedControl(post)}
    ${appliedNoteControl(post)}
    ${flagControl(post)}
    ${post.author_id === state.user.id ? action('post-to-portfolio', 'เพิ่มเข้าพอร์ต', post.id) : ''}
    ${toggleButton('post-bookmark', post.bookmarked, 'document', bookmarkLabel(post.bookmarked), post.id)}
    <button type="button" class="btn secondary" data-action="post-share" data-id="${esc(post.id)}">
      ${icon('external-link')}คัดลอกลิงก์</button>
  </div>
  <div class="share-fallback" hidden><label for="share-url">คัดลอกลิงก์นี้ เปิดได้เฉพาะสมาชิกทีมที่ลงชื่อเข้าใช้</label>
    <input id="share-url" type="text" readonly></div>`;
}

function knowledgeComment(comment, open) {
  const own = comment.author_id === state.user.id;
  const removable = own || isManager();
  return `<li class="comment">
    <p class="knowledge-meta"><strong>${personLink(comment.author_id, comment.author_name)}</strong> ·
      ${esc(timeLabel(comment.created_at))}${comment.updated_at === comment.created_at ? '' : ' · แก้ไขแล้ว'}</p>
    <p class="knowledge-prose">${esc(comment.body)}</p>
    ${open && removable ? `<div class="row-actions">
      ${own ? action('comment-edit', 'แก้ไขความคิดเห็น', comment.id) : ''}
      ${own ? action('comment-delete', 'ลบความคิดเห็น', comment.id) : trashButton('knowledge_comment', comment.id, 'ลบความคิดเห็น')}</div>` : ''}
  </li>`;
}

function knowledgeComments(post) {
  shownPost = post;
  const open = post.status === 'published';
  if (!open && !post.comments.length) return '';
  return `<section class="panel knowledge-comments" aria-labelledby="comments-title">
    <h2 id="comments-title" tabindex="-1">ความคิดเห็น (${post.comments.length})</h2>
    ${post.comments.length ? `<ul>${post.comments.map((comment) => knowledgeComment(comment, open)).join('')}</ul>` :
      '<p class="sub">ยังไม่มีความคิดเห็น ถามหรือแชร์ประสบการณ์เป็นคนแรกได้เลย</p>'}
    ${open ? `<form data-comment-form="${esc(post.id)}">
      <label for="comment-body">เพิ่มความคิดเห็น</label>
      <textarea id="comment-body" name="body" maxlength="2000" required></textarea>
      <div class="row-actions"><button type="submit" class="btn primary">ส่งความคิดเห็น</button></div>
    </form>` : ''}
  </section>`;
}

const counted = (label, enabled) => Number(label.match(/\d+/)?.[0] ?? 0) + (enabled ? 1 : -1);

// Easy to undo, so the button changes at once and goes back if the save is refused.
async function toggleReaction(button, operation) {
  if (button.hasAttribute('aria-busy')) return;
  const { id } = button.dataset;
  const enabled = button.getAttribute('aria-pressed') !== 'true';
  const text = button.querySelector('span');
  const before = text.textContent;
  const show = (pressed, label) => {
    button.setAttribute('aria-pressed', String(pressed));
    text.textContent = label;
  };
  button.setAttribute('aria-busy', 'true');
  show(enabled, operation === 'bookmark' ? bookmarkLabel(enabled) : reactionLabels[operation]({ like_count: counted(before, enabled), applied_count: counted(before, enabled) }));
  try {
    await request(postApi(id, operation), { enabled });
  } catch (error) {
    show(!enabled, before);
    button.removeAttribute('aria-busy');
    showNotice(error.message, true);
    return;
  }
  try {
    const post = await request('/api/knowledge/' + encodeURIComponent(id));
    show(post[reactionState[operation]], reactionLabels[operation](post));
  } catch {
    // Saved already; the count catches up the next time the post is opened.
  }
  button.removeAttribute('aria-busy');
}

// My own published lesson becomes a portfolio card in one press, with the post attached as Hub evidence.
// A lesson already in the portfolio is not added twice.
async function postToPortfolio(button) {
  const id = button.dataset.id;
  button.disabled = true;
  try {
    const [post, portfolio] = await Promise.all([request('/api/knowledge/' + encodeURIComponent(id)), request('/api/portfolio')]);
    if (portfolio.cards.some((card) => card.evidence.some((item) => item.post_id === id))) {
      showNotice('โพสต์นี้อยู่ในพอร์ตของคุณแล้ว');
      return;
    }
    await request('/api/portfolio-cards', {
      type: post.type === 'aar' || post.type === 'poc' ? post.type : 'learning', title: post.title, role_text: '',
      outcome: (post.summary ?? '').slice(0, 500), happened_on: bangkokDay(post.published_at ?? post.created_at),
      evidence: [{ kind: 'hub', post_id: id }],
    });
    showNotice('เพิ่มเข้าพอร์ตแล้ว แก้บทบาทและสรุปผลได้ที่ “การแชร์และการเรียนรู้”');
  } catch (error) {
    showNotice(error.message || 'เพิ่มเข้าพอร์ตไม่สำเร็จ ลองอีกครั้ง', true);
  } finally {
    button.disabled = false;
  }
}

async function sharePost(button) {
  const url = location.origin + '/' + link('knowledge', { id: button.dataset.id });
  try {
    await navigator.clipboard.writeText(url);
    showNotice('คัดลอกลิงก์แล้ว เปิดได้เฉพาะสมาชิกทีมที่ลงชื่อเข้าใช้', false, '', false);
  } catch {
    const fallback = button.closest('.knowledge-detail-header').querySelector('.share-fallback');
    fallback.hidden = false;
    const input = fallback.querySelector('input');
    input.value = url;
    input.select();
  }
}

async function submitComment(form) {
  const id = form.dataset.commentForm;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    await request(postApi(id, 'comments'), { body: form.elements.body.value });
    form.elements.body.value = '';
    const post = await request('/api/knowledge/' + encodeURIComponent(id));
    if (form.isConnected && redrawKnowledge && form.closest('[data-stack="react"]')) {
      // React owns this panel: the page is drawn again from the new post rather than its html replaced under it.
      // The old screen kept the reader's place; the browser would otherwise follow the new comment down the page.
      const { scrollX, scrollY } = window;
      const page = document.scrollingElement;
      page.style.overflowAnchor = 'none';
      redrawKnowledge(post);
      window.scrollTo(scrollX, scrollY);
      requestAnimationFrame(() => requestAnimationFrame(() => { page.style.overflowAnchor = ''; }));
      document.getElementById('comments-title')?.focus({ preventScroll: true });
    } else if (form.isConnected) {
      form.closest('.knowledge-comments').outerHTML = knowledgeComments(post);
      document.getElementById('comments-title').focus();
    }
    showNotice('ส่งความคิดเห็นแล้ว');
  } catch (error) {
    button.disabled = false;
    showNotice(error.message, true);
  }
}

function commentEditForm(id) {
  const comment = shownPost.comments.find((item) => item.id === id);
  formDialog('แก้ไขความคิดเห็น', shownPost.title,
    hidden('version', comment.updated_at) + field('body', 'ความคิดเห็น', comment.body, { type: 'textarea' }),
    '/api/knowledge-comments/' + encodeURIComponent(id), 'comment');
}

function commentDeleteForm(id) {
  const comment = shownPost.comments.find((item) => item.id === id);
  formDialog('ลบความคิดเห็น', `ของ ${comment.author_name} · ย้ายไปถังขยะ กู้คืนได้`,
    `<p class="knowledge-prose">${esc(comment.body)}</p>`,
    `/api/knowledge-comments/${encodeURIComponent(id)}/delete`, 'comment-delete', {
      requiredNote: 'ยืนยันการลบ',
      submit: '<button type="submit" class="btn primary">ลบความคิดเห็น</button>',
    });
}
