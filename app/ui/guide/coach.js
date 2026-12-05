// The step-by-step coach. It only opens pages; every save is the person's own click.
let tour = null;
let coachTimer;
let coachSettled = false;
let coachFrame = 0;
let coachScrolled = false;
const coach = document.createElement('section');
coach.id = 'coach';
coach.setAttribute('role', 'region');
coach.setAttribute('aria-label', 'คำแนะนำทีละขั้น');

const visibleIn = (root, selector) => [...root.querySelectorAll(selector)]
  .find((element) => !coach.contains(element) && element.getClientRects().length);

function goStep(index, focus = true) {
  const { lesson } = tour;
  if (index >= lesson.steps.length) return finishTour();
  tour = { lesson, index: Math.max(0, index), focus };
  clearNotice();
  coachSettled = false;
  coachScrolled = false;
  coach.dataset.view = '';
  clearTimeout(coachTimer);
  coachTimer = setTimeout(() => { coachSettled = true; scheduleCoach(); }, 1500);
  const step = lesson.steps[tour.index];
  // A step that moves elsewhere may close the form the lesson itself asked to open.
  if (step.leave && modal.open) closeDialog();
  if (step.go && !modal.open && location.hash !== step.go) {
    // The page change moves focus to its own title, so the card is drawn after it.
    tour = { ...tour, turning: true };
    coach.remove();
    location.hash = step.go;
  }
  void saveTour({ welcomed: true, lesson: lesson.id, step: tour.index });
  scheduleCoach();
}

function startTour(id, index = 0) {
  const lesson = myLessons().find((item) => item.id === id);
  if (!lesson) return;
  tour = { lesson, index: 0 };
  const step = lesson.steps[index];
  // Picking up midway: open the nearest earlier page this step sits on.
  const page = lesson.steps.slice(0, index + 1).reverse().find((item) => item.go)?.go;
  if (!step?.go && page && !modal.open) location.hash = page;
  goStep(index);
}

function finishTour() {
  const { lesson } = tour;
  closeCoach();
  void saveTour({ lesson: null, step: 0, done: [...new Set([...tourPref().done, lesson.id])] });
  showNotice(`จบบทเรียน “${lesson.title}” แล้ว`);
  render();
}

function closeCoach() {
  tour = null;
  clearTimeout(coachTimer);
  coach.remove();
  document.querySelector('.tour-target')?.classList.remove('tour-target');
}

function scheduleCoach() {
  if (coachFrame || !tour) return;
  coachFrame = requestAnimationFrame(() => { coachFrame = 0; drawCoach(); });
}

function drawCoach() {
  if (!tour || tour.turning) return;
  if (!state) return closeCoach();
  const { lesson, index } = tour;
  const step = lesson.steps[index];
  // A form the step did not ask for gets the whole screen.
  // A form is open that this step does not use: the card stays inside it and says how to go on.
  const away = modal.open && !step.dialog;
  const root = step.dialog ? modal : app;
  const target = away || (step.dialog && !modal.open) || (step.needs && !step.needs()) ? null : visibleIn(root, step.target) ??
    (step.target === '.bell' ? visibleIn(document, step.target) : null);
  for (const marked of document.querySelectorAll('.tour-target')) if (marked !== target) marked.classList.remove('tour-target');
  const missing = !away && !target && coachSettled;
  const view = [lesson.id, index, away ? 'away' : target ? 'found' : missing ? 'missing' : 'waiting'].join();
  const host = modal.open ? modalContent.querySelector('.form-scroll') ?? modalContent : document.body;
  coach.classList.toggle('coach-inline', modal.open);
  if (coach.parentNode !== host) {
    if (modal.open) host.prepend(coach);
    else host.append(coach);
  }
  if (coach.dataset.view !== view) {
    coach.dataset.view = view;
    const text = away ? 'บันทึกหรือปิดฟอร์มนี้ก่อน แล้วค่อยทำขั้นนี้ต่อ' :
      missing ? step.missing ?? 'หน้านี้ยังไม่มีส่วนที่ต้องใช้ กด “ข้าม” ไปขั้นต่อไปได้' : step.text;
    // A page that arrives late changes the card; whoever was in it stays in it.
    const held = coach.contains(document.activeElement);
    coach.innerHTML = `${mascot('welcome', true)}<div class="coach-copy" aria-live="polite">
        <p class="coach-count">${esc(lesson.title)} · ขั้นที่ ${index + 1} จาก ${lesson.steps.length}</p>
        <h2 tabindex="-1">${esc(step.title)}</h2><p>${esc(text)}</p></div>
      <div class="coach-actions">
        ${index ? '<button type="button" class="textbtn" data-tour="back">ย้อนกลับ</button>' : ''}
        ${target ? '<button type="button" class="textbtn" data-tour="point">ไปที่จุดที่ชี้</button>' : ''}
        ${missing && lesson.topics ? '<button type="button" class="textbtn" data-tour="read">อ่านวิธีทำแทน</button>' : ''}
        ${index ? '<button type="button" class="textbtn" data-tour="restart">เริ่มใหม่</button>' : ''}
        <button type="button" class="textbtn" data-tour="close">ปิด</button>
        ${step.click || missing || away ? '<button type="button" class="btn secondary" data-tour="next">ข้าม</button>' :
          `<button type="button" class="btn primary" data-tour="next">${index + 1 === lesson.steps.length ? 'จบบทเรียน' : 'ถัดไป'}</button>`}
      </div>`;
    if (tour.focus || held) {
      tour = { ...tour, focus: false };
      coach.querySelector('h2').focus({ preventScroll: true });
    }
  }
  if (target) {
    target.classList.add('tour-target');
    if (!coachScrolled) {
      coachScrolled = true;
      // In a form, scroll only as far as needed so the instruction above stays in view.
      target.scrollIntoView({ block: modal.open ? 'nearest' : 'center' });
    }
  }
  placeCoach(target);
}

// The card moves to the top when it would sit over what has to be pressed.
function placeCoach(target) {
  if (modal.open) return;
  coach.classList.remove('coach-top');
  if (!target) return;
  const card = coach.getBoundingClientRect();
  const spot = target.getBoundingClientRect();
  const covers = spot.bottom > card.top && spot.top < card.bottom && spot.right > card.left && spot.left < card.right;
  if (covers) coach.classList.add('coach-top');
}

new MutationObserver((changes) => {
  if (tour && changes.some((change) => !coach.contains(change.target))) scheduleCoach();
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
window.addEventListener('resize', scheduleCoach);
window.addEventListener('hashchange', () => {
  if (tour?.turning) tour = { ...tour, turning: false };
  coachScrolled = false;
  scheduleCoach();
});

const advanceFor = (kind) => (event) => {
  if (!tour) return;
  const step = tour.lesson.steps[tour.index];
  if (!step[kind] || !event.target.closest?.(step.target) || coach.contains(event.target)) return;
  const index = tour.index;
  // After the app has handled the same event.
  setTimeout(() => { if (tour?.index === index) goStep(index + 1, false); }, 0);
};
document.addEventListener('click', advanceFor('click'), true);
document.addEventListener('change', advanceFor('change'), true);

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-tour]');
  if (!button || !state) return;
  const { tour: act, id } = button.dataset;
  if (act === 'start') startTour(id);
  else if (act === 'resume') startTour(id, tourPref().step);
  else if (act === 'later') { void saveTour({ welcomed: true }); render(); }
  else if (!tour) return;
  else if (act === 'next') goStep(tour.index + 1);
  else if (act === 'back') {
    if (modal.open && !tour.lesson.steps[tour.index - 1].dialog) closeDialog();
    goStep(tour.index - 1);
  } else if (act === 'restart') {
    if (modal.open) closeDialog();
    if (!modal.open) goStep(0);
  } else if (act === 'read') {
    const [topic] = tour.lesson.topics;
    if (modal.open) closeDialog();
    if (modal.open) return;
    const from = location.hash;
    closeCoach();
    location.hash = link('guide', { topic, from });
  } else if (act === 'close') {
    closeCoach();
    showNotice('ปิดบทเรียนแล้ว กลับมาเรียนต่อได้ที่ “วิธีใช้”', false, '', false);
  } else if (act === 'point') {
    const marked = document.querySelector('.tour-target');
    const control = marked?.matches('a,button,input,select,textarea') ? marked : marked?.querySelector('a,button,input,select,textarea');
    marked?.scrollIntoView({ block: 'center' });
    control?.focus();
  }
});
