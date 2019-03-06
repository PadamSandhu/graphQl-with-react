const { loadConfig } = require('./server/config');
const { createApp } = require('./server/server');

function startServer(overrides = {}) {
  const config = loadConfig(overrides);
  const app = createApp(Object.assign({}, config, overrides));
  return app.listen(config.port, () => {
    process.stdout.write(`GraphQL server listening on port ${config.port}\n`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  startServer
};
