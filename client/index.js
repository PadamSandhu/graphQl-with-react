import React from 'react';
import ReactDOM from 'react-dom';
import PropTypes from 'prop-types';
import ApolloClient from 'apollo-client';
import { InMemoryCache } from 'apollo-cache-inmemory';
import { createHttpLink } from 'apollo-link-http';
import { ApolloProvider } from 'react-apollo';
import { HashRouter, Route, Switch, Redirect } from 'react-router-dom';

import App from './components/App';
import Landing from './components/Landing';
import LoginForm from './components/LoginForm';
import SignupForm from './components/SignupForm';
import Dashboard from './components/Dashboard';
import requireAuth from './components/requireAuth';

const ProtectedDashboard = requireAuth(Dashboard);

export function createApolloClient(link) {
  return new ApolloClient({
    link:
      link ||
      createHttpLink({
        uri: '/graphql',
        credentials: 'same-origin'
      }),
    cache: new InMemoryCache({
      dataIdFromObject: object => (object && object.id ? `${object.__typename || 'Obj'}:${object.id}` : null)
    })
  });
}

export function AppRoutes() {
  return (
    <App>
      <Switch>
        <Route exact path="/" component={Landing} />
        <Route path="/login" component={LoginForm} />
        <Route path="/signup" component={SignupForm} />
        <Route path="/dashboard" component={ProtectedDashboard} />
        <Redirect to="/" />
      </Switch>
    </App>
  );
}

export function Root({ client }) {
  return (
    <ApolloProvider client={client}>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ApolloProvider>
  );
}

Root.propTypes = {
  client: PropTypes.object.isRequired
};

if (typeof document !== 'undefined') {
  const rootElement = document.getElementById('root');
  if (rootElement) {
    ReactDOM.render(<Root client={createApolloClient()} />, rootElement);
  }
}
