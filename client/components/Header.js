import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { graphql } from 'react-apollo';
import { Link } from 'react-router-dom';
import currentUserQuery from '../queries/CurrentUser';
import logoutMutation from '../mutations/Logout';

class Header extends Component {
  constructor(props) {
    super(props);
    this.handleLogoutClick = this.handleLogoutClick.bind(this);
  }

  handleLogoutClick() {
    const currentUser = (this.props.data && this.props.data.user) || null;
    this.props
      .mutate({
        optimisticResponse: {
          __typename: 'Mutation',
          logout: currentUser
            ? {
                __typename: 'UserType',
                id: currentUser.id,
                email: currentUser.email
              }
            : null
        },
        update: cache => {
          cache.writeQuery({
            query: currentUserQuery,
            data: { user: null }
          });
        },
        refetchQueries: [{ query: currentUserQuery }]
      })
      .catch(() => {});
  }

  renderNavigationItems() {
    const { loading, user } = this.props.data;
    if (loading) {
      return null;
    }

    if (user) {
      return (
        <React.Fragment>
          <li>
            <Link to="/dashboard">Workspace</Link>
          </li>
          <li>
            <span className="user-email">{user.email}</span>
          </li>
          <li>
            <button
              type="button"
              className="link-button"
              onClick={this.handleLogoutClick}
            >
              Logout
            </button>
          </li>
        </React.Fragment>
      );
    }

    return (
      <React.Fragment>
        <li>
          <Link to="/signup">Signup</Link>
        </li>
        <li>
          <Link to="/login">Login</Link>
        </li>
      </React.Fragment>
    );
  }

  render() {
    return (
      <header className="site-header">
        <nav className="nav-wrapper" aria-label="Primary">
          <Link to="/" className="brand-logo">
            GraphQL Workspace
          </Link>
          <ul className="nav-links">{this.renderNavigationItems()}</ul>
        </nav>
      </header>
    );
  }
}

Header.propTypes = {
  data: PropTypes.shape({
    loading: PropTypes.bool,
    user: PropTypes.shape({
      id: PropTypes.string,
      email: PropTypes.string
    })
  }).isRequired,
  mutate: PropTypes.func.isRequired
};

export default graphql(logoutMutation)(graphql(currentUserQuery)(Header));
