import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const db = require('../db');
const { isProjectAdminOrEditor } = require('./projectPermissions');

const member = {
  role: 'member',
  idpUser: { identifier: 'a', provider: 'p' },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('isProjectAdminOrEditor', () => {
  it('allows superusers without a lookup', async () => {
    const findOne = vi.spyOn(db.User, 'findOne');

    expect(
      await isProjectAdminOrEditor({
        user: { role: 'superuser' },
        projectId: 5,
      })
    ).toBe(true);
    expect(findOne).not.toHaveBeenCalled();
  });

  it('denies when the user has no idpUser identity', async () => {
    const findOne = vi.spyOn(db.User, 'findOne');

    expect(
      await isProjectAdminOrEditor({
        user: { role: 'member' },
        projectId: 5,
      })
    ).toBe(false);
    expect(findOne).not.toHaveBeenCalled();
  });

  it('allows when the user is admin or editor on the project', async () => {
    const findOne = vi.spyOn(db.User, 'findOne').mockResolvedValue({ id: 1 });

    expect(await isProjectAdminOrEditor({ user: member, projectId: 5 })).toBe(
      true
    );
    expect(findOne.mock.calls[0][0].where).toMatchObject({
      projectId: 5,
      idpUser: { identifier: 'a', provider: 'p' },
    });
  });

  it('denies when the user has no admin or editor role on the project', async () => {
    vi.spyOn(db.User, 'findOne').mockResolvedValue(null);

    expect(await isProjectAdminOrEditor({ user: member, projectId: 5 })).toBe(
      false
    );
  });
});
