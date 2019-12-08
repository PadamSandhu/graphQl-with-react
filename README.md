# GraphQL Workspace with React and Passport Sessions

Back end using Express, `express-graphql` and Passport. Front end using React 16.8 and Apollo Client 2. All authenticated state held on server in `HttpOnly` cookies, `SameSite=Lax`, so not accessible to an XSS attack via `localStorage`. Max depth of GraphQL queries allowed is enforced to prevent excessively deep queries, for example on all notes under all tenants.

## Local Mongo & Webpack setup

Copy `.env.example` to `.env` and fill in at least `MONGODB_URI` and a 32 character `SESSION_SECRET`. If serving over HTTPS set `COOKIE_SECURE=true`. Test, start server on port 4000 with nodemon, or build front end, via `npm test`, `npm run dev` and `npm run build` respectively:

```bash
cp .env.example .env
npm install
npm test
npm run dev
```

For production, build the client bundle first (`npm run build && npm start`).

![GraphQL workspace schema, depth validation, and cookie session architecture](docs/architecture.svg)
