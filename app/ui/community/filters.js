// Community answer filters.
function answerFilters(data, params) {
  const current = params.get('answers') || '';
  return `<nav class="filter-links" aria-label="การตอบ">${[['', 'ทั้งหมด', 'all'], ['none', 'ยังไม่มีคำตอบ', 'none'],
    ['replied', 'มีคนตอบแล้ว', 'replied'], ['solved', 'พบคำตอบแล้ว', 'solved']].map(([key, label, count]) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (key) next.set('answers', key);
    else next.delete('answers');
    return `<a href="${esc(link('community', next))}"${key === current ? ' aria-current="true"' : ''}>${label} ${data.answer_counts[count]}</a>`;
  }).join('')}</nav>`;
}
