const form = document.getElementById('signup-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const confirmInput = document.getElementById('confirm');
const rulesEl = document.getElementById('rules');
const errorEl = document.getElementById('error');
const submitBtn = document.getElementById('submit-btn');

// These mirror server/validators/auth.js. The server is the real check.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RULES = [
  { text: 'At least 8 characters', test: (p) => p.length >= 8 },
  { text: 'One uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { text: 'One number', test: (p) => /[0-9]/.test(p) },
  { text: 'One special character', test: (p) => /[^A-Za-z0-9]/.test(p) },
  { text: 'No more than 72 bytes', test: (p) => new TextEncoder().encode(p).length <= 72 },
];

// Build the checklist once, then update its classes as the user types.
const ruleItems = RULES.map((rule) => {
  const li = document.createElement('li');
  li.textContent = rule.text;
  rulesEl.appendChild(li);
  return li;
});

function updateRules() {
  const value = passwordInput.value;
  RULES.forEach((rule, i) => {
    ruleItems[i].classList.toggle('met', rule.test(value));
  });
}

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function clearError() {
  errorEl.textContent = '';
  errorEl.hidden = true;
}

passwordInput.addEventListener('input', updateRules);
updateRules();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!EMAIL_RE.test(email)) {
    showError('Enter a valid email address.');
    return;
  }
  if (!RULES.every((rule) => rule.test(password))) {
    showError('Password does not meet every requirement.');
    return;
  }
  if (password !== confirmInput.value) {
    showError('Passwords do not match.');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating account...';

  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 201) {
      location.href = '/login.html?created=1';
      return;
    }

    showError(data.error || 'Could not create the account.');
  } catch {
    showError('Could not reach the server. Try again.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Create account';
  }
});