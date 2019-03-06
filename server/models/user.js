const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const { Schema } = mongoose;

const UserSchema = new Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  passwordHash: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

UserSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

UserSchema.set('toJSON', {
  transform(doc, ret) {
    return {
      id: String(ret._id),
      email: ret.email,
      createdAt:
        ret.createdAt instanceof Date
          ? ret.createdAt.toISOString()
          : String(ret.createdAt)
    };
  }
});

module.exports = mongoose.models.user || mongoose.model('user', UserSchema);
