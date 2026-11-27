const IP_MAX_FAILURES = 10;
const IP_LOCK_MS = 30 * 1000;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

// In-memory: resets on server restart and isn't shared across instances.
const state = new Map();

function remainingLockMs(ip) {
  const s = state.get(ip);
  return s ? Math.max(0, s.lockUntil - Date.now()) : 0;
}

function ipLockGuard(req, res, next) {
  const ms = remainingLockMs(req.ip);
  if (ms > 0) {
    const retryAfter = Math.ceil(ms / 1000);
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({
      error: 'Too many failed attempts from this network',
      retryAfter,
    });
  }
  next();
}

function recordIpFailure(ip) {
  const now = Date.now();
  let s = state.get(ip);
  if (!s) {
    s = { failures: 0, lastFailure: 0, lockUntil: 0 };
    state.set(ip, s);
  }
  if (now - s.lastFailure > FAILURE_WINDOW_MS) s.failures = 0;
  s.failures += 1;
  s.lastFailure = now;
  if (s.failures >= IP_MAX_FAILURES) {
    s.lockUntil = now + IP_LOCK_MS;
    s.failures = 0;
  }
}

// Drop idle entries so the map doesn't grow forever.
setInterval(() => {
  const now = Date.now();
  for (const [ip, s] of state) {
    if (s.lockUntil <= now && now - s.lastFailure > FAILURE_WINDOW_MS) state.delete(ip);
  }
}, 5 * 60 * 1000).unref();

module.exports = { ipLockGuard, recordIpFailure };