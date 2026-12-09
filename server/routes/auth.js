const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Bin = require('../models/Bin');
const { validateEmail, usernameProblem, passwordProblems, MAX_PASSWORD_BYTES } = require('../validators/auth');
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
  res.cookie('session', token, remember ? { ...COOKIE_BASE, maxAge: REMEMBER_MS } : COOKIE_BASE);
  res.json({ message: 'Logged in', user: { email: user.email } });
}

router.post('/signup', async (req, res, next) => {
  try {
    const { email, password, username } = req.body || {};

    if (!validateEmail(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    const usernameError = usernameProblem(username);
    if (usernameError) {
      return res.status(400).json({ error: usernameError });
    }
    const problems = passwordProblems(password);
    if (problems.length) {
      return res.status(400).json({ error: `Password must include ${problems.join(', ')}` });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await User.create({
      email: email.trim().toLowerCase(),
      username: username.trim().toLowerCase(),
      passwordHash,
    });
    res.status(201).json({ message: 'Account created' });
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern || {})[0];
      if (field === 'username') {
        return res.status(409).json({ error: 'That username is taken' });
      }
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

    await User.updateOne(
      { _id: user._id, lastFailedAt: { $lt: new Date(now.getTime() - FAILURE_WINDOW_MS) } },
      { $set: { failedAttempts: 0 } }
    );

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

router.get('/session', requireAuthApi, (req, res) => {
  res.json({ user: { email: req.user.email, username: req.user.username || null } });
});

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

async function verifyCurrentPassword(req, user, password) {
  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) {
    return { status: 'locked', lockUntil: user.lockUntil };
  }
  if (typeof password !== 'string' || password.length === 0 ||
      Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return { status: 'wrong' };
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (ok) {
    if (user.failedAttempts || user.lockUntil) {
      await User.updateOne({ _id: user._id }, { $set: { failedAttempts: 0, lockUntil: null } });
    }
    return { status: 'ok' };
  }

  recordIpFailure(req.ip);
  const updated = await User.findByIdAndUpdate(
    user._id,
    { $inc: { failedAttempts: 1 }, $set: { lastFailedAt: now } },
    { new: true }
  );
  if (updated.failedAttempts >= ACCOUNT_MAX_FAILURES) {
    const lockUntil = new Date(Date.now() + ACCOUNT_LOCK_MS);
    await User.updateOne({ _id: user._id }, { $set: { lockUntil, failedAttempts: 0 } });
    return { status: 'locked', lockUntil };
  }
  return { status: 'wrong' };
}

function sendVerifyFailure(res, result) {
  if (result.status === 'locked') return sendLocked(res, result.lockUntil);
  return res.status(401).json({ error: 'Current password is incorrect' });
}

router.patch('/password', requireAuthApi, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    const check = await verifyCurrentPassword(req, user, currentPassword);
    if (check.status !== 'ok') return sendVerifyFailure(res, check);

    const problems = passwordProblems(newPassword);
    if (problems.length) {
      return res.status(400).json({ error: `New password must include ${problems.join(', ')}` });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'New password must be different from the current one' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.sessionVersion += 1;
    await user.save();

    res.clearCookie('session', COOKIE_BASE);
    res.json({ message: 'Password changed. Please log in again.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/account', requireAuthApi, async (req, res, next) => {
  try {
    const { password } = req.body || {};
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    const check = await verifyCurrentPassword(req, user, password);
    if (check.status !== 'ok') return sendVerifyFailure(res, check);

    await Bin.deleteMany({ owner: user._id });
    await User.deleteOne({ _id: user._id });

    res.clearCookie('session', COOKIE_BASE);
    res.json({ message: 'Account deleted' });
  } catch (err) {
    next(err);
  }
});

router.patch('/username', requireAuthApi, async (req, res, next) => {
  try {
    const { currentPassword, username } = req.body || {};
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    const check = await verifyCurrentPassword(req, user, currentPassword);
    if (check.status !== 'ok') return sendVerifyFailure(res, check);

    const problem = usernameProblem(username);
    if (problem) return res.status(400).json({ error: problem });

    const normalized = username.trim().toLowerCase();
    const taken = await User.exists({ username: normalized, _id: { $ne: user._id } });
    if (taken) return res.status(409).json({ error: 'That username is taken' });

    user.username = normalized;
    await user.save();
    res.json({ message: 'Username updated', user: { email: user.email, username: user.username } });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'That username is taken' });
    next(err);
  }
});

router.patch('/email', requireAuthApi, async (req, res, next) => {
  try {
    const { currentPassword, email } = req.body || {};
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    const check = await verifyCurrentPassword(req, user, currentPassword);
    if (check.status !== 'ok') return sendVerifyFailure(res, check);

    if (!validateEmail(email)) return res.status(400).json({ error: 'Enter a valid email address' });

    const normalized = email.trim().toLowerCase();
    if (normalized === user.email) {
      return res.status(400).json({ error: 'That is already your email address' });
    }
    const taken = await User.exists({ email: normalized });
    if (taken) return res.status(409).json({ error: 'An account with this email already exists' });

    user.email = normalized;
    await user.save();
    res.json({ message: 'Email updated', user: { email: user.email, username: user.username || null } });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'An account with this email already exists' });
    next(err);
  }
});

module.exports = router;