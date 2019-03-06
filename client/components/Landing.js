import React from 'react';
import PropTypes from 'prop-types';
import { graphql } from 'react-apollo';
import { Link } from 'react-router-dom';
import currentUserQuery from '../queries/CurrentUser';

function Landing({ data }) {
  const { loading, user } = data;

  return (
    <section className="card" aria-labelledby="landing-heading">
      <h1 id="landing-heading">Session-Authenticated GraphQL Workspace</h1>
      <p>
        Manage private workspace notes backed by an Express, Passport, and
        GraphQL API with Apollo Client cache synchronization.
      </p>
      {!loading &&
        (user ? (
          <Link to="/dashboard" className="btn">
            Open Workspace
          </Link>
        ) : (
          <Link to="/login" className="btn">
            Sign In to Continue
          </Link>
        ))}
    </section>
  );
}

Landing.propTypes = {
  data: PropTypes.shape({
    loading: PropTypes.bool,
    user: PropTypes.shape({
      id: PropTypes.string,
      email: PropTypes.string
    })
  }).isRequired
};

export default graphql(currentUserQuery)(Landing);
