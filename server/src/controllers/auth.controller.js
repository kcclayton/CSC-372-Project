'use strict';

const bcrypt = require('bcryptjs');
const userModel = require('../models/user.model');
const AppError = require('../utils/AppError');
const { validateCredentials, validateLogin } = require('../utils/validate');

const BCRYPT_COST = 12;
// Compared against when the username is unknown so that response timing
// does not reveal which usernames exist.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', BCRYPT_COST);
const SESSION_COOKIE = 'cad.sid';

/** Rotates the session id on login to prevent session fixation. */
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenErr) => {
      if (regenErr) return reject(regenErr);
      req.session.userId = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function destroySession(req) {
  return new Promise((resolve) => {
    if (!req.session) return resolve();
    req.session.destroy(() => resolve());
  });
}

async function register(req, res) {
  const { username, password } = validateCredentials(req.body);
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  let user;
  try {
    user = await userModel.createUser({ username, passwordHash });
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'That username is already taken');
    throw err;
  }

  await startSession(req, user.id);
  return res.status(201).json({ user });
}

async function login(req, res) {
  const { username, password } = validateLogin(req.body);
  const row = await userModel.findByUsername(username);
  const passwordOk = await bcrypt.compare(password, row ? row.password_hash : DUMMY_HASH);

  if (!row || !passwordOk) {
    throw new AppError(401, 'Invalid username or password');
  }

  await startSession(req, row.id);
  return res.json({ user: userModel.toPublicUser(row) });
}

async function logout(req, res) {
  await destroySession(req);
  res.clearCookie(SESSION_COOKIE);
  return res.status(204).end();
}

async function me(req, res) {
  const user = await userModel.findPublicById(req.session.userId);
  if (!user) {
    // The account was deleted after the session was created.
    await destroySession(req);
    throw new AppError(401, 'Authentication required');
  }
  return res.json({ user });
}

module.exports = { register, login, logout, me };
