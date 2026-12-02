import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  NOTIFICATION_PREFERENCE_GROUPS,
  normalizeNotificationSettings,
  wantsNotification,
  describeNotificationPreferences,
} = require('./notification-preferences');

const consenting = (notificationSettings) => ({
  email: 'a@example.test',
  emailNotificationConsent: true,
  notificationSettings,
});

describe('notification preferences', () => {
  it('every item belongs to exactly one parent group', () => {
    const seen = new Set();
    for (const group of NOTIFICATION_PREFERENCE_GROUPS) {
      expect(group.items.length).toBeGreaterThan(0);
      for (const item of group.items) {
        expect(seen.has(item.key)).toBe(false);
        seen.add(item.key);
      }
    }
  });

  it('keeps only known keys with boolean values', () => {
    expect(
      normalizeNotificationSettings({
        groups: { following: false, bogus: false, myContributions: 'no' },
        items: { replyToMyComment: false, __proto__: { x: 1 }, other: true },
        extra: 'dropped',
      })
    ).toEqual({
      groups: { following: false },
      items: { replyToMyComment: false },
    });
    expect(normalizeNotificationSettings('not json')).toEqual({
      groups: {},
      items: {},
    });
    expect(normalizeNotificationSettings(null)).toEqual({
      groups: {},
      items: {},
    });
  });

  it('needs the master switch and an e-mail address', () => {
    expect(
      wantsNotification(
        { email: 'a@example.test', emailNotificationConsent: false },
        'followed - new comment'
      )
    ).toBe(false);
    expect(
      wantsNotification(
        { email: '', emailNotificationConsent: true },
        'followed - new comment'
      )
    ).toBe(false);
    expect(wantsNotification(null, 'followed - new comment')).toBe(false);
  });

  it('treats missing settings as on, so existing consent keeps working', () => {
    expect(
      wantsNotification(consenting(null), 'notification comment - user')
    ).toBe(true);
    expect(wantsNotification(consenting({}), 'followed - new resource')).toBe(
      true
    );
  });

  it('a switched off parent group silences all its items', () => {
    const user = consenting({
      groups: { following: false },
      items: { followedNewComment: true },
    });
    expect(wantsNotification(user, 'followed - new comment')).toBe(false);
    expect(wantsNotification(user, 'followed - status change')).toBe(false);
    expect(wantsNotification(user, 'notification comment reply - user')).toBe(
      true
    );
  });

  it('a switched off item only silences that item', () => {
    const user = consenting({ items: { replyToMyComment: false } });
    expect(wantsNotification(user, 'notification comment reply - user')).toBe(
      false
    );
    expect(wantsNotification(user, 'notification comment - user')).toBe(true);
  });

  it('types outside the registry only need the master switch', () => {
    expect(
      wantsNotification(
        consenting({ groups: { myContributions: false } }),
        'something else'
      )
    ).toBe(true);
  });

  it('describes groups with the effective state for the account widget', () => {
    const described = describeNotificationPreferences(
      consenting({
        groups: { following: false },
        items: { moderatorUpdate: false },
      })
    );
    expect(described.emailNotificationConsent).toBe(true);
    const following = described.groups.find((g) => g.key === 'following');
    expect(following.enabled).toBe(false);
    expect(following.items.every((i) => i.enabled)).toBe(true);
    const mine = described.groups.find((g) => g.key === 'myContributions');
    expect(mine.enabled).toBe(true);
    expect(mine.items.find((i) => i.key === 'moderatorUpdate').enabled).toBe(
      false
    );
  });
});
