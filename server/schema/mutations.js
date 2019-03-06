const graphql = require('graphql');
const UserType = require('./types/user_type');
const WorkspaceNoteType = require('./types/workspace_note_type');

const {
  GraphQLObjectType,
  GraphQLString,
  GraphQLID
} = graphql;

function resolveContext(context) {
  const req = context && context.req ? context.req : context;
  const services = (context && context.services) || (req && req.services);
  return { req, services };
}

const mutation = new GraphQLObjectType({
  name: 'Mutation',
  fields: {
    signup: {
      type: UserType,
      args: {
        email: { type: GraphQLString },
        password: { type: GraphQLString }
      },
      resolve(parentValue, { email, password }, context) {
        const { req, services } = resolveContext(context);
        return services.authService.signup({ email, password, req });
      }
    },
    login: {
      type: UserType,
      args: {
        email: { type: GraphQLString },
        password: { type: GraphQLString }
      },
      resolve(parentValue, { email, password }, context) {
        const { req, services } = resolveContext(context);
        return services.authService.login({ email, password, req });
      }
    },
    logout: {
      type: UserType,
      resolve(parentValue, args, context) {
        const { req, services } = resolveContext(context);
        return services.authService.logout(req);
      }
    },
    addWorkspaceNote: {
      type: WorkspaceNoteType,
      args: {
        title: { type: GraphQLString },
        body: { type: GraphQLString }
      },
      resolve(parentValue, { title, body }, context) {
        const { req, services } = resolveContext(context);
        const currentUser = services.authService.assertAuthenticated(req);
        return services.workspaceRepository.createNote({
          ownerId: currentUser.id,
          title,
          body
        });
      }
    },
    deleteWorkspaceNote: {
      type: WorkspaceNoteType,
      args: {
        id: { type: GraphQLID }
      },
      resolve(parentValue, { id }, context) {
        const { req, services } = resolveContext(context);
        const currentUser = services.authService.assertAuthenticated(req);
        return services.workspaceRepository.deleteNote({
          ownerId: currentUser.id,
          noteId: id
        });
      }
    }
  }
});

module.exports = mutation;
