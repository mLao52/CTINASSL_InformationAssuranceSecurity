// Static demo data. Bins 1 to 6 match the screenshot.
// Bins 7 to 9 are invented placeholders so the list has nine entries to scroll through.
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

const USAGE_DATA = [
  { name: 'TRASHBIN 1', rate: 39 },
  { name: 'TRASHBIN 2', rate: 9 },
  { name: 'TRASHBIN 3', rate: 27 },
  { name: 'TRASHBIN 4', rate: 44 },
  { name: 'TRASHBIN 5', rate: 15 },
  { name: 'TRASHBIN 6', rate: 30 },
  { name: 'TRASHBIN 7', rate: 22 },
  { name: 'TRASHBIN 8', rate: 18 },
  { name: 'TRASHBIN 9', rate: 4 },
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

    // Segments are stacked bottom-up in this order: full, half, empty.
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

function renderUsage() {
  const list = document.getElementById('usage-list');
  const sorted = [...USAGE_DATA].sort((a, b) => b.rate - a.rate);

  sorted.forEach((bin, index) => {
    const li = document.createElement('li');

    const name = document.createElement('span');
    name.textContent = `${index + 1}. ${bin.name} - ${bin.rate}% usage rate`;

    const track = document.createElement('div');
    track.className = 'track';

    const fill = document.createElement('div');
    fill.className = 'fill';
    fill.style.width = `${bin.rate}%`;

    track.appendChild(fill);
    li.append(name, track);
    list.appendChild(li);
  });
}

async function logout() {
  const btn = document.getElementById('logout-btn');
  btn.disabled = true;
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } catch {
    // Even if the request fails, send the user to the login page.
  }
  location.replace('/login.html');
}

renderChart();
renderUsage();
document.getElementById('logout-btn').addEventListener('click', logout);