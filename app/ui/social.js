let shownPost;

const postApi = (id, operation) => `/api/knowledge/${encodeURIComponent(id)}/${operation}`;
const likeLabel = (count) => `ถูกใจ ${count}`;
const bookmarkLabel = (saved) => saved ? 'บันทึกไว้แล้ว' : 'บันทึกไว้อ่าน';

const toggleButton = (name, pressed, symbol, label, id) =>
  `<button type="button" class="btn secondary" data-action="${name}" data-id="${esc(id)}" aria-pressed="${pressed}">
    ${icon(symbol)}<span>${esc(label)}</span></button>`;

function knowledgeReactions(post) {
  if (post.status !== 'published') return '';
  return `<div class="row-actions knowledge-reactions">
    ${toggleButton('post-like', post.liked, 'idea', likeLabel(post.like_count), post.id)}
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

async function toggleReaction(button, operation) {
  const { id } = button.dataset;
  const enabled = button.getAttribute('aria-pressed') !== 'true';
  button.disabled = true;
  try {
    await request(postApi(id, operation), { enabled });
    const post = await request('/api/knowledge/' + encodeURIComponent(id));
    button.setAttribute('aria-pressed', String(operation === 'like' ? post.liked : post.bookmarked));
    button.querySelector('span').textContent =
      operation === 'like' ? likeLabel(post.like_count) : bookmarkLabel(post.bookmarked);
  } catch (error) {
    showNotice(error.message, true);
  }
  button.disabled = false;
  button.focus();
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
    if (form.isConnected) {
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
