const mongoose = require('mongoose');

const { Schema } = mongoose;

const WorkspaceNoteSchema = new Schema({
  ownerId: {
    type: String,
    required: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120
  },
  body: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports =
  mongoose.models.workspace_note ||
  mongoose.model('workspace_note', WorkspaceNoteSchema);
