const assert = require('assert');
const { JSDOM } = require('jsdom');
const { execute, validate } = require('graphql');
const { ApolloLink, Observable } = require('apollo-link');

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'http://localhost/'
});

global.window = dom.window;
global.document = dom.window.document;
Object.defineProperty(global, 'navigator', {
  value: dom.window.navigator,
  configurable: true
});
global.HTMLElement = dom.window.HTMLElement;
global.requestAnimationFrame = cb => setTimeout(cb, 0);
global.cancelAnimationFrame = id => clearTimeout(id);
dom.window.requestAnimationFrame = global.requestAnimationFrame;
dom.window.cancelAnimationFrame = global.cancelAnimationFrame;

const React = require('react');
const ReactDOM = require('react-dom');
const { act, Simulate } = require('react-dom/test-utils');
const { ApolloProvider } = require('react-apollo');
const { MemoryRouter, Route } = require('react-router-dom');

const schema = require('../server/schema/schema');
const { buildValidationRules } = require('../server/schema/validation');
const { formatGraphQLError } = require('../server/errors');
const { createAuthService } = require('../server/services/auth');
const {
  createInMemoryUserRepository
} = require('../server/repositories/userRepository');
const {
  createInMemoryWorkspaceRepository
} = require('../server/repositories/workspaceRepository');

const { createApolloClient, AppRoutes } = require('../client/index');
const AuthForm = require('../client/components/AuthForm').default;
const Header = require('../client/components/Header').default;
const LoginForm = require('../client/components/LoginForm').default;
const SignupForm = require('../client/components/SignupForm').default;
const Dashboard = require('../client/components/Dashboard').default;
const requireAuth = require('../client/components/requireAuth').default;

function createSchemaTestEnvironment() {
  const userRepository = createInMemoryUserRepository();
  const workspaceRepository = createInMemoryWorkspaceRepository();
  const authService = createAuthService({
    userRepository,
    bcryptRounds: 6
  });

  const sessionState = { currentUser: null };

  const link = new ApolloLink(operation => {
    return new Observable(observer => {
      const req = {
        user: sessionState.currentUser,
        logIn(user, cb) {
          sessionState.currentUser = user;
          req.user = user;
          cb(null);
        },
        logout() {
          sessionState.currentUser = null;
          req.user = null;
        },
        session: {
          destroy(cb) {
            sessionState.currentUser = null;
            cb(null);
          }
        }
      };

      const services = {
        authService,
        userRepository,
        workspaceRepository
      };
      req.services = services;

      const validationErrors = validate(
        schema,
        operation.query,
        buildValidationRules(5)
      );
      if (validationErrors.length > 0) {
        observer.next({
          errors: validationErrors.map(formatGraphQLError)
        });
        observer.complete();
        return;
      }

      Promise.resolve(
        execute(
          schema,
          operation.query,
          null,
          { req, services },
          operation.variables,
          operation.operationName
        )
      )
        .then(result => {
          const payload = { data: result.data };
          if (result.errors && result.errors.length > 0) {
            payload.errors = result.errors.map(formatGraphQLError);
          }
          observer.next(payload);
          observer.complete();
        })
        .catch(err => {
          observer.error(err);
        });
    });
  });

  return {
    client: createApolloClient(link),
    sessionState,
    authService
  };
}

function changeInput(element, value) {
  act(() => {
    element.value = value;
    Simulate.change(element, { target: { value } });
  });
}

function submitForm(formElement) {
  act(() => {
    Simulate.submit(formElement);
  });
}

function clickElement(element) {
  act(() => {
    Simulate.click(element);
  });
}

async function waitFor(checkFn, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    act(() => {});
    try {
      checkFn();
      return;
    } catch (err) {
      lastError = err;
    }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw lastError;
}

describe('React + Apollo Client authentication UI and route guards', () => {
  let container;
  let capturedWarnings;
  let originalWarn;
  let originalError;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    capturedWarnings = [];
    originalWarn = console.warn;
    originalError = console.error;

    console.warn = (...args) => {
      capturedWarnings.push(args.join(' '));
    };
    console.error = (...args) => {
      const message = args.join(' ');
      if (
        message.includes('componentWill') ||
        message.includes('UNSAFE_') ||
        message.includes('Invalid DOM')
      ) {
        capturedWarnings.push(message);
      }
    };
  });

  afterEach(() => {
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
    console.warn = originalWarn;
    console.error = originalError;
    assert.deepStrictEqual(
      capturedWarnings,
      [],
      `Unexpected React lifecycle or DOM warnings: ${capturedWarnings.join('\n')}`
    );
  });

  function mountRoutes(client, initialPath = '/') {
    const routerState = { location: null };
    act(() => {
      ReactDOM.render(
        React.createElement(
          ApolloProvider,
          { client },
          React.createElement(
            MemoryRouter,
            { initialEntries: [initialPath] },
            React.createElement(
              React.Fragment,
              null,
              React.createElement(AppRoutes),
              React.createElement(Route, {
                path: '*',
                render: ({ location }) => {
                  routerState.location = location;
                  return null;
                }
              })
            )
          )
        ),
        container
      );
    });
    return routerState;
  }

  it('defines zero deprecated React lifecycle methods across application components', () => {
    const GuardedSample = requireAuth(() => React.createElement('div'));
    const targets = [AuthForm, Header, LoginForm, SignupForm, Dashboard, GuardedSample];
    const deprecated = [
      'componentWillMount',
      'UNSAFE_componentWillMount',
      'componentWillReceiveProps',
      'UNSAFE_componentWillReceiveProps',
      'componentWillUpdate',
      'UNSAFE_componentWillUpdate'
    ];

    targets.forEach(ComponentClass => {
      const proto = ComponentClass && ComponentClass.prototype;
      if (proto) {
        deprecated.forEach(method => {
          assert.strictEqual(proto[method], undefined);
        });
      }
    });
  });

  it('redirects unauthenticated visitors from /dashboard to /login via requireAuth', async () => {
    const { client } = createSchemaTestEnvironment();
    const routerState = mountRoutes(client, '/dashboard');

    await waitFor(() => {
      assert.strictEqual(routerState.location.pathname, '/login');
    });

    assert.ok(container.textContent.includes('Log In'));
    assert.ok(!container.textContent.includes('Protected Workspace'));
  });

  it('announces signup validation errors accessibly and redirects to /dashboard on registration', async () => {
    const { client } = createSchemaTestEnvironment();
    const routerState = mountRoutes(client, '/signup');

    await waitFor(() => {
      assert.ok(container.querySelector('#signup-form-email'));
    });

    const emailInput = container.querySelector('#signup-form-email');
    const passwordInput = container.querySelector('#signup-form-password');
    const form = container.querySelector('form');

    changeInput(emailInput, 'invalid-email');
    changeInput(passwordInput, 'short');
    submitForm(form);

    await waitFor(() => {
      const alertBox = container.querySelector('#signup-form-errors');
      assert.strictEqual(alertBox.getAttribute('role'), 'alert');
      assert.strictEqual(alertBox.getAttribute('aria-live'), 'assertive');
      assert.ok(
        alertBox.textContent.includes('Please enter a valid email address.')
      );
      assert.strictEqual(emailInput.getAttribute('aria-invalid'), 'true');
    });
    assert.strictEqual(routerState.location.pathname, '/signup');

    changeInput(emailInput, 'Grace@Example.com');
    changeInput(passwordInput, 'grace-hopper-1952');
    submitForm(form);

    await waitFor(() => {
      assert.strictEqual(routerState.location.pathname, '/dashboard');
      assert.ok(container.textContent.includes('Protected Workspace'));
      assert.ok(container.textContent.includes('grace@example.com'));
      assert.ok(container.textContent.includes('Logout'));
    });
  });

  it('announces duplicate email conflicts on SignupForm without navigating', async () => {
    const { client, authService } = createSchemaTestEnvironment();
    await authService.signup({
      email: 'taken@example.com',
      password: 'existing-password-123',
      req: null
    });

    const routerState = mountRoutes(client, '/signup');
    await waitFor(() => {
      assert.ok(container.querySelector('#signup-form-email'));
    });

    changeInput(
      container.querySelector('#signup-form-email'),
      'TAKEN@Example.com'
    );
    changeInput(
      container.querySelector('#signup-form-password'),
      'another-password-123'
    );
    submitForm(container.querySelector('form'));

    await waitFor(() => {
      const alertBox = container.querySelector('#signup-form-errors');
      assert.ok(alertBox.textContent.includes('Email is already in use.'));
    });
    assert.strictEqual(routerState.location.pathname, '/signup');
  });

  it('supports login error recovery, workspace note CRUD, and optimistic logout redirect', async () => {
    const { client, authService } = createSchemaTestEnvironment();
    await authService.signup({
      email: 'linus@example.com',
      password: 'kernel-release-password',
      req: null
    });

    const routerState = mountRoutes(client, '/login');
    await waitFor(() => {
      assert.ok(container.querySelector('#login-form-email'));
    });

    const emailInput = container.querySelector('#login-form-email');
    const passwordInput = container.querySelector('#login-form-password');
    const loginForm = container.querySelector('form');

    changeInput(emailInput, 'linus@example.com');
    changeInput(passwordInput, 'wrong-password');
    submitForm(loginForm);

    await waitFor(() => {
      const loginAlert = container.querySelector('#login-form-errors');
      assert.ok(loginAlert.textContent.includes('Invalid credentials.'));
    });
    assert.strictEqual(routerState.location.pathname, '/login');

    changeInput(passwordInput, 'kernel-release-password');
    submitForm(loginForm);

    await waitFor(() => {
      assert.strictEqual(routerState.location.pathname, '/dashboard');
      assert.ok(container.textContent.includes('No workspace notes yet.'));
    });

    const titleInput = container.querySelector('#note-title');
    const bodyInput = container.querySelector('#note-body');
    const noteForm = container.querySelector('form');

    changeInput(titleInput, 'Apollo Cache Sync');
    changeInput(bodyInput, 'Verify CurrentUser and Workspace cache updates.');
    submitForm(noteForm);

    await waitFor(() => {
      assert.ok(container.textContent.includes('Apollo Cache Sync'));
      assert.ok(
        container.textContent.includes(
          'Verify CurrentUser and Workspace cache updates.'
        )
      );
    });

    const deleteBtn = container.querySelector('.btn-danger');
    assert.ok(deleteBtn);
    clickElement(deleteBtn);

    await waitFor(() => {
      assert.ok(container.textContent.includes('No workspace notes yet.'));
    });

    const logoutBtn = Array.from(container.querySelectorAll('button')).find(
      btn => btn.textContent === 'Logout'
    );
    assert.ok(logoutBtn);
    clickElement(logoutBtn);

    await waitFor(() => {
      assert.strictEqual(routerState.location.pathname, '/login');
      assert.ok(container.textContent.includes('Login'));
    });
  });
});
