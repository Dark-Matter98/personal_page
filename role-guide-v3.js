const filters = document.querySelector('.filters');
const projects = [...document.querySelectorAll('article[data-groups]')];
const count = document.querySelector('#count');
const video = document.querySelector('video');
const play = document.querySelector('.play');
function select(group, selected) {
  for (const button of group.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === selected));
  }
}

function animateOnce(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

function showFocus(button) {
  select(filters, button);
  let visible = 0;
  for (const project of projects) {
    project.hidden = button.dataset.filter !== 'all' && !project.dataset.groups.split(' ').includes(button.dataset.filter);
    if (!project.hidden) {
      visible++;
      animateOnce(project, 'enter');
    }
  }
  if (video.closest('article').hidden) video.pause();
  count.textContent = visible + ' projects shown for ' + button.textContent + '.';
  try { sessionStorage.setItem('portfolio-project-focus', button.dataset.filter); } catch {}
}

filters.addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (!button || button.getAttribute('aria-pressed') === 'true') return;
  showFocus(button);
  history.replaceState({ ...history.state, projectFocus: button.dataset.filter }, '', '#' + button.id);
});

// Keep a visitor's role when returning to a project in that collection.
const returnCard = projects.find(project => '#' + project.id === location.hash);
let savedFocus = history.state?.projectFocus;
if (returnCard && !savedFocus) {
  try { savedFocus = sessionStorage.getItem('portfolio-project-focus'); } catch {}
}
const savedButton = [...filters.querySelectorAll('button')].find(button => button.dataset.filter === savedFocus);
function followRoleLink() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.matches('button[data-filter]')) return false;
  showFocus(target);
  return true;
}
if (!followRoleLink() && savedButton && (!returnCard || returnCard.dataset.groups.split(' ').includes(savedFocus))) {
  showFocus(savedButton);
}
window.addEventListener('hashchange', followRoleLink);

play.addEventListener('click', async () => {
  if (!video.paused) {
    video.pause();
    return;
  }
  try {
    await video.play();
  } catch {
    play.textContent = 'Preview unavailable';
    play.disabled = true;
  }
});
video.addEventListener('play', () => {play.textContent = 'Ⅱ Pause preview'});
video.addEventListener('pause', () => {play.textContent = '▶ Resume preview'});
video.addEventListener('ended', () => {play.textContent = '↻ Replay preview'});
filters.hidden = play.hidden = false;

const notePrefix = 'prashant-portfolio-note-v1.';
const editor = document.querySelector('#editor');
const titleInput = document.querySelector('#note-title');
const bodyInput = document.querySelector('#note-body');
const noteStatus = document.querySelector('#note-status');
const newNote = document.querySelector('#new-note');
let editingKey = null;

function openEditor(key = null, note = {}) {
  editingKey = key;
  titleInput.value = note.title || '';
  bodyInput.value = note.body || '';
  document.querySelector('#editor-title').textContent = key ? 'Edit note' : 'Write a note';
  editor.hidden = false;
  newNote.hidden = true;
  document.querySelector('#notes-list').hidden = true;
  noteStatus.textContent = '';
  titleInput.focus();
}

function renderNotes() {
  const list = document.querySelector('#notes-list');
  list.replaceChildren();
  let notes;
  try {
    notes = Object.keys(localStorage).filter(key => key.startsWith(notePrefix))
      .map(key => ({key, ...JSON.parse(localStorage.getItem(key))}))
      .filter(note => typeof note.body === 'string' && typeof note.title === 'string')
      .sort((a, b) => b.created - a.created);
  } catch {
    noteStatus.textContent = 'Browser storage is unavailable. You can still write and download your note.';
    notes = [];
  }
  for (const note of notes) {
    const article = document.createElement('article');
    article.className = 'note';
    const heading = document.createElement('h3');
    heading.textContent = note.title;
    const body = document.createElement('p');
    body.className = 'note-text';
    body.textContent = note.body;
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit note';
    edit.addEventListener('click', () => openEditor(note.key, note));
    article.append(heading, body, edit);
    list.append(article);
  }
  list.hidden = !editor.hidden;
}

function closeEditor() {
  editor.hidden = true;
  newNote.hidden = false;
  editingKey = null;
  renderNotes();
  newNote.focus();
}

function readNote() {
  titleInput.setCustomValidity(titleInput.value.trim() ? '' : 'Enter a title.');
  bodyInput.setCustomValidity(bodyInput.value.trim() ? '' : 'Enter your thoughts.');
  if (!editor.reportValidity()) return null;
  return {title: titleInput.value.trim(), body: bodyInput.value.trim()};
}
for (const input of [titleInput, bodyInput]) {
  input.addEventListener('input', () => input.setCustomValidity(''));
}
newNote.addEventListener('click', () => {
  titleInput.setCustomValidity('');
  bodyInput.setCustomValidity('');
  openEditor();
});
editor.addEventListener('submit', event => {
  event.preventDefault();
  const note = readNote();
  if (!note) return;
  try {
    const key = editingKey || notePrefix + crypto.randomUUID();
    const previous = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({...note, created: previous?.created || Date.now()}));
    noteStatus.textContent = 'Note saved in this browser.';
    closeEditor();
  } catch {
    noteStatus.textContent = 'Could not save in this browser. Download a Markdown copy to keep your note.';
  }
});
document.querySelector('#cancel-note').addEventListener('click', closeEditor);
document.querySelector('#download-note').addEventListener('click', () => {
  const note = readNote();
  if (!note) return;
  const url = URL.createObjectURL(new Blob(['# ' + note.title + '\n\n' + note.body + '\n'], {type:'text/markdown;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = (note.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0,80) || 'note') + '.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
window.addEventListener('storage', () => {if (editor.hidden) renderNotes()});
newNote.hidden = false;
renderNotes();
