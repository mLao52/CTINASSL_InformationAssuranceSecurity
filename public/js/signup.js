const form = document.getElementById('signup-form');
const usernameInput = document.getElementById('username');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const confirmInput = document.getElementById('confirm');
const rulesEl = document.getElementById('rules');
const errorEl = document.getElementById('error');
const submitBtn = document.getElementById('submit-btn');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

const RULES = [
  { text: '8+ characters', test: (p) => p.length >= 8 },
  { text: '1 uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { text: '1 number', test: (p) => /[0-9]/.test(p) },
  { text: '1 special character', test: (p) => /[^A-Za-z0-9]/.test(p) },
  { text: 'Max 72 bytes', test: (p) => new TextEncoder().encode(p).length <= 72 },
];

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

  const username = usernameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!USERNAME_RE.test(username)) {
    return showError('Username must be 3 to 20 letters, numbers, or underscores.');
  }
  if (!EMAIL_RE.test(email)) {
    return showError('Enter a valid email address.');
  }
  if (!RULES.every((rule) => rule.test(password))) {
    return showError('Password does not meet every requirement.');
  }
  if (password !== confirmInput.value) {
    return showError('Passwords do not match.');
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating account...';

  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, email, password }),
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
    submitBtn.textContent = 'Signup';
  }
});