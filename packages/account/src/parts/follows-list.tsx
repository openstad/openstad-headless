import { Button, Heading, Paragraph } from '@utrecht/component-library-react';
import React, { useState } from 'react';

import { SaveState, SaveStatus, errorMessageOf, idle } from './save-status';

type Follow = {
  id: number;
  targetType: 'project' | 'resource' | 'tag';
  targetId: number;
  target: { id: number; name?: string; title?: string } | null;
};

type Props = {
  datastore: any;
  projectId: any;
  currentUser: any;
  title?: string;
  description?: string;
  emptyText?: string;
};

const TYPE_LABELS: Record<Follow['targetType'], string> = {
  project: 'Project',
  resource: 'Inzending',
  tag: 'Thema',
};

export function FollowsList({
  datastore,
  projectId,
  currentUser,
  title,
  description,
  emptyText,
}: Props) {
  const { data, isLoading, unfollow } = datastore.useFollows({
    projectId,
    userId: currentUser?.id,
  });
  const [state, setState] = useState<SaveState>(idle);
  const follows: Follow[] = data || [];

  async function remove(follow: Follow, name: string) {
    setState({ kind: 'saving' });
    try {
      await unfollow(follow.id);
      setState({ kind: 'saved', message: `Je volgt ${name} niet meer.` });
    } catch (err) {
      setState({
        kind: 'error',
        message: errorMessageOf(err, 'Niet meer volgen is niet gelukt.'),
      });
    }
  }

  return (
    <div className="account-section account-follows">
      <Heading level={2}>{title || 'Wat ik volg'}</Heading>
      {description ? <Paragraph>{description}</Paragraph> : null}
      {isLoading ? null : follows.length === 0 ? (
        <Paragraph>{emptyText || 'Je volgt nog niets.'}</Paragraph>
      ) : (
        <ul className="account-follows__list">
          {follows.map((follow) => {
            const name =
              follow.target?.title || follow.target?.name || 'Onbekend';
            return (
              <li key={follow.id} className="account-follows__item">
                <span className="account-follows__type">
                  {TYPE_LABELS[follow.targetType]}
                </span>
                <span className="account-follows__name">{name}</span>
                <Button
                  type="button"
                  appearance="subtle-button"
                  disabled={state.kind === 'saving'}
                  aria-label={`${name} niet meer volgen`}
                  onClick={() => remove(follow, name)}>
                  Niet meer volgen
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <SaveStatus state={state} />
    </div>
  );
}
