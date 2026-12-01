// Static demo data for the monitoring chart. Stays hardcoded as the brief requires.
const TOTAL_BINS = 9;

const CHART_DATA = [
  { time: '6:00 AM', full: 0, half: 0, empty: 9 },
  { time: '7:00 AM', full: 0, half: 2, empty: 7 },
  { time: '8:00 AM', full: 3, half: 1, empty: 5 },
  { time: '9:00 AM', full: 7, half: 2, empty: 0 },
  { time: '10:00 AM', full: 0, half: 2, empty: 7 },
  { time: '11:00 AM', full: 3, half: 3, empty: 3 },
  { time: '12:00 PM', full: 2, half: 2, empty: 5 },
];

function renderChart() {
  const chart = document.getElementById('chart');

  CHART_DATA.forEach((slot) => {
    const col = document.createElement('div');
    col.className = 'bar-col';

    const total = document.createElement('div');
    total.className = 'bar-total';
    total.textContent = slot.full + slot.half + slot.empty;

    const stack = document.createElement('div');
    stack.className = 'stack';

    [
      { cls: 'full', count: slot.full },
      { cls: 'half', count: slot.half },
      { cls: 'empty', count: slot.empty },
    ].forEach(({ cls, count }) => {
      if (count === 0) return;
      const seg = document.createElement('div');
      seg.className = `seg ${cls}`;
      seg.style.height = `${(count / TOTAL_BINS) * 100}%`;
      stack.appendChild(seg);
    });

    const label = document.createElement('div');
    label.className = 'bar-label';
    label.textContent = slot.time;

    col.append(total, stack, label);
    chart.appendChild(col);
  });
}

async function logout() {
  const btn = document.getElementById('logout-btn');
  btn.disabled = true;
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } catch {
    // Send the user to login even if the request fails.
  }
  location.replace('/login.html');
}

renderChart();
document.getElementById('logout-btn').addEventListener('click', logout);