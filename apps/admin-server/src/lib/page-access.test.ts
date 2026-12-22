import { describe, expect, it, vi } from 'vitest';

import { canOpenPage } from './page-access';

const projectRole = (role: any) => async (): Promise<any> =>
  role ? { role } : null;

describe('canOpenPage', () => {
  it('keeps the global settings, users and issues pages for superusers', async () => {
    for (const path of [
      '/settings',
      '/settings/globaltags/1',
      '/users',
      '/users/3',
      '/issues',
    ]) {
      expect(
        await canOpenPage(path, { role: 'superuser' }, projectRole(null))
      ).toBe(true);
      expect(
        await canOpenPage(path, { role: 'editor' }, projectRole(null))
      ).toBe(false);
    }
  });

  it('lets an editor open a project they are linked to as editor', async () => {
    expect(
      await canOpenPage(
        '/projects/5/widgets',
        { role: 'editor' },
        projectRole('editor')
      )
    ).toBe(true);
  });

  it('refuses an editor on a project they are not linked to', async () => {
    expect(
      await canOpenPage(
        '/projects/5/widgets',
        { role: 'editor' },
        projectRole(null)
      )
    ).toBe(false);
    expect(
      await canOpenPage(
        '/projects/5/votes',
        { role: 'editor' },
        projectRole('member')
      )
    ).toBe(false);
  });

  it('refuses when the project role cannot be loaded', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('NoUser'));
    expect(await canOpenPage('/projects/5', { role: 'editor' }, failing)).toBe(
      false
    );
  });

  it('does not look up the project role for admins or other pages', async () => {
    const load = vi.fn();
    expect(
      await canOpenPage('/projects/5/widgets', { role: 'superuser' }, load)
    ).toBe(true);
    expect(await canOpenPage('/projects', { role: 'editor' }, load)).toBe(true);
    expect(
      await canOpenPage('/projects/create', { role: 'editor' }, load)
    ).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });
});
