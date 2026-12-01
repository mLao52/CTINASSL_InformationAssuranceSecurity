const listEl = document.getElementById('usage-list');
const statusEl = document.getElementById('usage-status');
const manageBtn = document.getElementById('manage-btn');
const dialog = document.getElementById('bins-dialog');
const binsCloseBtn = document.getElementById('bins-close');
const form = document.getElementById('bin-form');
const idInput = document.getElementById('bin-id');
const nameInput = document.getElementById('bin-name');
const statusInput = document.getElementById('bin-status');
const rateInput = document.getElementById('bin-rate');
const saveBtn = document.getElementById('bin-save');
const cancelBtn = document.getElementById('bin-cancel');
const deleteBtn = document.getElementById('bin-delete');
const formError = document.getElementById('bin-error');
const manageList = document.getElementById('bin-manage-list');

let bins = [];

// Wrapper for calls to /api. Redirects to login if the session has ended.
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    location.replace('/login.html');
    throw new Error('Your session has ended.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function clearFormError() {
  formError.textContent = '';
  formError.hidden = true;
}

// Usage list on the dashboard. Names are set with textContent, so user input can't inject HTML.
function renderUsage() {
  listEl.replaceChildren();

  [...bins]
    .sort((a, b) => b.usageRate - a.usageRate)
    .forEach((bin, index) => {
      const li = document.createElement('li');

      const label = document.createElement('span');
      label.textContent = `${index + 1}. ${bin.name} - ${bin.usageRate}% usage rate`;

      const track = document.createElement('div');
      track.className = 'track';

      const fill = document.createElement('div');
      fill.className = 'fill';
      fill.style.width = `${bin.usageRate}%`;

      track.appendChild(fill);
      li.append(label, track);
      listEl.appendChild(li);
    });
}

function renderManageList() {
  manageList.replaceChildren();

  bins.forEach((bin) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.id = bin._id;
    btn.textContent = `${bin.name} · ${bin.status} · ${bin.usageRate}%`;
    btn.addEventListener('click', () => loadIntoForm(bin));
    li.appendChild(btn);
    manageList.appendChild(li);
  });
}

function highlightSelected(id) {
  manageList.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.id === id);
  });
}

function loadIntoForm(bin) {
  idInput.value = bin._id;
  nameInput.value = bin.name;
  statusInput.value = bin.status;
  rateInput.value = bin.usageRate;
  saveBtn.textContent = 'Save changes';
  cancelBtn.hidden = false;
  deleteBtn.hidden = false;
  clearFormError();
  highlightSelected(bin._id);
}

function resetForm() {
  idInput.value = '';
  form.reset();
  saveBtn.textContent = 'Add bin';
  cancelBtn.hidden = true;
  deleteBtn.hidden = true;
  clearFormError();
  highlightSelected(null);
}

async function loadBins() {
  try {
    const data = await api('/bins');
    bins = data.bins;
    statusEl.hidden = true;
  } catch (err) {
    statusEl.textContent = `Could not load bins. ${err.message}`;
    statusEl.hidden = false;
    return;
  }
  renderUsage();
  renderManageList();
}

// CREATE (no id) or UPDATE (id present)
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormError();

  const name = nameInput.value.trim();
  const rateText = rateInput.value.trim();

  if (!name) return showFormError('Enter a name.');
  if (rateText === '') return showFormError('Enter a usage rate.');

  const payload = {
    name,
    status: statusInput.value,
    usageRate: Number(rateText),
  };

  saveBtn.disabled = true;
  try {
    if (idInput.value) {
      await api(`/bins/${idInput.value}`, { method: 'PATCH', body: payload });
    } else {
      await api('/bins', { method: 'POST', body: payload });
    }
    resetForm();
    await loadBins();
  } catch (err) {
    showFormError(err.message);
  } finally {
    saveBtn.disabled = false;
  }
});

// DELETE
deleteBtn.addEventListener('click', async () => {
  if (!idInput.value) return;
  if (!confirm('Delete this bin? This cannot be undone.')) return;

  try {
    await api(`/bins/${idInput.value}`, { method: 'DELETE' });
    resetForm();
    await loadBins();
  } catch (err) {
    showFormError(err.message);
  }
});

cancelBtn.addEventListener('click', resetForm);

manageBtn.addEventListener('click', () => {
  resetForm();
  dialog.showModal();
});

binsCloseBtn.addEventListener('click', () => dialog.close());

dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});

loadBins();