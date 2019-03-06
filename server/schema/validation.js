const { GraphQLError, Kind, specifiedRules } = require('graphql');

function createDepthLimitRule(maxDepth = 5) {
  return function DepthLimitRule(validationContext) {
    const definitions = validationContext.getDocument().definitions;
    const fragments = Object.create(null);

    definitions.forEach(def => {
      if (def.kind === Kind.FRAGMENT_DEFINITION) {
        fragments[def.name.value] = def;
      }
    });

    function inspectSelectionSet(
      selectionSet,
      currentDepth,
      visitedFragments,
      operationNode
    ) {
      if (!selectionSet || !selectionSet.selections) {
        return;
      }

      selectionSet.selections.forEach(selection => {
        if (selection.kind === Kind.FIELD) {
          const fieldName = selection.name.value;
          if (fieldName === '__schema' || fieldName === '__type') {
            return;
          }

          const nextDepth = currentDepth + 1;
          if (nextDepth > maxDepth) {
            validationContext.reportError(
              new GraphQLError(
                `Query depth ${nextDepth} exceeds maximum allowed depth of ${maxDepth}.`,
                [selection, operationNode].filter(Boolean)
              )
            );
            return;
          }

          inspectSelectionSet(
            selection.selectionSet,
            nextDepth,
            visitedFragments,
            operationNode
          );
        } else if (selection.kind === Kind.INLINE_FRAGMENT) {
          inspectSelectionSet(
            selection.selectionSet,
            currentDepth,
            visitedFragments,
            operationNode
          );
        } else if (selection.kind === Kind.FRAGMENT_SPREAD) {
          const fragmentName = selection.name.value;
          if (visitedFragments.has(fragmentName)) {
            return;
          }
          const fragment = fragments[fragmentName];
          if (fragment) {
            const nextVisited = new Set(visitedFragments);
            nextVisited.add(fragmentName);
            inspectSelectionSet(
              fragment.selectionSet,
              currentDepth,
              nextVisited,
              operationNode
            );
          }
        }
      });
    }

    return {
      OperationDefinition(node) {
        inspectSelectionSet(node.selectionSet, 0, new Set(), node);
      }
    };
  };
}

function buildValidationRules(maxDepth = 5) {
  return specifiedRules.concat([createDepthLimitRule(maxDepth)]);
}

module.exports = {
  createDepthLimitRule,
  buildValidationRules
};
