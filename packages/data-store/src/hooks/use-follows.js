// Follows of the logged in user, optionally for one target only.
//
//   const { data, isFollowing, follow, unfollow } = datastore.useFollows({
//     projectId, userId: currentUser?.id, targetType: 'resource', targetId: 12,
//   });
//
// Nothing is fetched until userId is known, so a cached empty list from before
// the login cannot stick.
export default function useFollows({
  projectId,
  userId,
  targetType,
  targetId,
} = {}) {
  let self = this;
  const props = { projectId, userId, targetType, targetId };
  const { data, error, isLoading, mutate } = self.useSWR(
    projectId && userId ? props : null,
    'follows.fetch'
  );

  const follows = Array.isArray(data) ? data : [];

  const follow = async (target = { targetType, targetId }) => {
    const created = await self.api.follows.create({ projectId }, target);
    await mutate();
    return created;
  };

  const unfollow = async (followId) => {
    await self.api.follows.delete({ projectId }, followId);
    await mutate();
  };

  return {
    data: follows,
    error,
    isLoading,
    isFollowing: follows.length > 0,
    follow,
    unfollow,
    refresh: mutate,
  };
}
