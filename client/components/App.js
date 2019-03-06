import React from 'react';
import PropTypes from 'prop-types';
import Header from './Header';

function App({ children }) {
  return (
    <div>
      <Header />
      <main className="container">{children}</main>
    </div>
  );
}

App.propTypes = {
  children: PropTypes.node
};

App.defaultProps = {
  children: null
};

export default App;
