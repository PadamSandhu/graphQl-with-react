const mongoose = require('mongoose');
const { ValidationError, NotFoundError } = require('../errors');

function normalizeNoteInput({ title, body }) {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanBody = typeof body === 'string' ? body.trim() : '';

  if (!cleanTitle) {
    throw new ValidationError('Note title is required.');
  }
  if (cleanTitle.length > 120) {
    throw new ValidationError('Note title must not exceed 120 characters.');
  }
  if (!cleanBody) {
    throw new ValidationError('Note content is required.');
  }
  if (cleanBody.length > 2000) {
    throw new ValidationError('Note content must not exceed 2000 characters.');
  }

  return { title: cleanTitle, body: cleanBody };
}

function toPublicNote(record) {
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
    ownerId: String(record.ownerId),
    title: record.title,
    body: record.body,
    createdAt
  };
}

function createInMemoryWorkspaceRepository() {
  const notesById = new Map();
  let sequence = 0;

  return {
    async listByOwner(ownerId) {
      const targetOwner = String(ownerId);
      const owned = [];
      notesById.forEach(note => {
        if (note.ownerId === targetOwner) {
          owned.push(toPublicNote(note));
        }
      });
      return owned.reverse();
    },

    async createNote({ ownerId, title, body }) {
      const clean = normalizeNoteInput({ title, body });
      sequence += 1;
      const id = `note_${String(sequence).padStart(4, '0')}`;
      const record = {
        id,
        ownerId: String(ownerId),
        title: clean.title,
        body: clean.body,
        createdAt: new Date().toISOString()
      };
      notesById.set(id, record);
      return toPublicNote(record);
    },

    async deleteNote({ ownerId, noteId }) {
      const targetId = typeof noteId === 'string' ? noteId.trim() : '';
      if (!targetId) {
        throw new ValidationError('Note ID is required.');
      }
      const existing = notesById.get(targetId);
      if (!existing || existing.ownerId !== String(ownerId)) {
        throw new NotFoundError('Workspace note not found.');
      }
      notesById.delete(targetId);
      return toPublicNote(existing);
    }
  };
}

function createMongooseWorkspaceRepository(NoteModel) {
  return {
    async listByOwner(ownerId) {
      const docs = await NoteModel.find({ ownerId: String(ownerId) })
        .sort({ createdAt: -1, _id: -1 })
        .exec();
      return docs.map(toPublicNote);
    },

    async createNote({ ownerId, title, body }) {
      const clean = normalizeNoteInput({ title, body });
      const created = await NoteModel.create({
        ownerId: String(ownerId),
        title: clean.title,
        body: clean.body
      });
      return toPublicNote(created);
    },

    async deleteNote({ ownerId, noteId }) {
      const targetId = typeof noteId === 'string' ? noteId.trim() : '';
      if (!targetId) {
        throw new ValidationError('Note ID is required.');
      }
      if (!mongoose.Types.ObjectId.isValid(targetId)) {
        throw new NotFoundError('Workspace note not found.');
      }
      const deleted = await NoteModel.findOneAndDelete({
        _id: targetId,
        ownerId: String(ownerId)
      }).exec();
      if (!deleted) {
        throw new NotFoundError('Workspace note not found.');
      }
      return toPublicNote(deleted);
    }
  };
}

module.exports = {
  createInMemoryWorkspaceRepository,
  createMongooseWorkspaceRepository
};
