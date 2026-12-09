export async function processUserId(
  project: string,
  value: any,
  createUser: (user: any) => Promise<any>
): Promise<number | undefined> {
  const originalUserId = value['user.id'] || value?.user?.id;

  if (!originalUserId) {
    return undefined;
  }

  try {
    const userResponse = await fetch(
      `/api/openstad/api/user/${originalUserId}`
    );

    if (!userResponse.ok) {
      return originalUserId;
    }

    const originalUser = await userResponse.json();

    if (originalUser.idpUser?.identifier && originalUser.idpUser?.provider) {
      const projectUsersResponse = await fetch(
        `/api/openstad/api/project/${project}/user`
      );

      if (projectUsersResponse.ok) {
        const projectUsers = await projectUsersResponse.json();
        const existingUser = projectUsers.find(
          (u: any) =>
            u.idpUser?.identifier === originalUser.idpUser.identifier &&
            u.idpUser?.provider === originalUser.idpUser.provider
        );

        if (existingUser) {
          return existingUser.id;
        }
      }
    }

    const createdUser = await createUser({
      ...originalUser,
      projectId: parseInt(project),
    });

    return createdUser.id;
  } catch (error) {
    console.error('Error processing userId:', error);
    return originalUserId;
  }
}

export function extractUniqueUserIds(values: any[]): Set<number> {
  const unique = new Set<number>();

  values.forEach((row) => {
    const userId = row['user.id'] || row?.user?.id;
    if (userId) unique.add(userId);
  });

  return unique;
}

export async function prepareUsers(
  uniqueUserIds: Set<number>,
  project: string,
  createUser: (user: any) => Promise<any>
): Promise<Map<number, number>> {
  const mapping = new Map<number, number>();

  for (const originalUserId of Array.from(uniqueUserIds)) {
    const newUserId = await processUserId(
      project,
      { 'user.id': originalUserId },
      createUser
    );
    if (newUserId) mapping.set(originalUserId, newUserId);
  }

  return mapping;
}

export type ImportUser = { email: string; name?: string };

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function rowUserId(row: any) {
  return row?.['user.id'] || row?.user?.id;
}

// The e-mail address a row names its user by, or '' when it names none.
export function rowUserEmail(row: any): string {
  const email = row?.['user.email'] ?? row?.user?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function rowUserName(row: any): string {
  const name = row?.['user.name'] ?? row?.user?.name;
  return typeof name === 'string' ? name.trim() : '';
}

// Rows that name their user by e-mail address instead of by id. A user id
// wins, so an export that is imported again keeps working as before.
export function extractUniqueUsersByEmail(
  values: any[]
): Map<string, ImportUser> {
  const unique = new Map<string, ImportUser>();

  values.forEach((row) => {
    if (rowUserId(row)) return;
    const email = rowUserEmail(row);
    if (!email) return;
    const name = rowUserName(row);
    const known = unique.get(email);
    if (!known) unique.set(email, { email, name: name || undefined });
    else if (!known.name && name) known.name = name;
  });

  return unique;
}

export async function findProjectUserIdByEmail(
  project: string,
  email: string
): Promise<number | undefined> {
  const params = new URLSearchParams({ q: email, page: '0', pageSize: '50' });
  const response = await fetch(
    `/api/openstad/api/project/${project}/user?${params.toString()}`
  );
  if (!response.ok) throw new Error('Could not search users');
  const json = await response.json();
  const users: any[] = json?.records ?? json ?? [];
  return users.find(
    (user) =>
      typeof user.email === 'string' && user.email.toLowerCase() === email
  )?.id;
}

// Finds the user of the project with each e-mail address, or creates one.
// An address that could not be resolved is left out of the mapping, so the
// caller can fail that row instead of importing it under the wrong name.
export async function prepareUsersByEmail(
  users: Map<string, ImportUser>,
  project: string,
  createUser: (user: any) => Promise<any>
): Promise<Map<string, number>> {
  const mapping = new Map<string, number>();

  for (const user of Array.from(users.values())) {
    if (!isEmail(user.email)) continue;
    try {
      let id = await findProjectUserIdByEmail(project, user.email);
      if (!id) {
        const created = await createUser({
          email: user.email,
          name: user.name,
          projectId: parseInt(project),
        });
        id = created?.id;
      }
      if (id) mapping.set(user.email, id);
    } catch (error) {
      console.error('Error preparing user by e-mail address:', error);
    }
  }

  return mapping;
}
