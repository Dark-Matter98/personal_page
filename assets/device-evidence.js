const controls = document.querySelector('.lab .choice');
const buttons = [...controls.querySelectorAll('button')];

function showReading(selected) {
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button === selected));
    document.getElementById(button.getAttribute('aria-controls')).hidden = button !== selected;
  }
}

for (const button of buttons) {
  button.addEventListener('click', () => showReading(button));
}
showReading(buttons[0]);
controls.hidden = false;
