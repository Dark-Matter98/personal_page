function updateScenarioEntry() {
  const link = document.getElementById('scenario-entry');
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem('factoryflow.bay04.applied-study.v1'));
  } catch { /* The sample remains available when storage is disabled. */ }
  const canResume = saved?.c && typeof saved.pilotText === 'string' && typeof saved.selected === 'string';
  link.firstChild.textContent = canResume ? 'Resume my scenario ' : 'Run a sample shift ';
  link.href = '../factoryflow-v1/demo/index.html' + (canResume ? '#resultsView' : '?pilot=labor');
}

function revealStudyEvidence() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.closest('#six-station')) return;
  const details = target.closest('#six-station');
  if (!details.open) {
    details.open = true;
    target.scrollIntoView();
  }
}

updateScenarioEntry();
revealStudyEvidence();
window.addEventListener('pageshow', updateScenarioEntry);
window.addEventListener('hashchange', revealStudyEvidence);
