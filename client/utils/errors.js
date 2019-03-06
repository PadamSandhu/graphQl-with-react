export function extractErrorMessages(error) {
  if (!error) {
    return ['Unable to complete request. Please try again.'];
  }

  if (Array.isArray(error.graphQLErrors) && error.graphQLErrors.length > 0) {
    const messages = error.graphQLErrors
      .map(item => (item && item.message ? String(item.message).trim() : ''))
      .filter(Boolean);
    if (messages.length > 0) {
      return Array.from(new Set(messages));
    }
  }

  if (error.networkError) {
    return ['Network error. Check your connection and try again.'];
  }

  if (typeof error.message === 'string' && error.message.trim()) {
    return [error.message.replace(/^GraphQL error:\s*/i, '').trim()];
  }

  return ['Unable to complete request. Please try again.'];
}
