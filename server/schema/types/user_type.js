const graphql = require('graphql');
const { AuthenticationError } = require('../../errors');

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

const UserType = new GraphQLObjectType({
  name: 'UserType',
  fields: () => {
    const WorkspaceType = require('./workspace_type');

    return {
      id: { type: GraphQLID },
      email: { type: GraphQLString },
      createdAt: { type: GraphQLString },
      workspace: {
        type: WorkspaceType,
        async resolve(parentValue, args, context) {
          const { req, services } = resolveContext(context);
          const currentUser = services.authService.assertAuthenticated(req);
          if (String(currentUser.id) !== String(parentValue.id)) {
            throw new AuthenticationError('Access denied.');
          }
          const notes = await services.workspaceRepository.listByOwner(
            currentUser.id
          );
          return {
            user: currentUser,
            notes
          };
        }
      }
    };
  }
});

module.exports = UserType;
