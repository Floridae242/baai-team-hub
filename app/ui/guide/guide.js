// Entry points to the help: lesson progress, the first-run card and the button on the home page.

const myLessons = () => lessons.filter((lesson) => !lesson.can || lesson.can());
const tourPref = () => ({ welcomed: false, lesson: null, step: 0, done: [], ...mineSetting('tour') });

function saveTour(change) {
  const value = { ...tourPref(), ...change };
  state.preferences = { ...state.preferences, mine: { ...state.preferences.mine, tour: value } };
  return saveMine('tour', value).catch((error) => showNotice('บันทึกความคืบหน้าบทเรียนไม่สำเร็จ: ' + error.message, true));
}

const startButton = (id, title, kind = 'secondary') =>
  `<button type="button" class="btn ${kind}" data-tour="start" data-id="${id}">${esc(title)}</button>`;

// Only tasks this person can actually do right now.
function firstTaskChoices() {
  const choices = [['find', 'ค้นบทเรียน']];
  if (state.periods.some((item) => item.can_edit && !item.waived)) choices.push(['ctc', 'อัปเดตไซต์']);
  choices.push(['start', 'จัดโปรไฟล์']);
  if (isAdmin()) choices.unshift(['team', 'เริ่มดูแลทีม']);
  if (isLead()) choices.push(['assign', 'มอบหมายงาน']);
  return choices;
}

function firstTasks() {
  const choices = firstTaskChoices();
  return `<div class="row-actions" id="first-tasks">${choices.map(([id, title], index) => startButton(id, title, index ? 'secondary' : 'primary')).join('')}</div>`;
}

const welcomeCard = () => tourPref().welcomed ? '' : `<section class="welcome-card" aria-labelledby="welcome-title">
  ${mascot('welcome', true)}<div><h2 id="welcome-title">เริ่มตรงนี้ อยากทำอะไรก่อน?</h2>${firstTasks()}
  <button type="button" class="textbtn" data-tour="later">ไว้ทำทีหลัง</button></div></section>`;

const guideButton = () => `<a class="btn primary guide-open" href="#guide">${icon('info')}สอนฉันทำ</a>`;
