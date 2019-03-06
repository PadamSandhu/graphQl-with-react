const DEV_FALLBACK_SECRET = 'dev-only-graphql-workspace-session-secret-key';

function parsePort(rawPort) {
  if (rawPort === undefined || rawPort === '') {
    return 4000;
  }
  const parsed = Number(rawPort);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535.');
  }
  return parsed;
}

function loadConfig(overrides = {}) {
  const env = overrides.env || process.env.NODE_ENV || 'development';
  const isProduction = env === 'production';
  const rawSecret =
    overrides.sessionSecret !== undefined
      ? overrides.sessionSecret
      : process.env.SESSION_SECRET;
  const trimmedSecret = typeof rawSecret === 'string' ? rawSecret.trim() : '';

  if (isProduction && trimmedSecret.length < 32) {
    throw new Error(
      'SESSION_SECRET must be set to at least 32 characters in production.'
    );
  }

  const rawMongoUri =
    overrides.mongoUri !== undefined
      ? overrides.mongoUri
      : process.env.MONGODB_URI;
  const mongoUri =
    typeof rawMongoUri === 'string' && rawMongoUri.trim().length > 0
      ? rawMongoUri.trim()
      : null;

  const cookieSecure =
    overrides.cookieSecure !== undefined
      ? Boolean(overrides.cookieSecure)
      : process.env.COOKIE_SECURE !== undefined
        ? process.env.COOKIE_SECURE === 'true'
        : isProduction;

  return {
    env,
    isProduction,
    port: parsePort(
      overrides.port !== undefined ? overrides.port : process.env.PORT
    ),
    mongoUri,
    sessionSecret: trimmedSecret || DEV_FALLBACK_SECRET,
    cookieSecure,
    bcryptRounds: overrides.bcryptRounds || (env === 'test' ? 6 : 10),
    maxQueryDepth: overrides.maxQueryDepth || 5
  };
}

module.exports = { loadConfig };
