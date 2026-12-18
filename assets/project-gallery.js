const gallery = document.getElementById('projects');
const cards = [...gallery.querySelectorAll('.card')];
const controls = document.querySelector('.gallery-tools');
const playback = controls.querySelector('.gallery-playback');
const motion = document.getElementById('project-motion');
const layout = document.getElementById('project-layout');
const position = document.getElementById('project-position');
const progress = controls.querySelector('.gallery-progress');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const msPerCard = 10000;
const wrap = value => ((value % cards.length) + cards.length) % cards.length;

let phase = 0; // Distance travelled in card widths, including the gap.
let pitch, visible, frame, lastTime, slide, touch;
let paused = reducedMotion.matches;
let inView = false;
let hovering = false;
let preview;

function draw() {
  // Wrap each link only while it is well outside the masked edges.
  cards.forEach((card, i) => {
    const x = wrap(i - phase + 1.5) - 1.5;
    card.style.transform = `translate3d(${x * pitch}px,0,0)`;
  });
  const label = `${wrap(Math.round(phase)) + 1} of ${cards.length}`;
  if (position.textContent !== label) position.textContent = label;
  progress.style.setProperty('--offset', 100 * wrap(phase) / visible + '%');
}

function measure() {
  if (playback.hidden) return;
  const style = getComputedStyle(gallery);
  visible = Number(style.getPropertyValue('--visible'));
  pitch = cards[0].getBoundingClientRect().width + parseFloat(style.columnGap);
  progress.style.setProperty('--portion', 100 * visible / cards.length + '%');
  draw();
  if (preview) fitPreview(preview);
}

// When a card is clipped at the edge, ease the row just far enough to read it.
function fitPreview(card) {
  const box = gallery.getBoundingClientRect();
  const tile = card.getBoundingClientRect();
  const margin = parseFloat(getComputedStyle(gallery).paddingLeft);
  const shift = Math.max(0, box.left + margin - tile.left) + Math.min(0, box.right - margin - tile.right);
  if (Math.abs(shift) < 1) return;
  const to = phase - shift / pitch;
  if (reducedMotion.matches) {
    phase = wrap(to);
    draw();
  } else {
    slide = {from:phase, to, start:performance.now()};
    schedule();
  }
}

function setPreview(card) {
  if (preview === card) return;
  preview?.classList.remove('preview');
  preview = card;
  if (preview) {
    preview.classList.add('preview');
    fitPreview(preview);
  }
}

function canPlay() {
  return inView && !document.hidden && !playback.hidden && !paused && !hovering && !touch;
}

function tick(time) {
  frame = null;
  if (slide) {
    // Only manual navigation eases into a fixed position.
    const t = Math.min(1, Math.max(0, time - slide.start) / 340);
    phase = slide.to + (slide.from - slide.to) * (1 - t) ** 3;
    if (t === 1) slide = null;
  } else if (canPlay() && lastTime !== null) {
    phase = wrap(phase + Math.min(time - lastTime, 100) / msPerCard);
  }
  lastTime = time;
  draw();
  if (slide || canPlay()) frame = requestAnimationFrame(tick);
}

function schedule() {
  cancelAnimationFrame(frame);
  lastTime = null;
  if (!playback.hidden && (slide || canPlay())) frame = requestAnimationFrame(tick);
}

function setPaused(value) {
  paused = value;
  motion.classList.toggle('paused', paused);
  motion.title = paused ? 'Play slideshow' : 'Pause slideshow';
  motion.setAttribute('aria-label', motion.title);
  schedule();
}

function showSlideshow(enabled) {
  slide = touch = null;
  hovering = false;
  setPreview(null);
  gallery.classList.toggle('slideshow', enabled);
  playback.hidden = !enabled;
  layout.textContent = enabled ? 'Show all ' + cards.length : 'Slideshow';
  if (enabled) measure();
  else cards.forEach(card => card.style.removeProperty('transform'));
  schedule();
}

function step(delta) {
  if (playback.hidden) return;
  const next = Math.round(slide?.to ?? phase) + delta;
  if (reducedMotion.matches) {
    phase = wrap(next);
    draw();
  } else {
    slide = {from:phase, to:next, start:performance.now()};
  }
  setPaused(true);
}

document.getElementById('previous-project').addEventListener('click', () => step(-1));
document.getElementById('next-project').addEventListener('click', () => step(1));
motion.addEventListener('click', () => setPaused(!paused));
layout.addEventListener('click', () => showSlideshow(playback.hidden));

// Only deliberate pointer movement pauses the gallery, not scrolling down to it.
gallery.addEventListener('pointermove', event => {
  if (playback.hidden || event.pointerType !== 'mouse') return;
  setPreview(event.target.closest('.card'));
  if (!hovering) {
    hovering = true;
    schedule();
  }
});
gallery.addEventListener('pointerleave', () => {
  setPreview(null);
  hovering = false;
  schedule();
});
gallery.addEventListener('touchstart', event => {
  if (playback.hidden || event.touches.length !== 1) return;
  slide = null;
  touch = {x:event.touches[0].clientX, y:event.touches[0].clientY, phase};
  schedule();
}, {passive:true});
gallery.addEventListener('touchmove', event => {
  if (!touch || event.touches.length !== 1) return;
  const dx = touch.x - event.touches[0].clientX;
  if (Math.abs(dx) < Math.abs(touch.y - event.touches[0].clientY)) return;
  phase = wrap(touch.phase + dx / pitch);
  draw();
}, {passive:true});
function release() {
  touch = null;
  schedule();
}
gallery.addEventListener('touchend', release);
gallery.addEventListener('touchcancel', release);
gallery.addEventListener('wheel', event => {
  if (playback.hidden || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  event.preventDefault();
  slide = null;
  phase = wrap(phase + event.deltaX / pitch);
  draw();
}, {passive:false});

gallery.addEventListener('focusin', event => {
  if (playback.hidden || !event.target.matches(':focus-visible')) return;
  slide = null;
  setPreview(null);
  setPaused(true);
  phase = cards.indexOf(event.target.closest('.card'));
  draw();
});
controls.addEventListener('focusin', event => {
  if (event.target.matches(':focus-visible')) setPaused(true);
});
document.addEventListener('visibilitychange', schedule);
new ResizeObserver(measure).observe(gallery);
new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting;
  schedule();
}).observe(gallery);

function followLink() {
  const id = location.hash.slice(1);
  const index = cards.findIndex(card => card.id === id ||
    (id.startsWith('work-') && card.dataset.groups.split(' ').includes(id.slice(5))));
  if (index < 0) return;
  if (playback.hidden) {
    cards[index].scrollIntoView({block:'center'});
  } else {
    slide = null;
    phase = index;
    draw();
    document.getElementById('work').scrollIntoView();
  }
}

controls.hidden = false;
showSlideshow(!reducedMotion.matches);
setPaused(reducedMotion.matches);
followLink();
window.addEventListener('hashchange', followLink);
reducedMotion.addEventListener('change', () => {
  setPaused(reducedMotion.matches);
  showSlideshow(!reducedMotion.matches);
});
