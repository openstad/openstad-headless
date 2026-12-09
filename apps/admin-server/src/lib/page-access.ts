import hasRole from './hasRole';
import { Role } from './roles';

// Pages the sidebar only shows to superusers.
const SUPERUSER_PAGES = /^\/(settings|users|issues)(\/|$)/;
const PROJECT_PAGE = /^\/projects\/(\d+)(\/|$)/;

type LoadProjectUser = (projectId: number) => Promise<{ role: Role } | null>;

// Mirrors the admin panel's own checks: global pages are superuser-only and a
// project page needs editor rights in that project, unless you are an admin.
export async function canOpenPage(
  pathname: string,
  user: { role: Role },
  loadProjectUser: LoadProjectUser
): Promise<boolean> {
  if (SUPERUSER_PAGES.test(pathname)) return user.role === 'superuser';

  const match = pathname.match(PROJECT_PAGE);
  if (!match || hasRole(user, 'admin')) return true;

  const projectUser = await loadProjectUser(parseInt(match[1])).catch(
    () => null
  );
  return !!projectUser && !!hasRole(projectUser, 'editor');
}
