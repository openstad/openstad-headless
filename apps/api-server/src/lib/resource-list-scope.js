// When projectIds widens a resource query beyond the URL project, the
// caller's role only applies to the URL project. Foreign rows must be limited
// to what an anonymous viewer may see.

const ANONYMOUS = { role: 'anonymous' };

// Includes whose content depends on the caller's role or identity.
const ROLE_DEPENDENT_SCOPES = ['includeUser', 'includeComments', 'includePoll'];

function isCrossProject(projectIds, projectId) {
  if (!projectIds) return false;
  if (!Array.isArray(projectIds)) projectIds = [projectIds];
  return projectIds.some((id) => String(id) !== String(projectId));
}

function scopeName(entry) {
  if (typeof entry === 'string') return entry;
  if (entry && Array.isArray(entry.method)) return entry.method[0];
}

function restrictCrossProjectScope(scope, projectIds, projectId) {
  if (!Array.isArray(scope) || !isCrossProject(projectIds, projectId)) {
    return scope;
  }

  return scope
    .filter((entry) => !ROLE_DEPENDENT_SCOPES.includes(scopeName(entry)))
    .map((entry) =>
      scopeName(entry) === 'onlyVisible'
        ? { method: ['onlyVisible', null, ANONYMOUS.role] }
        : entry
    );
}

// Run after useReqUser: serialize rows of other projects as anonymous.
function anonymizeForeignRows(req, res, next) {
  if (Array.isArray(req.results)) {
    req.results.forEach((row) => {
      if (row && String(row.projectId) !== String(req.params.projectId)) {
        row.auth = { ...row.auth, user: ANONYMOUS };
      }
    });
  }
  return next();
}

module.exports = {
  isCrossProject,
  restrictCrossProjectScope,
  anonymizeForeignRows,
};
