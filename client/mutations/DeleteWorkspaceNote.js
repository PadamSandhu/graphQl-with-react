import gql from 'graphql-tag';

export default gql`
  mutation DeleteWorkspaceNote($id: ID) {
    deleteWorkspaceNote(id: $id) {
      id
    }
  }
`;
