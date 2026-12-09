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

function knowledgeReactions(post) {
  if (post.status !== 'published') return '';
  return `<div class="row-actions knowledge-reactions">
    ${toggleButton('post-like', post.liked, 'idea', likeLabel(post.like_count), post.id)}
    ${appliedControl(post)}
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
