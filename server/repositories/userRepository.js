const mongoose = require('mongoose');
const { ConflictError } = require('../errors');

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function toPublicUser(record) {
  if (!record) {
    return null;
  }
  const createdAt =
    record.createdAt instanceof Date
      ? record.createdAt.toISOString()
      : typeof record.createdAt === 'string'
        ? record.createdAt
        : new Date().toISOString();

  return {
    id: String(record.id || record._id),
    email: record.email,
    createdAt
  };
}

function toAuthRecord(record) {
  if (!record) {
    return null;
  }
  return Object.assign(toPublicUser(record), {
    passwordHash: record.passwordHash
  });
}

function createInMemoryUserRepository() {
  const usersById = new Map();
  const userIdByEmail = new Map();
  let sequence = 0;

  return {
    async findById(id) {
      if (!id) {
        return null;
      }
      const record = usersById.get(String(id));
      return toPublicUser(record);
    },

    async findByEmail(email) {
      const normalized = normalizeEmail(email);
      if (!normalized) {
        return null;
      }
      const id = userIdByEmail.get(normalized);
      if (!id) {
        return null;
      }
      return toAuthRecord(usersById.get(id));
    },

    async create({ email, passwordHash }) {
      const normalized = normalizeEmail(email);
      if (userIdByEmail.has(normalized)) {
        throw new ConflictError('Email is already in use.');
      }

      sequence += 1;
      const id = `usr_${String(sequence).padStart(4, '0')}`;
      const record = {
        id,
        email: normalized,
        passwordHash,
        createdAt: new Date().toISOString()
      };

      usersById.set(id, record);
      userIdByEmail.set(normalized, id);
      return toPublicUser(record);
    }
  };
}

function createMongooseUserRepository(UserModel) {
  return {
    async findById(id) {
      if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
        return null;
      }
      const doc = await UserModel.findById(String(id)).exec();
      return toPublicUser(doc);
    },

    async findByEmail(email) {
      const normalized = normalizeEmail(email);
      if (!normalized) {
        return null;
      }
      const doc = await UserModel.findOne({ email: normalized }).exec();
      return toAuthRecord(doc);
    },

    async create({ email, passwordHash }) {
      const normalized = normalizeEmail(email);
      const existing = await UserModel.findOne({ email: normalized }).exec();
      if (existing) {
        throw new ConflictError('Email is already in use.');
      }

      try {
        const created = await UserModel.create({
          email: normalized,
          passwordHash
        });
        return toPublicUser(created);
      } catch (err) {
        if (err && err.code === 11000) {
          throw new ConflictError('Email is already in use.');
        }
        throw err;
      }
    }
  };
}

module.exports = {
  normalizeEmail,
  toPublicUser,
  createInMemoryUserRepository,
  createMongooseUserRepository
};
