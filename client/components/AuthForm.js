import React, { Component } from 'react';
import PropTypes from 'prop-types';

class AuthForm extends Component {
  constructor(props) {
    super(props);
    this.state = {
      email: '',
      password: ''
    };
    this.handleEmailChange = this.handleEmailChange.bind(this);
    this.handlePasswordChange = this.handlePasswordChange.bind(this);
    this.handleSubmit = this.handleSubmit.bind(this);
  }

  handleEmailChange(event) {
    this.setState({ email: event.target.value });
  }

  handlePasswordChange(event) {
    this.setState({ password: event.target.value });
  }

  handleSubmit(event) {
    event.preventDefault();
    if (this.props.submitting) {
      return;
    }
    this.props.onSubmit({
      email: this.state.email,
      password: this.state.password
    });
  }

  render() {
    const {
      errors,
      formId,
      mode,
      submitLabel,
      submitting
    } = this.props;
    const hasErrors = errors.length > 0;
    const emailInputId = `${formId}-email`;
    const passwordInputId = `${formId}-password`;
    const errorRegionId = `${formId}-errors`;

    return (
      <form onSubmit={this.handleSubmit} className="card" noValidate>
        <div className="input-field">
          <label htmlFor={emailInputId}>Email</label>
          <input
            id={emailInputId}
            name="email"
            type="email"
            autoComplete="email"
            required
            value={this.state.email}
            onChange={this.handleEmailChange}
            aria-invalid={hasErrors ? 'true' : undefined}
            aria-describedby={hasErrors ? errorRegionId : undefined}
          />
        </div>
        <div className="input-field">
          <label htmlFor={passwordInputId}>Password</label>
          <input
            id={passwordInputId}
            name="password"
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            value={this.state.password}
            onChange={this.handlePasswordChange}
            aria-invalid={hasErrors ? 'true' : undefined}
            aria-describedby={hasErrors ? errorRegionId : undefined}
          />
        </div>
        <div
          id={errorRegionId}
          className="errors"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
        >
          {errors.map(error => (
            <div key={error}>{error}</div>
          ))}
        </div>
        <button
          type="submit"
          className="btn"
          disabled={submitting}
          aria-busy={submitting ? 'true' : undefined}
        >
          {submitting ? 'Submitting...' : submitLabel}
        </button>
      </form>
    );
  }
}

AuthForm.propTypes = {
  errors: PropTypes.arrayOf(PropTypes.string),
  formId: PropTypes.string,
  mode: PropTypes.oneOf(['login', 'signup']),
  onSubmit: PropTypes.func.isRequired,
  submitLabel: PropTypes.string,
  submitting: PropTypes.bool
};

AuthForm.defaultProps = {
  errors: [],
  formId: 'auth-form',
  mode: 'login',
  submitLabel: 'Submit',
  submitting: false
};

export default AuthForm;
