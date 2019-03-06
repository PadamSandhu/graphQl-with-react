const bcrypt = require('bcryptjs');
const { Passport } = require('passport');
const { Strategy: LocalStrategy } = require('passport-local');
const {
  ValidationError,
  AuthenticationError,
  ConflictError
} = require('../errors');
const { normalizeEmail } = require('../repositories/userRepository');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MAX_EMAIL_LENGTH = 254;

function validateSignupCredentials(email, password) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || typeof password !== 'string' || password.length === 0) {
    throw new ValidationError('Email and password are required.');
  }
  if (
    normalizedEmail.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(normalizedEmail)
  ) {
    throw new ValidationError('Please enter a valid email address.');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new ValidationError('Password must be at least 8 characters.');
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new ValidationError('Password must not exceed 128 characters.');
  }
  return normalizedEmail;
}

function validateLoginCredentials(email, password) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || typeof password !== 'string' || password.length === 0) {
    throw new ValidationError('Email and password are required.');
  }
  return normalizedEmail;
}

function establishSession(req, user) {
  if (!req || typeof req.logIn !== 'function') {
    return Promise.resolve(user);
  }
  return new Promise((resolve, reject) => {
    req.logIn(user, err => {
      if (err) {
        reject(err);
        return;
      }
      resolve(user);
    });
  });
}

function createAuthService({ userRepository, bcryptRounds = 10 }) {
  const passportInstance = new Passport();
  const dummyPasswordHash = bcrypt.hashSync(
    'timing-equalizer-placeholder',
    bcryptRounds
  );

  passportInstance.serializeUser((user, done) => {
    done(null, user.id);
  });

  passportInstance.deserializeUser((id, done) => {
    userRepository
      .findById(id)
      .then(user => done(null, user || false))
      .catch(err => done(err));
  });

  passportInstance.use(
    new LocalStrategy({ usernameField: 'email' }, (email, password, done) => {
      const normalizedEmail = normalizeEmail(email);
      if (password.length > MAX_PASSWORD_LENGTH) {
        done(null, false, { message: 'Invalid credentials.' });
        return;
      }

      userRepository
        .findByEmail(normalizedEmail)
        .then(async user => {
          if (!user) {
            // Equalize bcrypt work when the email is unknown to limit timing enumeration.
            await bcrypt.compare(password, dummyPasswordHash);
            return done(null, false, { message: 'Invalid credentials.' });
          }

          const isMatch = await bcrypt.compare(password, user.passwordHash);
          if (!isMatch) {
            return done(null, false, { message: 'Invalid credentials.' });
          }

          return done(null, {
            id: user.id,
            email: user.email,
            createdAt: user.createdAt
          });
        })
        .catch(err => done(err));
    })
  );

  async function signup({ email, password, req }) {
    const normalizedEmail = validateSignupCredentials(email, password);
    const existingUser = await userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictError('Email is already in use.');
    }

    const passwordHash = await bcrypt.hash(password, bcryptRounds);
    const createdUser = await userRepository.create({
      email: normalizedEmail,
      passwordHash
    });

    return establishSession(req, createdUser);
  }

  function login({ email, password, req }) {
    const normalizedEmail = validateLoginCredentials(email, password);

    return new Promise((resolve, reject) => {
      passportInstance.authenticate('local', (err, user) => {
        if (err) {
          reject(err);
          return;
        }
        if (!user) {
          reject(new AuthenticationError('Invalid credentials.'));
          return;
        }

        establishSession(req, user)
          .then(resolve)
          .catch(reject);
      })({ body: { email: normalizedEmail, password } });
    });
  }

  function logout(req) {
    const previousUser = (req && req.user) || null;
    if (req && typeof req.logout === 'function') {
      req.logout();
    }
    if (req && req.session && typeof req.session.destroy === 'function') {
      return new Promise((resolve, reject) => {
        req.session.destroy(err => {
          if (err) {
            reject(err);
            return;
          }
          resolve(previousUser);
        });
      });
    }
    return Promise.resolve(previousUser);
  }

  function assertAuthenticated(req) {
    if (!req || !req.user) {
      throw new AuthenticationError('Authentication required.');
    }
    return req.user;
  }

  return {
    passport: passportInstance,
    signup,
    login,
    logout,
    assertAuthenticated
  };
}

module.exports = {
  createAuthService
};
