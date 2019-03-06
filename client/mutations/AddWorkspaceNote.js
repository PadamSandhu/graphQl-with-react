import gql from 'graphql-tag';

export default gql`
  mutation AddWorkspaceNote($title: String, $body: String) {
    addWorkspaceNote(title: $title, body: $body) {
      id
      title
      body
      createdAt
    }
  }
`;
