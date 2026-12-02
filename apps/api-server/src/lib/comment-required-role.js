// The role a visitor needs to take part in the comments of a project.
// Admins choose between 'member' (logged in, the default) and 'anonymous'
// (no login: the widget gets an anonymous account without asking anything),
// separately for commenting (and replying) and for liking comments.
const pick = (role) => (role === 'anonymous' ? 'anonymous' : 'member');

// commenting and replying: config.comments.requiredUserRole
module.exports = function commentRequiredRole(project) {
  return pick(project?.config?.comments?.requiredUserRole);
};

// liking and disliking comments: config.comments.likeRequiredUserRole
module.exports.forLikes = function commentLikeRequiredRole(project) {
  return pick(project?.config?.comments?.likeRequiredUserRole);
};
