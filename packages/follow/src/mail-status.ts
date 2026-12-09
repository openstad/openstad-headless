// Will following this target actually send the user mails?
//
// Mirrors wantsNotification in
// apps/api-server/src/services/notification-preferences.js: a follow mail goes
// out when emailNotificationConsent, the 'following' group and the item are
// all on. Missing keys count as on.
import type { FollowTargetType } from './follow';

type NotificationSettings = {
  groups?: Record<string, unknown>;
  items?: Record<string, unknown>;
};

type User = {
  emailNotificationConsent?: boolean;
  notificationSettings?: NotificationSettings | string | null;
};

// The items in the 'following' group that apply to each kind of follow.
const ITEMS_PER_TARGET: Record<FollowTargetType, string[]> = {
  tag: ['followedNewResource'],
  resource: ['followedNewComment', 'followedStatusChange'],
};

function parseSettings(value: User['notificationSettings']) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as NotificationSettings;
    } catch (err) {
      return {};
    }
  }
  return value || {};
}

export function getsFollowMail(
  user: User | null | undefined,
  targetType: FollowTargetType
): boolean {
  if (!user?.emailNotificationConsent) return false;
  const settings = parseSettings(user.notificationSettings);
  if (settings.groups?.following === false) return false;
  return ITEMS_PER_TARGET[targetType].some(
    (item) => settings.items?.[item] !== false
  );
}

const ACCOUNT_HINT = 'Zet ze aan bij Mijn account.';

// Shown after a successful follow. Without consent the widget shows its own
// 'E-mails aanzetten' block, so the message does not repeat that.
export function followedMessage(
  user: User | null | undefined,
  targetType: FollowTargetType
): string {
  if (getsFollowMail(user, targetType)) {
    return 'Je volgt dit nu. Je krijgt een e-mail bij nieuws.';
  }
  if (!user?.emailNotificationConsent) return 'Je volgt dit nu.';
  return `Je volgt dit nu, maar je krijgt hier nog geen e-mails over. ${ACCOUNT_HINT}`;
}

// Shown after the user switched e-mails on from the widget.
export function mailEnabledMessage(
  user: User | null | undefined,
  targetType: FollowTargetType
): string {
  if (getsFollowMail({ ...user, emailNotificationConsent: true }, targetType)) {
    return 'E-mails staan aan.';
  }
  return `E-mails staan aan, maar niet voor wat je volgt. ${ACCOUNT_HINT}`;
}
