const form = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const rememberInput = document.getElementById('remember');
const errorEl = document.getElementById('error');
const noticeEl = document.getElementById('notice');
const submitBtn = document.getElementById('submit-btn');

let lockTimer = null;
let locked = false;

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function clearError() {
  errorEl.textContent = '';
  errorEl.hidden = true;
}

// Disables the button and counts down the server's lockout.
function startLockout(seconds) {
  locked = true;
  let remaining = seconds;
  clearInterval(lockTimer);

  const tick = () => {
    if (remaining <= 0) {
      clearInterval(lockTimer);
      locked = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Log in';
      clearError();
      return;
    }
    submitBtn.disabled = true;
    submitBtn.textContent = `Locked, try again in ${remaining}s`;
    remaining -= 1;
  };

  tick();
  lockTimer = setInterval(tick, 1000);
}

// If a valid session already exists, skip the login page.
(async () => {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'same-origin' });
    if (res.ok) location.replace('/dashboard.html');
  } catch {
    // Server unreachable: stay on the login page.
  }
})();

if (new URLSearchParams(location.search).get('created') === '1') {
  noticeEl.textContent = 'Account created. You can log in now.';
  noticeEl.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (locked) return;
  clearError();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showError('Enter your email and password.');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Logging in...';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        email,
        password,
        rememberMe: rememberInput.checked,
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      location.replace('/dashboard.html');
      return;
    }

    if (res.status === 423 || res.status === 429) {
      showError(data.error || 'Too many attempts.');
      startLockout(Number(data.retryAfter) || 30);
      return;
    }

    showError(data.error || 'Could not log in. Try again.');
  } catch {
    showError('Could not reach the server. Try again.');
  } finally {
    if (!locked) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Log in';
    }
  }
});