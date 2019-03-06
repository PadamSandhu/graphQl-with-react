import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { graphql } from 'react-apollo';
import { withRouter } from 'react-router-dom';
import currentUserQuery from '../queries/CurrentUser';

export default function requireAuth(WrappedComponent) {
  class RequireAuth extends Component {
    componentDidMount() {
      this.verifyAuthentication();
    }

    componentDidUpdate() {
      this.verifyAuthentication();
    }

    verifyAuthentication() {
      const { loading, user } = this.props.data;
      if (!loading && !user) {
        this.props.history.replace('/login');
      }
    }

    render() {
      const { loading, user } = this.props.data;
      if (loading) {
        return (
          <div role="status" aria-live="polite">
            Checking session...
          </div>
        );
      }

      if (!user) {
        return null;
      }

      return <WrappedComponent {...this.props} currentUser={user} />;
    }
  }

  RequireAuth.propTypes = {
    data: PropTypes.shape({
      loading: PropTypes.bool,
      user: PropTypes.shape({
        id: PropTypes.string,
        email: PropTypes.string
      })
    }).isRequired,
    history: PropTypes.shape({
      replace: PropTypes.func.isRequired
    }).isRequired
  };

  return withRouter(graphql(currentUserQuery)(RequireAuth));
}
