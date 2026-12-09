import { describe, expect, it } from 'vitest';

import {
  followedMessage,
  getsFollowMail,
  mailEnabledMessage,
} from './mail-status';

const promise = 'Je volgt dit nu. Je krijgt een e-mail bij nieuws.';

describe('getsFollowMail', () => {
  it('needs e-mail consent', () => {
    expect(getsFollowMail(null, 'tag')).toBe(false);
    expect(getsFollowMail({ emailNotificationConsent: false }, 'tag')).toBe(
      false
    );
  });

  it('counts missing settings as on', () => {
    expect(getsFollowMail({ emailNotificationConsent: true }, 'tag')).toBe(
      true
    );
    expect(
      getsFollowMail(
        { emailNotificationConsent: true, notificationSettings: {} },
        'resource'
      )
    ).toBe(true);
  });

  it("is off when the 'Wat ik volg' group is off", () => {
    const user = {
      emailNotificationConsent: true,
      notificationSettings: { groups: { following: false }, items: {} },
    };
    expect(getsFollowMail(user, 'tag')).toBe(false);
    expect(getsFollowMail(user, 'resource')).toBe(false);
  });

  it('looks at the items that apply to the kind of follow', () => {
    const user = {
      emailNotificationConsent: true,
      notificationSettings: { items: { followedNewResource: false } },
    };
    expect(getsFollowMail(user, 'tag')).toBe(false);
    expect(getsFollowMail(user, 'resource')).toBe(true);
  });

  it('mails about a resource while one of its items is on', () => {
    const settings = (items: Record<string, boolean>) => ({
      emailNotificationConsent: true,
      notificationSettings: JSON.stringify({ items }),
    });
    expect(
      getsFollowMail(settings({ followedNewComment: false }), 'resource')
    ).toBe(true);
    expect(
      getsFollowMail(
        settings({ followedNewComment: false, followedStatusChange: false }),
        'resource'
      )
    ).toBe(false);
  });
});

describe('followedMessage', () => {
  it('promises a mail only when one will be sent', () => {
    expect(followedMessage({ emailNotificationConsent: true }, 'tag')).toBe(
      promise
    );
  });

  it('does not promise a mail without consent', () => {
    expect(followedMessage({ emailNotificationConsent: false }, 'tag')).toBe(
      'Je volgt dit nu.'
    );
  });

  it('points to Mijn account when the follow mails are switched off', () => {
    const message = followedMessage(
      {
        emailNotificationConsent: true,
        notificationSettings: { groups: { following: false } },
      },
      'resource'
    );
    expect(message).not.toBe(promise);
    expect(message).toContain('nog geen e-mails');
    expect(message).toContain('Mijn account');
  });
});

describe('mailEnabledMessage', () => {
  it('confirms when follow mails will now be sent', () => {
    expect(mailEnabledMessage({ emailNotificationConsent: false }, 'tag')).toBe(
      'E-mails staan aan.'
    );
  });

  it('points to Mijn account when the follow mails stay off', () => {
    expect(
      mailEnabledMessage(
        {
          emailNotificationConsent: false,
          notificationSettings: { groups: { following: false } },
        },
        'tag'
      )
    ).toContain('Mijn account');
  });
});
