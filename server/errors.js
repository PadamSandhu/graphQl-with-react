class AppError extends Error {
  constructor(message, code) {
    super(message);
    this.name = this.constructor.name;
    this.code = code || 'BAD_REQUEST';
    this.expose = true;
  }
}

class ValidationError extends AppError {
  constructor(message) {
    super(message, 'BAD_USER_INPUT');
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication required.') {
    super(message, 'UNAUTHENTICATED');
  }
}

class ConflictError extends AppError {
  constructor(message) {
    super(message, 'CONFLICT');
  }
}

class NotFoundError extends AppError {
  constructor(message) {
    super(message, 'NOT_FOUND');
  }
}

function formatGraphQLError(error) {
  const original = error && error.originalError;

  if (!original) {
    return {
      message: error.message,
      locations: error.locations,
      path: error.path,
      extensions: { code: 'GRAPHQL_VALIDATION_FAILED' }
    };
  }

  if (original.expose === true) {
    return {
      message: original.message,
      locations: error.locations,
      path: error.path,
      extensions: { code: original.code || 'BAD_REQUEST' }
    };
  }

  return {
    message: 'Internal server error.',
    locations: error.locations,
    path: error.path,
    extensions: { code: 'INTERNAL_SERVER_ERROR' }
  };
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  ConflictError,
  NotFoundError,
  formatGraphQLError
};
