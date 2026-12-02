// Notification groups (each with its items) and the logged in user's
// choices; see apps/api-server/src/services/notification-preferences.js.
export default function useNotificationPreferences({ projectId, userId } = {}) {
  let self = this;
  const { data, error, isLoading, mutate } = self.useSWR(
    projectId && userId ? { projectId, userId } : null,
    'notificationPreferences.fetch'
  );
  return { data: data || null, error, isLoading, refresh: mutate };
}
