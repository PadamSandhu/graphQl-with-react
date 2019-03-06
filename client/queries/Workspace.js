import gql from 'graphql-tag';

export default gql`
  query Workspace {
    workspace {
      user {
        id
        email
      }
      notes {
        id
        title
        body
        createdAt
      }
    }
  }
`;
