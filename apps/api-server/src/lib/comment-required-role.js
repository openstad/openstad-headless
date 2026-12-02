// The role a visitor needs to comment, reply and like comments in a project.
// Admins choose between 'member' (logged in, the default) and 'anonymous'
// (no login: the widget gets an anonymous account without asking anything).
module.exports = function commentRequiredRole(project) {
  const role = project?.config?.comments?.requiredUserRole;
  return role === 'anonymous' ? 'anonymous' : 'member';
};
