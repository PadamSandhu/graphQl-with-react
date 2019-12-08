# GraphQL Workspace with React and Passport Sessions

Combines a number of technologies to provide a GraphQL server and client. The server is built with Express, express-graphql and Passport; sessions are stored in cookies (HttpOnly, SameSite=Lax). The client uses React 16.8 and Apollo Client 2. Tokens are not exposed in localStorage. Various measures, including limiting the depth of queries, ensure reasonable performance, for example when displaying notes relating to various tenants.

## Quick Start

```bash
cp .env.example .env
npm install
npm test
npm run build
npm start
```

## Scripts

| Script | Command |
| --- | --- |
| `npm start` | `NODE_ENV=production node index.js` |
| `npm run dev` | `nodemon index.js --ignore client --ignore test --ignore dist` |
| `npm run build` | `webpack --mode production` |
| `npm test` | `NODE_ENV=test mocha --require @babel/register --exit "test/**/*.test.js"` |

## Environment

```ini
PORT=4000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/graphql_workspace
SESSION_SECRET=replace-with-random-32-character-minimum-secret
COOKIE_SECURE=false
```

## License

MIT
