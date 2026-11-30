const { parseLoginCode } = require('@openstad-headless/lib/login-code');

const loginTokenForProject = (query, projectId) => {
  const value = query.openstadlogintoken;
  if (typeof value !== 'string' || !value) return null;
  if (
    query.openstadprojectid &&
    String(query.openstadprojectid) !== String(projectId)
  ) {
    return null;
  }
  const loginCode = parseLoginCode(value);
  if (!loginCode) return { kind: 'ignored' };
  if (String(loginCode.projectId) !== String(projectId)) return null;
  return { kind: 'code', value };
};

module.exports = { loginTokenForProject };
