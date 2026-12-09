import DataStore from '@openstad-headless/data-store/src';
import { hasRole } from '@openstad-headless/lib';
import { getResourceId } from '@openstad-headless/lib/get-resource-id';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import '@utrecht/component-library-css';
import { Button, Paragraph } from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, { useState } from 'react';

import './follow.css';
import { followedMessage, mailEnabledMessage } from './mail-status';

// Following a whole project is deliberately not offered.
export type FollowTargetType = 'resource' | 'tag';

export type FollowProps = {
  targetType?: FollowTargetType;
  tagId?: number | string;
  resourceId?: number | string;
  followLabel?: string;
  followingLabel?: string;
  description?: string;
  loginText?: string;
};

export type FollowWidgetProps = BaseProps &
  Partial<ProjectSettingProps> &
  FollowProps;

type Status =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'done'; message: string }
  | { kind: 'error'; message: string };

function resolveTargetId(
  targetType: FollowTargetType,
  props: FollowWidgetProps
): number | undefined {
  if (targetType === 'tag') return Number(props.tagId) || undefined;
  return (
    getResourceId({
      resourceId: Number(props.resourceId) || undefined,
      url: document.location.href,
    }) || undefined
  );
}

function Follow({
  targetType = 'resource',
  followLabel,
  followingLabel,
  description,
  loginText,
  ...props
}: FollowWidgetProps) {
  const datastore: any = new DataStore({
    projectId: props.projectId,
    api: props.api,
  });
  const { data: currentUser, isLoading: userIsLoading } =
    datastore.useCurrentUser({ ...props, projectId: props.projectId });

  const targetId = resolveTargetId(targetType, { ...props, targetType });
  const isMember = !!currentUser?.id && hasRole(currentUser, 'member');

  const { isFollowing, data, follow, unfollow, isLoading } =
    datastore.useFollows({
      projectId: props.projectId,
      userId: isMember ? currentUser.id : undefined,
      targetType,
      targetId,
    });

  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [consentGiven, setConsentGiven] = useState(false);

  const labels = {
    follow:
      followLabel ||
      {
        resource: 'Volg deze inzending',
        tag: 'Volg dit thema',
      }[targetType],
    following: followingLabel || 'Je volgt dit',
  };

  if (!targetId || userIsLoading) return null;

  const hasConsent = !!currentUser?.emailNotificationConsent || consentGiven;
  const needsConsent = isMember && isFollowing && !hasConsent;
  const user = { ...currentUser, emailNotificationConsent: hasConsent };

  async function toggle() {
    if (!isMember) {
      if (props.login?.url) document.location.href = props.login.url;
      return;
    }
    setStatus({ kind: 'busy' });
    try {
      if (isFollowing) {
        for (const existing of data) await unfollow(existing.id);
        setStatus({ kind: 'done', message: 'Je volgt dit niet meer.' });
      } else {
        await follow({ targetType, targetId });
        setStatus({
          kind: 'done',
          message: followedMessage(user, targetType),
        });
      }
    } catch (err) {
      setStatus({
        kind: 'error',
        message: 'Dat is niet gelukt. Probeer het later opnieuw.',
      });
    }
  }

  async function enableMail() {
    setStatus({ kind: 'busy' });
    try {
      await datastore.api.user.update({
        projectId: props.projectId,
        user: { id: currentUser.id, emailNotificationConsent: true },
      });
      setConsentGiven(true);
      setStatus({
        kind: 'done',
        message: mailEnabledMessage(user, targetType),
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        message: 'Dat is niet gelukt. Probeer het later opnieuw.',
      });
    }
  }

  return (
    <div className="osc osc-follow">
      {description ? (
        <Paragraph className="osc-follow__description">{description}</Paragraph>
      ) : null}

      <Button
        type="button"
        className="osc-follow__button"
        appearance={
          isFollowing ? 'secondary-action-button' : 'primary-action-button'
        }
        aria-pressed={isMember ? !!isFollowing : undefined}
        disabled={status.kind === 'busy' || (isMember && isLoading)}
        onClick={toggle}>
        <span className="osc-follow__icon" aria-hidden="true">
          {isFollowing ? '✓' : '+'}
        </span>
        {isFollowing ? labels.following : labels.follow}
      </Button>

      {!isMember ? (
        <Paragraph className="osc-follow__hint">
          {loginText || 'Log in om te volgen en e-mails te ontvangen.'}
        </Paragraph>
      ) : null}

      {needsConsent ? (
        <div className="osc-follow__consent">
          <Paragraph>
            Je ontvangt nog geen e-mails. Zet e-mails aan om op de hoogte te
            blijven.
          </Paragraph>
          <Button
            type="button"
            appearance="secondary-action-button"
            disabled={status.kind === 'busy'}
            onClick={enableMail}>
            E-mails aanzetten
          </Button>
        </div>
      ) : null}

      <div
        className={`osc-follow__status osc-follow__status--${status.kind}`}
        role={status.kind === 'error' ? 'alert' : 'status'}>
        {status.kind === 'done' || status.kind === 'error' ? (
          <Paragraph>{status.message}</Paragraph>
        ) : null}
      </div>
    </div>
  );
}

Follow.loadWidget = loadWidget;
export { Follow };
