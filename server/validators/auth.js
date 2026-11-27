const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72; // bcrypt silently ignores anything past 72 bytes

function validateEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value.trim());
}

// Returns a list of unmet requirements. An empty list means the password is valid.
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

module.exports = { validateEmail, passwordProblems, MAX_PASSWORD_BYTES };