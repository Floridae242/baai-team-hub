// Sharing leaderboard: who shared what this round, and the rules that applied.
const scoreNames = { aar: 'เผยแพร่ AAR', poc: 'แชร์ผล POC', research: 'แชร์ Research', insight: 'แชร์ Insight', solution: 'คำตอบถูกเลือกในชุมชน', applied: 'บทเรียนถูกนำไปใช้แล้ว' };
const medals = { 1: 'เหรียญทอง', 2: 'เหรียญเงิน', 3: 'เหรียญทองแดง' };
let boardData;

const countText = (counts) => Object.entries(counts).filter(([, total]) => total).map(([kind, total]) => `${scoreNames[kind]} ${total}`).join(' · ');
const weightRows = (weights) => `<ul class="score-rules">${Object.entries(weights).map(([kind, value]) =>
  `<li><span>${scoreNames[kind]}</span><b>${value ? value + ' คะแนน' : 'ไม่นับ'}</b></li>`).join('')}</ul>`;

function topCard(row) {
  return `<li class="podium-card rank-${row.rank}">
    <p class="medal">${mascot('success')}<b>อันดับ ${row.rank}</b> · ${medals[row.rank]}</p>
    <h3>${personLink(row.user_id, row.display_name)}</h3><p class="score">${row.score} คะแนน</p>
    ${row.highlight ? `<p class="sub">ผลงานเด่นรอบนี้</p>${textLink(link(row.highlight.page, { id: row.highlight.id }), row.highlight.title)}` : ''}</li>`;
}

function boardView(data) {
  boardData = data;
  const to = (period, back) => link('leaderboard', { period, back });
  const rounds = `<div class="board-tools"><nav class="filter-links" aria-label="ช่วงเวลา">
      <a href="${esc(to('week', 0))}"${data.period === 'week' ? ' aria-current="true"' : ''}>สัปดาห์นี้</a>
      <a href="${esc(to('month', 0))}"${data.period === 'month' ? ' aria-current="true"' : ''}>เดือนนี้</a></nav>
    <div class="row-actions">${data.back < data.max_back ? buttonLink(to(data.period, data.back + 1), 'รอบก่อนหน้า') : ''}${data.back ? buttonLink(to(data.period, data.back - 1), 'รอบถัดไป') : ''}</div>
    <p><b>รอบ ${esc(longDay(data.start))} – ${esc(longDay(data.end))}</b> · ทีมของฉัน</p></div>`;
  const admin = state.user.role === 'admin' ? action('score-rules', 'ตั้งกติกาคะแนน') : '';
  if (!data.enabled) return rounds + empty('ผู้ดูแลปิดหน้าอันดับไว้') + admin;
  const top = data.rows.filter((row) => row.rank && row.rank <= 3).slice(0, 3);
  const mine = data.me;
  const changed = JSON.stringify(data.latest.weights) !== JSON.stringify(data.rules.weights);
  return rounds + `<section class="my-score" aria-label="คะแนนของฉัน"><p><b>คะแนนของฉัน ${mine.score}</b> · ${mine.rank ? 'อันดับ ' + mine.rank : 'ยังไม่มีอันดับในรอบนี้'}</p>
    <p class="sub">${mine.counts ? esc(countText(mine.counts)) : 'ได้คะแนนจากการเผยแพร่โพสต์ หรือคำตอบของคุณถูกเลือกในชุมชน'}</p></section>
    ${top.length ? `<ol class="podium">${top.map(topCard).join('')}</ol>` : empty('ยังไม่มีกิจกรรมที่นับคะแนนในรอบนี้', true)}
    ${panel('สมาชิกทุกคนในทีม', `<div class="section-body">${searchBox('ค้นหาชื่อสมาชิก', 'ชื่อ', '')}
      <button type="button" class="btn secondary" data-action="board-me">ไปที่ชื่อฉัน</button>
      <div id="search-results"><p class="result-count" data-result-count role="status">${data.rows.length} รายการ</p>
      <ol class="rank-list">${data.rows.map((row) => `<li data-search-text="${esc(row.display_name)}"${row.user_id === state.user.id ? ' id="board-mine" tabindex="-1"' : ''}>
        <b>${row.rank ? 'อันดับ ' + row.rank : '—'}</b>
        <span class="rank-name">${personLink(row.user_id, row.display_name)}${row.user_id === state.user.id ? ' (ฉัน)' : ''}</span>
        <span class="sub">${row.score ? esc(countText(row.counts)) : 'ยังไม่มีคะแนนในรอบนี้'}</span><b>${row.score} คะแนน</b></li>`).join('')}</ol>
      <div data-no-match hidden>${empty('ไม่พบชื่อที่ค้น')}</div></div></div>`)}
    <p class="work-permission sub">คะแนนสะท้อนกิจกรรมแบ่งปันความรู้เท่านั้น การหาคนช่วยหรือเสนอผู้ช่วยงานให้ดูทักษะ หลักฐาน และความพร้อมที่ยืนยันได้ในหน้าหาคนช่วย
      · ${textLink(link('members'), 'ดูพอร์ตสมาชิก')}</p>
    ${panel('กติกาของรอบนี้', `<div class="section-body">${weightRows(data.rules.weights)}
      <ul class="sub"><li>นับหนึ่งครั้งต่อโพสต์ที่ยังเผยแพร่อยู่ ตามวันที่เผยแพร่ครั้งแรก การแก้โพสต์ไม่เพิ่มคะแนน</li>
      <li>โพสต์ที่ถูกจัดเก็บ และคำตอบที่ยกเลิกการเลือก ไม่นับ</li><li>คำตอบนับตามวันที่ถูกเลือกครั้งแรก ตอบกระทู้ของตัวเองไม่นับ</li>
      <li>คะแนนเท่ากันได้อันดับร่วม เช่น 1, 1, 3 การ์ดด้านบนแสดงไม่เกิน 3 คน ทุกคนอยู่ในรายชื่อด้านล่าง คนที่คะแนนเท่ากันเรียงตามชื่อ</li><li>คะแนนนี้ใช้เพื่อชื่นชมการแบ่งปันในหน้านี้เท่านั้น ไม่ใช้ประเมินงานหรือจัดลำดับในหน้าหาคนช่วย</li></ul>
      ${changed ? `<h3>กติกาใหม่สำหรับรอบที่เริ่มตั้งแต่ ${esc(longDay(data.latest.from))}</h3>${weightRows(data.latest.weights)}` : ''}${admin}</div>`)}`;
}

function leaderboard() {
  return heading('อันดับการแบ่งปัน', 'ชื่นชมคนที่แบ่งปันความรู้ให้ทีม') + '<div id="leaderboard" aria-live="polite"><div class="loading-block" role="status"><span>กำลังนับคะแนน…</span><i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></div></div>';
}

const leaderboardUrl = (params) => '/api/leaderboard?' + new URLSearchParams({ period: params.get('period') || 'week', back: params.get('back') || 0 });

function scoreRulesForm() {
  formDialog('ตั้งกติกาคะแนน', 'น้ำหนักใหม่มีผลกับรอบที่เริ่มหลังวันนี้ ส่วนการเปิดหรือปิดมีผลทันที',
    hidden('version', boardData.version) + Object.entries(boardData.latest.weights).map(([kind, value]) =>
      field('weight_' + kind, scoreNames[kind] + ' (0 = ไม่นับ, สูงสุด 20)', value, { type: 'number' })).join('') +
    toggle('enabled', 'เปิดหน้าอันดับให้ทีม', boardData.enabled), '/api/score-rules', 'score-rules');
}

app.addEventListener('click', (event) => {
  if (!event.target.closest('[data-action="board-me"]')) return;
  const input = app.querySelector('[data-search-input]');
  input.value = '';
  applySearch();
  const row = document.getElementById('board-mine');
  row?.focus();
  row?.scrollIntoView({ block: 'center' });
});

// Drawn by React (web/leaderboard); boardView above is the old screen.
const loadLeaderboard = (params, sequence) => loadReactSection({
  name: 'leaderboard', label: 'อันดับ', url: leaderboardUrl(params), element: 'leaderboard', sequence,
  legacy: boardView, loading: 'กำลังนับคะแนน…',
  taken: (data) => { boardData = data; },
  mount: (element, data, onError) => reactPages.mountLeaderboard(element, {
    data, userId: state.user.id, userRole: state.user.role,
    personHref: (id) => state.members.find((item) => item.id === id)?.portfolio_open ? personHref(id) : null,
  }, onError),
}).then(() => applySearch());
