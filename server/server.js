const path = require('path');
const express = require('express');
const expressGraphQL = require('express-graphql');
const mongoose = require('mongoose');
const session = require('express-session');
const connectMongo = require('connect-mongo');
const models = require('./models');
const schema = require('./schema/schema');
const { buildValidationRules } = require('./schema/validation');
const { loadConfig } = require('./config');
const { formatGraphQLError } = require('./errors');
const { createAuthService } = require('./services/auth');
const {
  createInMemoryUserRepository,
  createMongooseUserRepository
} = require('./repositories/userRepository');
const {
  createInMemoryWorkspaceRepository,
  createMongooseWorkspaceRepository
} = require('./repositories/workspaceRepository');

const MongoStore = connectMongo(session);

function connectDatabase(mongoUri) {
  mongoose.Promise = global.Promise;
  if (mongoose.connection.readyState === 0) {
    mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useCreateIndex: true
    });
  }
  return mongoose.connection;
}

function createRepositories(config, overrides) {
  if (overrides.userRepository && overrides.workspaceRepository) {
    return {
      userRepository: overrides.userRepository,
      workspaceRepository: overrides.workspaceRepository,
      sessionStore: overrides.sessionStore || undefined
    };
  }

  if (config.mongoUri) {
    const mongooseConnection = connectDatabase(config.mongoUri);
    return {
      userRepository:
        overrides.userRepository || createMongooseUserRepository(models.User),
      workspaceRepository:
        overrides.workspaceRepository ||
        createMongooseWorkspaceRepository(models.WorkspaceNote),
      sessionStore:
        overrides.sessionStore ||
        new MongoStore({
          mongooseConnection
        })
    };
  }

  return {
    userRepository: overrides.userRepository || createInMemoryUserRepository(),
    workspaceRepository:
      overrides.workspaceRepository || createInMemoryWorkspaceRepository(),
    sessionStore: overrides.sessionStore || undefined
  };
}

function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const app = express();
  const {
    userRepository,
    workspaceRepository,
    sessionStore
  } = createRepositories(config, overrides);

  const authService = createAuthService({
    userRepository,
    bcryptRounds: config.bcryptRounds
  });

  app.disable('x-powered-by');
  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(express.json({ limit: '100kb' }));

  const sessionOptions = {
    name: 'sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: 24 * 60 * 60 * 1000
    }
  };

  if (sessionStore) {
    sessionOptions.store = sessionStore;
  }

  app.use(session(sessionOptions));
  app.use(authService.passport.initialize());
  app.use(authService.passport.session());

  const services = {
    authService,
    userRepository,
    workspaceRepository
  };

  app.use((req, res, next) => {
    req.services = services;
    next();
  });

  const validationRules = buildValidationRules(config.maxQueryDepth);

  app.use(
    '/graphql',
    expressGraphQL(req => ({
      schema,
      context: { req, services },
      graphiql: !config.isProduction,
      validationRules,
      customFormatErrorFn: formatGraphQLError
    }))
  );

  const shouldEnableWebpack =
    overrides.enableWebpack !== undefined
      ? Boolean(overrides.enableWebpack)
      : config.env === 'development';

  if (shouldEnableWebpack) {
    const webpackMiddleware = require('webpack-dev-middleware');
    const webpack = require('webpack');
    const webpackConfig = require('../webpack.config');
    app.use(
      webpackMiddleware(webpack(webpackConfig), {
        publicPath: webpackConfig.output.publicPath,
        stats: 'minimal'
      })
    );
  } else if (config.isProduction) {
    const distPath = path.resolve(__dirname, '../dist');
    app.use(express.static(distPath));
  }

  app.locals.services = services;
  app.locals.config = config;

  return app;
}

module.exports = {
  createApp
};
