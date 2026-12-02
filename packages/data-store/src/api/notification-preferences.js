// Notification groups with the logged in user's choices.
// Changes are saved through user.update ({ notificationSettings }).
export default {
  fetch: async function ({ projectId }) {
    if (!projectId || !this.currentUserJWT) return null;
    return this.fetch(`/api/project/${projectId}/notification-preferences`, {
      headers: { 'Content-Type': 'application/json' },
    });
  },
};
