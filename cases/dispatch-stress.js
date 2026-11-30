const metricControls = document.querySelector('.stress-controls');
const stressCharts = metricControls.closest('.plot').querySelectorAll('.stress-chart');

function updateStressChart() {
  const selected = metricControls.querySelector(':checked').value;
  for (const chart of stressCharts) chart.hidden = chart.id !== selected;
}

metricControls.addEventListener('change', updateStressChart);
updateStressChart();
metricControls.hidden = false;
