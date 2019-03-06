const graphql = require('graphql');
const WorkspaceNoteType = require('./workspace_note_type');

const {
  GraphQLObjectType,
  GraphQLList,
  GraphQLNonNull
} = graphql;

const WorkspaceType = new GraphQLObjectType({
  name: 'WorkspaceType',
  fields: () => {
    const UserType = require('./user_type');

    return {
      user: { type: new GraphQLNonNull(UserType) },
      notes: {
        type: new GraphQLNonNull(
          new GraphQLList(new GraphQLNonNull(WorkspaceNoteType))
        )
      }
    };
  }
});

module.exports = WorkspaceType;
