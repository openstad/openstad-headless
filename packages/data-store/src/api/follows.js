// Follows of the logged in user: /api/project/:projectId/follow
export default {
  fetch: async function ({ projectId, targetType, targetId }) {
    if (!projectId || !this.currentUserJWT) return [];
    let url = `/api/project/${projectId}/follow`;
    if (targetType && targetId) {
      url += `?targetType=${encodeURIComponent(targetType)}&targetId=${encodeURIComponent(targetId)}`;
    }
    return this.fetch(url, {
      headers: { 'Content-Type': 'application/json' },
    });
  },

  create: async function ({ projectId }, { targetType, targetId }) {
    return this.fetch(`/api/project/${projectId}/follow`, {
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      body: JSON.stringify({ targetType, targetId }),
    });
  },

  delete: async function ({ projectId }, followId) {
    return this.fetch(`/api/project/${projectId}/follow/${followId}`, {
      headers: { 'Content-Type': 'application/json' },
      method: 'DELETE',
    });
  },
};
