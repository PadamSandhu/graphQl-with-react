const graphql = require('graphql');
const UserType = require('./user_type');
const WorkspaceType = require('./workspace_type');

const { GraphQLObjectType } = graphql;

function resolveContext(context) {
  const req = context && context.req ? context.req : context;
  const services = (context && context.services) || (req && req.services);
  return { req, services };
}

const RootQueryType = new GraphQLObjectType({
  name: 'RootQueryType',
  fields: {
    user: {
      type: UserType,
      resolve(parentValue, args, context) {
        const { req } = resolveContext(context);
        return (req && req.user) || null;
      }
    },
    workspace: {
      type: WorkspaceType,
      async resolve(parentValue, args, context) {
        const { req, services } = resolveContext(context);
        const currentUser = services.authService.assertAuthenticated(req);
        const notes = await services.workspaceRepository.listByOwner(
          currentUser.id
        );
        return {
          user: currentUser,
          notes
        };
      }
    }
  }
});

module.exports = RootQueryType;
