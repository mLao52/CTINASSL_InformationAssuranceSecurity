const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const MAX_PASSWORD_BYTES = 72;

function validateEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value.trim());
}

function usernameProblem(value) {
  if (typeof value !== 'string' || !USERNAME_RE.test(value.trim())) {
    return 'Username must be 3 to 20 letters, numbers, or underscores';
  }
  return null;
}

function passwordProblems(pw) {
  if (typeof pw !== 'string') return ['a password'];
  const problems = [];
  if (pw.length < 8) problems.push('at least 8 characters');
  if (Buffer.byteLength(pw, 'utf8') > MAX_PASSWORD_BYTES) problems.push('no more than 72 bytes');
  if (!/[A-Z]/.test(pw)) problems.push('one uppercase letter');
  if (!/[0-9]/.test(pw)) problems.push('one number');
  if (!/[^A-Za-z0-9]/.test(pw)) problems.push('one special character');
  return problems;
}

module.exports = { validateEmail, usernameProblem, passwordProblems, MAX_PASSWORD_BYTES };