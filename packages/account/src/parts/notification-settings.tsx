import {
  Checkbox,
  Fieldset,
  FieldsetLegend,
  FormField,
  FormLabel,
  Heading,
  Paragraph,
} from '@utrecht/component-library-react';
import React, { useEffect, useState } from 'react';

import { SaveState, SaveStatus, errorMessageOf, idle } from './save-status';

type Item = { key: string; label: string; enabled: boolean };
type Group = {
  key: string;
  label: string;
  description?: string;
  enabled: boolean;
  items: Item[];
};
type Preferences = { emailNotificationConsent: boolean; groups: Group[] };

type Props = {
  datastore: any;
  projectId: any;
  currentUser: any;
  title?: string;
  description?: string;
  consentLabel?: string;
  onSaved: () => void;
};

function toSettings(groups: Group[]) {
  return {
    groups: Object.fromEntries(groups.map((g) => [g.key, g.enabled])),
    items: Object.fromEntries(
      groups.flatMap((g) => g.items.map((i) => [i.key, i.enabled]))
    ),
  };
}

function CheckboxRow({
  id,
  label,
  checked,
  disabled,
  onChange,
  className = '',
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  return (
    <FormField type="checkbox" className={className}>
      <FormLabel htmlFor={id} type="checkbox" disabled={disabled}>
        <Checkbox
          className="utrecht-form-field__input"
          id={id}
          name={id}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange((e.target as HTMLInputElement).checked)}
        />
        <span>{label}</span>
      </FormLabel>
    </FormField>
  );
}

// Groups are parents: switching a group off silences all of its items
// without losing the choices made per item.
export function NotificationSettings({
  datastore,
  projectId,
  currentUser,
  title,
  description,
  consentLabel = 'Ik wil e-mails ontvangen',
  onSaved,
}: Props) {
  const { data, isLoading } = datastore.useNotificationPreferences({
    projectId,
    userId: currentUser?.id,
  });
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [state, setState] = useState<SaveState>(idle);

  useEffect(() => {
    if (data && !prefs) setPrefs(data as Preferences);
  }, [data]);

  async function save(next: Preferences) {
    const previous = prefs;
    setPrefs(next);
    setState({ kind: 'saving' });
    try {
      await datastore.api.user.update({
        projectId,
        user: {
          id: currentUser.id,
          emailNotificationConsent: next.emailNotificationConsent,
          notificationSettings: toSettings(next.groups),
        },
      });
      setState({ kind: 'saved' });
      onSaved();
    } catch (err) {
      setPrefs(previous);
      setState({
        kind: 'error',
        message: errorMessageOf(err, 'Opslaan is niet gelukt.'),
      });
    }
  }

  if (isLoading && !prefs) return null;
  if (!prefs) return null;

  const setGroup = (key: string, enabled: boolean) =>
    save({
      ...prefs,
      groups: prefs.groups.map((g) => (g.key === key ? { ...g, enabled } : g)),
    });

  const setItem = (groupKey: string, itemKey: string, enabled: boolean) =>
    save({
      ...prefs,
      groups: prefs.groups.map((g) =>
        g.key === groupKey
          ? {
              ...g,
              items: g.items.map((i) =>
                i.key === itemKey ? { ...i, enabled } : i
              ),
            }
          : g
      ),
    });

  const consent = prefs.emailNotificationConsent;

  return (
    <div className="account-section account-notifications">
      <Heading level={2}>{title || 'Meldingen'}</Heading>
      {description ? (
        <Paragraph>{description}</Paragraph>
      ) : (
        <Paragraph>
          Kies waarover je een e-mail wilt ontvangen. Wijzigingen worden direct
          opgeslagen.
        </Paragraph>
      )}

      <CheckboxRow
        id="account-notifications-consent"
        className="account-notifications__consent"
        label={consentLabel}
        checked={consent}
        disabled={state.kind === 'saving'}
        onChange={(checked) =>
          save({ ...prefs, emailNotificationConsent: checked })
        }
      />

      {prefs.groups.map((group) => {
        const groupId = `account-notifications-${group.key}`;
        const groupOff = !consent || !group.enabled;
        return (
          <Fieldset
            key={group.key}
            className="account-notifications__group"
            disabled={!consent}
            aria-describedby={
              group.description ? `${groupId}-description` : undefined
            }>
            <FieldsetLegend>{group.label}</FieldsetLegend>
            {group.description ? (
              <Paragraph
                id={`${groupId}-description`}
                className="utrecht-form-field-description">
                {group.description}
              </Paragraph>
            ) : null}
            <CheckboxRow
              id={groupId}
              className="account-notifications__group-toggle"
              label={`Alle meldingen over ${group.label.toLowerCase()}`}
              checked={consent && group.enabled}
              disabled={!consent || state.kind === 'saving'}
              onChange={(checked) => setGroup(group.key, checked)}
            />
            <div className="account-notifications__items">
              {group.items.map((item) => (
                <CheckboxRow
                  key={item.key}
                  id={`${groupId}-${item.key}`}
                  label={item.label}
                  checked={!groupOff && item.enabled}
                  disabled={groupOff || state.kind === 'saving'}
                  onChange={(checked) => setItem(group.key, item.key, checked)}
                />
              ))}
            </div>
          </Fieldset>
        );
      })}

      <SaveStatus state={state} />
    </div>
  );
}
