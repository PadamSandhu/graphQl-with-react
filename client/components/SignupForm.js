import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { graphql } from 'react-apollo';
import { withRouter } from 'react-router-dom';
import AuthForm from './AuthForm';
import signupMutation from '../mutations/Signup';
import currentUserQuery from '../queries/CurrentUser';
import { extractErrorMessages } from '../utils/errors';

class SignupForm extends Component {
  constructor(props) {
    super(props);
    this.state = {
      errors: [],
      submitting: false
    };
    this._isMounted = false;
    this.handleSubmit = this.handleSubmit.bind(this);
  }

  componentDidMount() {
    this._isMounted = true;
    if (this.props.data && this.props.data.user) {
      this.props.history.replace('/dashboard');
    }
  }

  componentDidUpdate(prevProps) {
    const hadUser = Boolean(prevProps.data && prevProps.data.user);
    const hasUser = Boolean(this.props.data && this.props.data.user);
    if (!hadUser && hasUser) {
      this.props.history.replace('/dashboard');
    }
  }

  componentWillUnmount() {
    this._isMounted = false;
  }

  handleSubmit({ email, password }) {
    this.setState({ errors: [], submitting: true });

    return this.props
      .mutate({
        variables: { email, password },
        update: (cache, { data }) => {
          if (data && data.signup) {
            cache.writeQuery({
              query: currentUserQuery,
              data: { user: data.signup }
            });
          }
        },
        refetchQueries: [{ query: currentUserQuery }]
      })
      .then(() => {
        if (this._isMounted) {
          this.setState({ submitting: false });
        }
      })
      .catch(error => {
        if (this._isMounted) {
          this.setState({
            errors: extractErrorMessages(error),
            submitting: false
          });
        }
      });
  }

  render() {
    return (
      <section aria-labelledby="signup-heading">
        <h1 id="signup-heading">Sign Up</h1>
        <AuthForm
          formId="signup-form"
          mode="signup"
          submitLabel="Create Account"
          errors={this.state.errors}
          submitting={this.state.submitting}
          onSubmit={this.handleSubmit}
        />
      </section>
    );
  }
}

SignupForm.propTypes = {
  data: PropTypes.shape({
    user: PropTypes.shape({
      id: PropTypes.string,
      email: PropTypes.string
    })
  }).isRequired,
  history: PropTypes.shape({
    replace: PropTypes.func.isRequired
  }).isRequired,
  mutate: PropTypes.func.isRequired
};

export default withRouter(
  graphql(currentUserQuery)(graphql(signupMutation)(SignupForm))
);
