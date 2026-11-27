const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Returns the user if the session cookie is valid and not revoked, otherwise null.
async function getSessionUser(req) {
  const token = req.cookies && req.cookies.session;
  if (!token) return null;

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return null;
  }

  const user = await User.findById(payload.sub).select('email sessionVersion');
  if (!user || user.sessionVersion !== payload.v) return null;
  return user;
}

async function requireAuthApi(req, res, next) {
  try {
    const user = await getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Not authenticated' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireAuthPage(req, res, next) {
  try {
    const user = await getSessionUser(req);
    if (!user) return res.redirect('/login.html');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { getSessionUser, requireAuthApi, requireAuthPage };