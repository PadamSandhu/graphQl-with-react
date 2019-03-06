import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { graphql } from 'react-apollo';
import workspaceQuery from '../queries/Workspace';
import addNoteMutation from '../mutations/AddWorkspaceNote';
import deleteNoteMutation from '../mutations/DeleteWorkspaceNote';
import { extractErrorMessages } from '../utils/errors';

function readCachedWorkspace(cache) {
  try {
    const cached = cache.readQuery({ query: workspaceQuery });
    return cached && cached.workspace ? cached.workspace : null;
  } catch (err) {
    return null;
  }
}

class Dashboard extends Component {
  constructor(props) {
    super(props);
    this.state = {
      title: '',
      body: '',
      errors: [],
      submitting: false
    };
    this._isMounted = false;
    this.handleTitleChange = this.handleTitleChange.bind(this);
    this.handleBodyChange = this.handleBodyChange.bind(this);
    this.handleCreateNote = this.handleCreateNote.bind(this);
    this.handleDeleteNote = this.handleDeleteNote.bind(this);
  }

  componentDidMount() {
    this._isMounted = true;
  }

  componentWillUnmount() {
    this._isMounted = false;
  }

  handleTitleChange(event) {
    this.setState({ title: event.target.value });
  }

  handleBodyChange(event) {
    this.setState({ body: event.target.value });
  }

  handleCreateNote(event) {
    event.preventDefault();
    if (this.state.submitting) {
      return;
    }

    const { title, body } = this.state;
    this.setState({ errors: [], submitting: true });

    return this.props
      .addNote({
        variables: { title, body },
        optimisticResponse: {
          __typename: 'Mutation',
          addWorkspaceNote: {
            __typename: 'WorkspaceNoteType',
            id: `optimistic-${Date.now()}`,
            title: title.trim(),
            body: body.trim(),
            createdAt: new Date().toISOString()
          }
        },
        update: (cache, { data }) => {
          const created = data && data.addWorkspaceNote;
          const existingWorkspace = readCachedWorkspace(cache);
          if (created && existingWorkspace) {
            cache.writeQuery({
              query: workspaceQuery,
              data: {
                workspace: Object.assign({}, existingWorkspace, {
                  notes: [created].concat(existingWorkspace.notes)
                })
              }
            });
          }
        }
      })
      .then(() => {
        if (this._isMounted) {
          this.setState({
            title: '',
            body: '',
            errors: [],
            submitting: false
          });
        }
      })
      .catch(error => {
        if (this._isMounted) {
          this.setState({
            errors: extractErrorMessages(error),
            submitting: false
          });
        }
      });
  }

  handleDeleteNote(noteId) {
    return this.props
      .deleteNote({
        variables: { id: noteId },
        optimisticResponse: {
          __typename: 'Mutation',
          deleteWorkspaceNote: {
            __typename: 'WorkspaceNoteType',
            id: noteId
          }
        },
        update: cache => {
          const existingWorkspace = readCachedWorkspace(cache);
          if (existingWorkspace) {
            cache.writeQuery({
              query: workspaceQuery,
              data: {
                workspace: Object.assign({}, existingWorkspace, {
                  notes: existingWorkspace.notes.filter(
                    note => note.id !== noteId
                  )
                })
              }
            });
          }
        }
      })
      .catch(error => {
        if (this._isMounted) {
          this.setState({ errors: extractErrorMessages(error) });
        }
      });
  }

  renderNotes() {
    const { loading, error, workspace } = this.props.workspaceData;
    if (loading) {
      return (
        <div role="status" aria-live="polite">
          Loading workspace...
        </div>
      );
    }

    if (error) {
      return (
        <div className="errors" role="alert">
          {extractErrorMessages(error).map(msg => (
            <div key={msg}>{msg}</div>
          ))}
        </div>
      );
    }

    const notes = (workspace && workspace.notes) || [];
    if (notes.length === 0) {
      return <p>No workspace notes yet.</p>;
    }

    return (
      <ul className="note-list">
        {notes.map(note => (
          <li key={note.id} className="note-item">
            <div>
              <h4>{note.title}</h4>
              <p>{note.body}</p>
            </div>
            <button
              type="button"
              className="btn btn-danger"
              aria-label={`Delete note ${note.title}`}
              onClick={() => this.handleDeleteNote(note.id)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    );
  }

  render() {
    const { currentUser } = this.props;
    const { title, body, errors, submitting } = this.state;
    const hasErrors = errors.length > 0;

    return (
      <section aria-labelledby="workspace-heading">
        <h1 id="workspace-heading">Protected Workspace</h1>
        <p>
          Signed in as <strong>{currentUser.email}</strong>
        </p>

        <form onSubmit={this.handleCreateNote} className="card" noValidate>
          <h2>New Note</h2>
          <div className="input-field">
            <label htmlFor="note-title">Title</label>
            <input
              id="note-title"
              name="title"
              type="text"
              value={title}
              onChange={this.handleTitleChange}
              aria-invalid={hasErrors ? 'true' : undefined}
              aria-describedby={hasErrors ? 'note-errors' : undefined}
            />
          </div>
          <div className="input-field">
            <label htmlFor="note-body">Details</label>
            <textarea
              id="note-body"
              name="body"
              rows="3"
              value={body}
              onChange={this.handleBodyChange}
              aria-invalid={hasErrors ? 'true' : undefined}
              aria-describedby={hasErrors ? 'note-errors' : undefined}
            />
          </div>
          <div
            id="note-errors"
            className="errors"
            role="alert"
            aria-live="assertive"
            aria-atomic="true"
          >
            {errors.map(err => (
              <div key={err}>{err}</div>
            ))}
          </div>
          <button type="submit" className="btn" disabled={submitting}>
            {submitting ? 'Saving...' : 'Add Note'}
          </button>
        </form>

        <h2>Saved Notes</h2>
        {this.renderNotes()}
      </section>
    );
  }
}

Dashboard.propTypes = {
  addNote: PropTypes.func.isRequired,
  currentUser: PropTypes.shape({
    id: PropTypes.string.isRequired,
    email: PropTypes.string.isRequired
  }).isRequired,
  deleteNote: PropTypes.func.isRequired,
  workspaceData: PropTypes.shape({
    error: PropTypes.object,
    loading: PropTypes.bool,
    workspace: PropTypes.shape({
      notes: PropTypes.arrayOf(
        PropTypes.shape({
          id: PropTypes.string.isRequired,
          title: PropTypes.string.isRequired,
          body: PropTypes.string.isRequired
        })
      )
    })
  }).isRequired
};

export default graphql(workspaceQuery, { name: 'workspaceData' })(
  graphql(addNoteMutation, { name: 'addNote' })(
    graphql(deleteNoteMutation, { name: 'deleteNote' })(Dashboard)
  )
);
