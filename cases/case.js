for (const viewer of document.querySelectorAll('.viewer')) {
  const controls = viewer.querySelector('.controls');
  const buttons = [...controls.querySelectorAll('button')];
  const panels = [...viewer.querySelectorAll('.panel')];
  function select(index) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    panels.forEach((panel, i) => { panel.hidden = i !== index; });
  }
  controls.addEventListener('click', event => {
    const index = buttons.indexOf(event.target.closest('button'));
    if (index >= 0) {
      select(index);
      history.replaceState(null, '', '#' + panels[index].id);
    }
  });
  function followEvidenceLink() {
    const index = panels.findIndex(panel => '#' + panel.id === location.hash);
    if (index < 0) return;
    select(index);
    viewer.scrollIntoView({block: 'start'});
  }
  select(0);
  controls.hidden = false;
  viewer.classList.add('enhanced');
  followEvidenceLink();
  window.addEventListener('hashchange', followEvidenceLink);
}

const filmLink = document.querySelector('[data-play-film]');
if (filmLink) {
  const film = document.querySelector('#film video');
  filmLink.addEventListener('click', () => {
    film.play().catch(() => film.focus());
  });
}
