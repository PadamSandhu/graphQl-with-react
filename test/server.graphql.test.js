const assert = require('assert');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { createApp } = require('../server/server');
const {
  createInMemoryUserRepository,
  createMongooseUserRepository
} = require('../server/repositories/userRepository');
const {
  createInMemoryWorkspaceRepository
} = require('../server/repositories/workspaceRepository');

const SIGNUP_MUTATION = `
  mutation Signup($email: String, $password: String) {
    signup(email: $email, password: $password) {
      id
      email
      createdAt
    }
  }
`;

const LOGIN_MUTATION = `
  mutation Login($email: String, $password: String) {
    login(email: $email, password: $password) {
      id
      email
    }
  }
`;

const LOGOUT_MUTATION = `
  mutation Logout {
    logout {
      id
      email
    }
  }
`;

const CURRENT_USER_QUERY = `
  query CurrentUser {
    user {
      id
      email
    }
  }
`;

const WORKSPACE_QUERY = `
  query Workspace {
    workspace {
      user {
        id
        email
      }
      notes {
        id
        title
        body
        createdAt
      }
    }
  }
`;

const ADD_NOTE_MUTATION = `
  mutation AddWorkspaceNote($title: String, $body: String) {
    addWorkspaceNote(title: $title, body: $body) {
      id
      title
      body
      createdAt
    }
  }
`;

const DELETE_NOTE_MUTATION = `
  mutation DeleteWorkspaceNote($id: ID) {
    deleteWorkspaceNote(id: $id) {
      id
      title
    }
  }
`;

function sendGraphQL(agent, query, variables = {}) {
  return agent
    .post('/graphql')
    .set('Content-Type', 'application/json')
    .send({ query, variables });
}

describe('GraphQL authentication and workspace API', () => {
  describe('environment configuration and production hardening', () => {
    it('requires a 32+ character SESSION_SECRET in production', () => {
      assert.throws(() => {
        createApp({
          env: 'production',
          sessionSecret: 'too-short'
        });
      }, /SESSION_SECRET must be set to at least 32 characters in production/);
    });

    it('disables GraphiQL in production while allowing it in development', async () => {
      const prodApp = createApp({
        env: 'production',
        sessionSecret: 'a'.repeat(40),
        cookieSecure: false
      });
      const devApp = createApp({
        env: 'test',
        enableWebpack: false
      });

      const prodRes = await request(prodApp)
        .get('/graphql?query=%7Buser%7Bid%7D%7D')
        .set('Accept', 'text/html');
      assert.strictEqual(prodRes.status, 200);
      assert.ok(
        !String(prodRes.headers['content-type']).includes('text/html'),
        'expected JSON response rather than GraphiQL HTML in production'
      );

      const devRes = await request(devApp)
        .get('/graphql')
        .set('Accept', 'text/html');
      assert.strictEqual(devRes.status, 200);
      assert.ok(String(devRes.headers['content-type']).includes('text/html'));
      assert.strictEqual(prodRes.headers['x-powered-by'], undefined);
    });
  });

  describe('signup, normalized emails, and async password hashing', () => {
    it('creates a normalized lowercase user, hashes password with bcrypt, and establishes a session', async () => {
      const userRepository = createInMemoryUserRepository();
      const app = createApp({
        env: 'test',
        userRepository,
        workspaceRepository: createInMemoryWorkspaceRepository()
      });
      const agent = request.agent(app);

      const signupRes = await sendGraphQL(agent, SIGNUP_MUTATION, {
        email: '  Alice.Engineer@Example.COM  ',
        password: 'correct-horse-battery'
      });

      assert.strictEqual(signupRes.status, 200);
      assert.strictEqual(signupRes.body.errors, undefined);
      assert.strictEqual(
        signupRes.body.data.signup.email,
        'alice.engineer@example.com'
      );
      assert.ok(signupRes.body.data.signup.id);

      const setCookie = signupRes.headers['set-cookie'];
      assert.ok(Array.isArray(setCookie) && setCookie.length > 0);
      assert.ok(setCookie[0].includes('HttpOnly'));

      const stored = await userRepository.findByEmail(
        'ALICE.ENGINEER@EXAMPLE.COM'
      );
      assert.ok(stored);
      assert.notStrictEqual(stored.passwordHash, 'correct-horse-battery');
      assert.ok(stored.passwordHash.startsWith('$2'));
      const matches = await bcrypt.compare(
        'correct-horse-battery',
        stored.passwordHash
      );
      assert.strictEqual(matches, true);

      const sessionRes = await sendGraphQL(agent, CURRENT_USER_QUERY);
      assert.deepStrictEqual(sessionRes.body.data.user, {
        id: signupRes.body.data.signup.id,
        email: 'alice.engineer@example.com'
      });
    });

    it('rejects duplicate email registration regardless of letter casing', async () => {
      const app = createApp({ env: 'test' });
      const firstAgent = request.agent(app);
      const secondAgent = request.agent(app);

      await sendGraphQL(firstAgent, SIGNUP_MUTATION, {
        email: 'duplicate@example.com',
        password: 'secure-password-1'
      });

      const dupRes = await sendGraphQL(secondAgent, SIGNUP_MUTATION, {
        email: 'DUPLICATE@Example.com',
        password: 'secure-password-2'
      });

      assert.strictEqual(dupRes.body.data.signup, null);
      assert.strictEqual(dupRes.body.errors.length, 1);
      assert.strictEqual(
        dupRes.body.errors[0].message,
        'Email is already in use.'
      );
      assert.strictEqual(dupRes.body.errors[0].extensions.code, 'CONFLICT');
    });

    it('translates Mongoose E11000 duplicate index errors into user-safe CONFLICT errors', async () => {
      const fakeMongooseModel = {
        findOne() {
          return {
            async exec() {
              return null;
            }
          };
        },
        async create() {
          const duplicateKeyError = new Error(
            'E11000 duplicate key error collection: graphql_workspace.users index: email_1'
          );
          duplicateKeyError.code = 11000;
          throw duplicateKeyError;
        }
      };

      const app = createApp({
        env: 'test',
        userRepository: createMongooseUserRepository(fakeMongooseModel),
        workspaceRepository: createInMemoryWorkspaceRepository()
      });

      const res = await sendGraphQL(request(app), SIGNUP_MUTATION, {
        email: 'race@example.com',
        password: 'valid-password-123'
      });

      assert.strictEqual(res.body.data.signup, null);
      assert.strictEqual(res.body.errors[0].message, 'Email is already in use.');
      assert.strictEqual(res.body.errors[0].extensions.code, 'CONFLICT');
      assert.ok(!JSON.stringify(res.body).includes('E11000'));
    });

    it('validates missing credentials, malformed emails, and short passwords', async () => {
      const app = createApp({ env: 'test' });
      const agent = request.agent(app);

      const missingRes = await sendGraphQL(agent, SIGNUP_MUTATION, {
        email: '',
        password: ''
      });
      assert.strictEqual(
        missingRes.body.errors[0].message,
        'Email and password are required.'
      );
      assert.strictEqual(
        missingRes.body.errors[0].extensions.code,
        'BAD_USER_INPUT'
      );

      const invalidEmailRes = await sendGraphQL(agent, SIGNUP_MUTATION, {
        email: 'not-an-email',
        password: 'valid-password-123'
      });
      assert.strictEqual(
        invalidEmailRes.body.errors[0].message,
        'Please enter a valid email address.'
      );

      const shortPasswordRes = await sendGraphQL(agent, SIGNUP_MUTATION, {
        email: 'valid@example.com',
        password: 'short'
      });
      assert.strictEqual(
        shortPasswordRes.body.errors[0].message,
        'Password must be at least 8 characters.'
      );
    });
  });

  describe('login, wrong password rejection, user query, and logout', () => {
    it('supports full signup -> logout -> login lifecycle with case-insensitive email lookup', async () => {
      const app = createApp({ env: 'test' });
      const agent = request.agent(app);

      const unauthUserRes = await sendGraphQL(agent, CURRENT_USER_QUERY);
      assert.strictEqual(unauthUserRes.body.data.user, null);

      const signupRes = await sendGraphQL(agent, SIGNUP_MUTATION, {
        email: 'member@example.com',
        password: 'strong-password-99'
      });
      const userId = signupRes.body.data.signup.id;

      const logoutRes = await sendGraphQL(agent, LOGOUT_MUTATION);
      assert.deepStrictEqual(logoutRes.body.data.logout, {
        id: userId,
        email: 'member@example.com'
      });

      const afterLogoutRes = await sendGraphQL(agent, CURRENT_USER_QUERY);
      assert.strictEqual(afterLogoutRes.body.data.user, null);

      const loginRes = await sendGraphQL(agent, LOGIN_MUTATION, {
        email: '  MEMBER@EXAMPLE.COM ',
        password: 'strong-password-99'
      });
      assert.strictEqual(loginRes.body.errors, undefined);
      assert.deepStrictEqual(loginRes.body.data.login, {
        id: userId,
        email: 'member@example.com'
      });

      const afterLoginRes = await sendGraphQL(agent, CURRENT_USER_QUERY);
      assert.deepStrictEqual(afterLoginRes.body.data.user, {
        id: userId,
        email: 'member@example.com'
      });
    });

    it('rejects wrong passwords and unknown emails with uniform UNAUTHENTICATED errors', async () => {
      const app = createApp({ env: 'test' });
      const setupAgent = request.agent(app);
      await sendGraphQL(setupAgent, SIGNUP_MUTATION, {
        email: 'known@example.com',
        password: 'expected-password'
      });

      const loginAgent = request.agent(app);
      const wrongPassRes = await sendGraphQL(loginAgent, LOGIN_MUTATION, {
        email: 'known@example.com',
        password: 'wrong-password'
      });
      assert.strictEqual(wrongPassRes.body.data.login, null);
      assert.strictEqual(
        wrongPassRes.body.errors[0].message,
        'Invalid credentials.'
      );
      assert.strictEqual(
        wrongPassRes.body.errors[0].extensions.code,
        'UNAUTHENTICATED'
      );

      const unknownEmailRes = await sendGraphQL(loginAgent, LOGIN_MUTATION, {
        email: 'nobody@example.com',
        password: 'expected-password'
      });
      assert.strictEqual(unknownEmailRes.body.data.login, null);
      assert.strictEqual(
        unknownEmailRes.body.errors[0].message,
        'Invalid credentials.'
      );
      assert.strictEqual(
        unknownEmailRes.body.errors[0].extensions.code,
        'UNAUTHENTICATED'
      );

      const checkSession = await sendGraphQL(loginAgent, CURRENT_USER_QUERY);
      assert.strictEqual(checkSession.body.data.user, null);
    });
  });

  describe('protected workspace GraphQL resolvers and tenant isolation', () => {
    it('blocks unauthenticated access to workspace queries and mutations', async () => {
      const app = createApp({ env: 'test' });
      const anonAgent = request.agent(app);

      const queryRes = await sendGraphQL(anonAgent, WORKSPACE_QUERY);
      assert.strictEqual(queryRes.body.data.workspace, null);
      assert.strictEqual(
        queryRes.body.errors[0].extensions.code,
        'UNAUTHENTICATED'
      );

      const addRes = await sendGraphQL(anonAgent, ADD_NOTE_MUTATION, {
        title: 'Unauthorized',
        body: 'Should fail'
      });
      assert.strictEqual(addRes.body.data.addWorkspaceNote, null);
      assert.strictEqual(
        addRes.body.errors[0].extensions.code,
        'UNAUTHENTICATED'
      );

      const delRes = await sendGraphQL(anonAgent, DELETE_NOTE_MUTATION, {
        id: 'note_0001'
      });
      assert.strictEqual(delRes.body.data.deleteWorkspaceNote, null);
      assert.strictEqual(
        delRes.body.errors[0].extensions.code,
        'UNAUTHENTICATED'
      );
    });

    it('isolates workspace notes per authenticated user and validates note payloads', async () => {
      const app = createApp({ env: 'test' });
      const alice = request.agent(app);
      const bob = request.agent(app);

      await sendGraphQL(alice, SIGNUP_MUTATION, {
        email: 'alice@example.com',
        password: 'alice-password-123'
      });
      await sendGraphQL(bob, SIGNUP_MUTATION, {
        email: 'bob@example.com',
        password: 'bob-password-123'
      });

      const invalidNoteRes = await sendGraphQL(alice, ADD_NOTE_MUTATION, {
        title: '   ',
        body: 'Valid body'
      });
      assert.strictEqual(
        invalidNoteRes.body.errors[0].extensions.code,
        'BAD_USER_INPUT'
      );

      const createdNoteRes = await sendGraphQL(alice, ADD_NOTE_MUTATION, {
        title: 'Q1 Schema Migration',
        body: 'Lock session cookie attributes and depth limits.'
      });
      const noteId = createdNoteRes.body.data.addWorkspaceNote.id;
      assert.strictEqual(
        createdNoteRes.body.data.addWorkspaceNote.title,
        'Q1 Schema Migration'
      );

      const bobWorkspace = await sendGraphQL(bob, WORKSPACE_QUERY);
      assert.deepStrictEqual(bobWorkspace.body.data.workspace.notes, []);

      const crossDelete = await sendGraphQL(bob, DELETE_NOTE_MUTATION, {
        id: noteId
      });
      assert.strictEqual(crossDelete.body.data.deleteWorkspaceNote, null);
      assert.strictEqual(
        crossDelete.body.errors[0].extensions.code,
        'NOT_FOUND'
      );

      const aliceWorkspace = await sendGraphQL(alice, WORKSPACE_QUERY);
      assert.strictEqual(aliceWorkspace.body.data.workspace.notes.length, 1);

      const ownDelete = await sendGraphQL(alice, DELETE_NOTE_MUTATION, {
        id: noteId
      });
      assert.strictEqual(ownDelete.body.data.deleteWorkspaceNote.id, noteId);

      const emptyAfterDelete = await sendGraphQL(alice, WORKSPACE_QUERY);
      assert.deepStrictEqual(emptyAfterDelete.body.data.workspace.notes, []);
    });
  });

  describe('query validation and internal error sanitization', () => {
    it('enforces GraphQL schema validation and maximum query depth limits', async () => {
      const app = createApp({ env: 'test', maxQueryDepth: 5 });
      const agent = request.agent(app);

      const unknownFieldRes = await sendGraphQL(
        agent,
        '{ user { id passwordHash } }'
      );
      assert.strictEqual(unknownFieldRes.status, 400);
      assert.strictEqual(
        unknownFieldRes.body.errors[0].extensions.code,
        'GRAPHQL_VALIDATION_FAILED'
      );

      const deepQuery = `
        query TooDeep {
          user {
            workspace {
              user {
                workspace {
                  user {
                    email
                  }
                }
              }
            }
          }
        }
      `;
      const deepRes = await sendGraphQL(agent, deepQuery);
      assert.strictEqual(deepRes.status, 400);
      assert.ok(
        deepRes.body.errors[0].message.includes(
          'Query depth 6 exceeds maximum allowed depth of 5.'
        )
      );
      assert.strictEqual(
        deepRes.body.errors[0].extensions.code,
        'GRAPHQL_VALIDATION_FAILED'
      );
    });

    it('masks unexpected repository driver failures without leaking internal messages or stack traces', async () => {
      const brokenUserRepository = {
        async findById() {
          return null;
        },
        async findByEmail() {
          throw new Error(
            'MongoNetworkError: failed to connect to server [10.0.4.19:27017] on first connect'
          );
        },
        async create() {
          throw new Error('Unexpected storage failure');
        }
      };

      const app = createApp({
        env: 'test',
        userRepository: brokenUserRepository,
        workspaceRepository: createInMemoryWorkspaceRepository()
      });

      const res = await sendGraphQL(request(app), SIGNUP_MUTATION, {
        email: 'user@example.com',
        password: 'valid-password-123'
      });

      assert.strictEqual(res.body.data.signup, null);
      assert.strictEqual(res.body.errors.length, 1);
      assert.strictEqual(res.body.errors[0].message, 'Internal server error.');
      assert.strictEqual(
        res.body.errors[0].extensions.code,
        'INTERNAL_SERVER_ERROR'
      );
      assert.strictEqual(res.body.errors[0].stack, undefined);
      assert.ok(!JSON.stringify(res.body).includes('MongoNetworkError'));
      assert.ok(!JSON.stringify(res.body).includes('10.0.4.19'));
    });
  });
});
