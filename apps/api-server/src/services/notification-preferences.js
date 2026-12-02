/**
 * Participant notification preferences.
 *
 * Every mail a participant can receive because of what someone else did is
 * listed here, in groups. A user stores their choices in
 * `user.notificationSettings`:
 *
 *   { groups: { following: false }, items: { replyToMyComment: true } }
 *
 * A mail is sent when all three are on:
 *   1. `user.emailNotificationConsent` (the existing master switch, also the
 *      target of the unsubscribe link)
 *   2. the group the notification type belongs to
 *   3. the item within that group
 *
 * Missing keys count as 'on', so users who gave consent before these settings
 * existed keep receiving what they received before.
 *
 * Transactional mails (login, confirmation of your own submission) are not
 * listed: they are not something you subscribe to.
 */

const NOTIFICATION_PREFERENCE_GROUPS = [
  {
    key: 'myContributions',
    label: 'Mijn bijdragen',
    description:
      'Berichten over inzendingen en reacties die je zelf hebt geplaatst.',
    items: [
      {
        key: 'commentOnMyResource',
        label: 'Iemand reageert op mijn inzending',
        types: ['notification comment - user'],
      },
      {
        key: 'replyToMyComment',
        label: 'Iemand antwoordt op mijn reactie',
        types: ['notification comment reply - user'],
      },
      {
        key: 'moderatorUpdate',
        label: 'De organisatie plaatst een bericht bij een inzending',
        types: ['new modbreak - user feedback'],
      },
      {
        key: 'myResourceUpdated',
        label: 'Mijn inzending is aangepast',
        types: ['updated resource - user feedback'],
      },
    ],
  },
  {
    key: 'following',
    label: 'Wat ik volg',
    description:
      "Berichten over inzendingen en thema's die je volgt. Na 5 e-mails op een dag bundelen we ze in één e-mail per 2 uur.",
    items: [
      {
        key: 'followedNewResource',
        label: 'Nieuwe inzending in een thema dat ik volg',
        types: ['followed - new resource'],
      },
      {
        key: 'followedNewComment',
        label: 'Nieuwe reactie op een inzending die ik volg',
        types: ['followed - new comment'],
      },
      {
        key: 'followedStatusChange',
        label: 'De status van een inzending die ik volg verandert',
        types: ['followed - status change'],
      },
    ],
  },
];

const GROUP_KEYS = new Set(NOTIFICATION_PREFERENCE_GROUPS.map((g) => g.key));
const ITEM_KEYS = new Set(
  NOTIFICATION_PREFERENCE_GROUPS.flatMap((g) => g.items.map((i) => i.key))
);

// notification type -> { groupKey, itemKey }
const TYPE_INDEX = new Map();
for (const group of NOTIFICATION_PREFERENCE_GROUPS) {
  for (const item of group.items) {
    for (const type of item.types) {
      TYPE_INDEX.set(type, { groupKey: group.key, itemKey: item.key });
    }
  }
}

function pickBooleans(source, allowedKeys) {
  const result = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return result;
  }
  for (const [key, value] of Object.entries(source)) {
    if (allowedKeys.has(key) && typeof value === 'boolean') {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Keep only known group and item keys with boolean values, so the JSON column
 * cannot be used to store arbitrary data.
 */
function normalizeNotificationSettings(value) {
  let settings = value;
  if (typeof settings === 'string') {
    try {
      settings = JSON.parse(settings);
    } catch (err) {
      settings = {};
    }
  }
  return {
    groups: pickBooleans(settings?.groups, GROUP_KEYS),
    items: pickBooleans(settings?.items, ITEM_KEYS),
  };
}

/**
 * Should this user receive a mail of this notification type?
 * Types that are not in the registry only need the master switch.
 */
function wantsNotification(user, type) {
  if (!user || !user.email || !user.emailNotificationConsent) return false;
  const entry = TYPE_INDEX.get(type);
  if (!entry) return true;
  const settings = normalizeNotificationSettings(user.notificationSettings);
  if (settings.groups[entry.groupKey] === false) return false;
  if (settings.items[entry.itemKey] === false) return false;
  return true;
}

/**
 * The registry plus the given user's effective choices, for the account
 * widget.
 */
function describeNotificationPreferences(user) {
  const settings = normalizeNotificationSettings(user?.notificationSettings);
  return {
    emailNotificationConsent: !!user?.emailNotificationConsent,
    groups: NOTIFICATION_PREFERENCE_GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      description: group.description,
      enabled: settings.groups[group.key] !== false,
      items: group.items.map((item) => ({
        key: item.key,
        label: item.label,
        enabled: settings.items[item.key] !== false,
      })),
    })),
  };
}

module.exports = {
  NOTIFICATION_PREFERENCE_GROUPS,
  normalizeNotificationSettings,
  wantsNotification,
  describeNotificationPreferences,
};
