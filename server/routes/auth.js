const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { validateEmail, passwordProblems, MAX_PASSWORD_BYTES } = require('../validators/auth');
const { ipLockGuard, recordIpFailure } = require('../middleware/ipLockout');
const { authLimiter } = require('../middleware/rateLimit');
const { getSessionUser, requireAuthApi } = require('../middleware/requireAuth');

const router = express.Router();
router.use(authLimiter);

const BCRYPT_ROUNDS = 12;
const ACCOUNT_MAX_FAILURES = 3;
const ACCOUNT_LOCK_MS = 30 * 1000;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const REMEMBER_MS = 7 * 24 * 60 * 60 * 1000;

const COOKIE_BASE = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' };

// Compared against when the email doesn't exist, so response times don't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-not-a-real-password', BCRYPT_ROUNDS);

function sendLocked(res, lockUntil) {
  const now = Date.now();
  const ms = lockUntil && lockUntil.getTime() > now ? lockUntil.getTime() - now : ACCOUNT_LOCK_MS;
  const retryAfter = Math.ceil(ms / 1000);
  res.set('Retry-After', String(retryAfter));
  return res.status(423).json({ error: 'Account temporarily locked', retryAfter });
}

function issueSession(res, user, remember) {
  const token = jwt.sign(
    { sub: user._id.toString(), v: user.sessionVersion },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: remember ? '7d' : '1d' }
  );
  // With remember me: persistent 7-day cookie. Without: browser-session cookie.
  // The JWT expiry is an absolute backstop either way.
  res.cookie('session', token, remember ? { ...COOKIE_BASE, maxAge: REMEMBER_MS } : COOKIE_BASE);
  res.json({ message: 'Logged in', user: { email: user.email } });
}

// POST /api/auth/signup
router.post('/signup', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!validateEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    const problems = passwordProblems(password);
    if (problems.length) {
      return res.status(400).json({ error: `Password must include ${problems.join(', ')}` });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await User.create({ email: email.trim().toLowerCase(), passwordHash });
    res.status(201).json({ message: 'Account created' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', ipLockGuard, async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body || {};
    const invalid = () => res.status(401).json({ error: 'Invalid email or password' });

    if (
      !validateEmail(email) ||
      typeof password !== 'string' ||
      password.length === 0 ||
      Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES
    ) {
      return invalid();
    }

    const normalized = email.trim().toLowerCase();
    const now = new Date();
    const user = await User.findOne({ email: normalized }).select('+passwordHash');

    if (!user) {
      await bcrypt.compare(password, DUMMY_HASH);
      recordIpFailure(req.ip);
      return invalid();
    }

    // Clear a failure streak that has gone stale.
    await User.updateOne(
      { _id: user._id, lastFailedAt: { $lt: new Date(now.getTime() - FAILURE_WINDOW_MS) } },
      { $set: { failedAttempts: 0 } }
    );

    // Atomically reserve this attempt. Fails if the account is locked or already at the limit.
    // Doing this before the password check stops parallel requests from all slipping past the counter.
    const attempt = await User.findOneAndUpdate(
      {
        _id: user._id,
        failedAttempts: { $lt: ACCOUNT_MAX_FAILURES },
        $or: [{ lockUntil: null }, { lockUntil: { $lte: now } }],
      },
      { $inc: { failedAttempts: 1 }, $set: { lastFailedAt: now } },
      { new: true }
    );
    if (!attempt) return sendLocked(res, user.lockUntil);

    const ok = await bcrypt.compare(password, user.passwordHash);

    if (ok) {
      await User.updateOne({ _id: user._id }, { $set: { failedAttempts: 0, lockUntil: null } });
      return issueSession(res, user, rememberMe === true);
    }

    recordIpFailure(req.ip);

    if (attempt.failedAttempts >= ACCOUNT_MAX_FAILURES) {
      const lockUntil = new Date(Date.now() + ACCOUNT_LOCK_MS);
      await User.updateOne({ _id: user._id }, { $set: { lockUntil, failedAttempts: 0 } });
      return sendLocked(res, lockUntil);
    }

    return invalid();
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/session
router.get('/session', requireAuthApi, (req, res) => {
  res.json({ user: { email: req.user.email } });
});

// POST /api/auth/logout
// Bumping sessionVersion revokes every token issued before this point, not just the cookie in this browser.
router.post('/logout', async (req, res, next) => {
  try {
    const user = await getSessionUser(req);
    if (user) await User.updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 } });
    res.clearCookie('session', COOKIE_BASE);
    res.json({ message: 'Logged out' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;