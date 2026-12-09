import { Avatar } from '@openstad-headless/ui/src';
import {
  Button,
  FormFieldTextbox,
  Heading,
  Paragraph,
} from '@utrecht/component-library-react';
import React, { useEffect, useId, useRef, useState } from 'react';

import { SaveState, SaveStatus, errorMessageOf, idle } from './save-status';

type Props = {
  datastore: any;
  projectId: any;
  currentUser: any;
  imageUrl?: string;
  allowAvatar: boolean;
  allowNickname: boolean;
  allowUserEdit: boolean;
  title?: string;
  description?: string;
  nicknameLabel?: string;
  nicknameDescription?: string;
  minLength: number;
  maxLength: number;
  onSaved: () => void;
};

const MAX_AVATAR_MB = 10;

export function ProfileSection({
  datastore,
  projectId,
  currentUser,
  imageUrl,
  allowAvatar,
  allowNickname,
  allowUserEdit,
  title,
  description,
  nicknameLabel = 'Gebruikersnaam',
  nicknameDescription,
  minLength,
  maxLength,
  onSaved,
}: Props) {
  const [avatar, setAvatar] = useState<string | null>(
    currentUser?.avatar || null
  );
  const [nickName, setNickName] = useState<string>(currentUser?.nickName || '');
  const [nickNameError, setNickNameError] = useState('');
  const [state, setState] = useState<SaveState>(idle);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  useEffect(() => {
    setAvatar(currentUser?.avatar || null);
    setNickName(currentUser?.nickName || '');
  }, [currentUser?.id, currentUser?.avatar, currentUser?.nickName]);

  const displayName =
    nickName || currentUser?.displayName || currentUser?.name || '';

  async function save(user: Record<string, unknown>, message: string) {
    setState({ kind: 'saving' });
    try {
      await datastore.api.user.update({
        projectId,
        user: { id: currentUser.id, ...user },
      });
      setState({ kind: 'saved', message });
      onSaved();
      return true;
    } catch (err) {
      setState({
        kind: 'error',
        message: errorMessageOf(err, 'Opslaan is niet gelukt.'),
      });
      return false;
    }
  }

  async function uploadAvatar(file: File) {
    if (!file.type.startsWith('image/')) {
      setState({ kind: 'error', message: 'Kies een afbeelding.' });
      return;
    }
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      setState({
        kind: 'error',
        message: `De foto mag maximaal ${MAX_AVATAR_MB} MB zijn.`,
      });
      return;
    }
    if (!imageUrl) {
      setState({ kind: 'error', message: 'Uploaden is niet beschikbaar.' });
      return;
    }
    setState({ kind: 'saving' });
    try {
      const body = new FormData();
      body.append('image', file);
      const jwt = datastore.api?.currentUserJWT;
      const response = await fetch(`${imageUrl}/image`, {
        method: 'POST',
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : {},
        body,
      });
      if (!response.ok) throw new Error('Uploaden is niet gelukt.');
      const uploaded = await response.json();
      const url = Array.isArray(uploaded) ? uploaded[0]?.url : uploaded?.url;
      if (!url) throw new Error('Uploaden is niet gelukt.');
      if (await save({ avatar: url }, 'Profielfoto opgeslagen')) {
        setAvatar(url);
      }
    } catch (err) {
      setState({
        kind: 'error',
        message: errorMessageOf(err, 'Uploaden is niet gelukt.'),
      });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function removeAvatar() {
    if (await save({ avatar: null }, 'Profielfoto verwijderd')) {
      setAvatar(null);
    }
  }

  async function saveNickName(event: React.FormEvent) {
    event.preventDefault();
    const value = nickName.trim();
    if (value && value.length < minLength) {
      setNickNameError(`Gebruik minimaal ${minLength} tekens.`);
      return;
    }
    setNickNameError('');
    await save({ nickName: value }, 'Gebruikersnaam opgeslagen');
  }

  return (
    <div className="account-section account-profile">
      <Heading level={2}>{title || 'Profiel'}</Heading>
      {description ? <Paragraph>{description}</Paragraph> : null}

      {allowAvatar ? (
        <div className="account-profile__photo">
          <Avatar
            src={avatar}
            name={displayName}
            size={96}
            fallback
            alt={avatar ? 'Jouw profielfoto' : ''}
          />
          {allowUserEdit ? (
            <div className="account-profile__photo-actions">
              <input
                ref={fileInput}
                id={fileInputId}
                className="account-visually-hidden"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadAvatar(file);
                }}
              />
              <Button
                type="button"
                appearance="secondary-action-button"
                disabled={state.kind === 'saving'}
                onClick={() => fileInput.current?.click()}>
                {avatar ? 'Andere foto kiezen' : 'Foto toevoegen'}
              </Button>
              {avatar ? (
                <Button
                  type="button"
                  appearance="subtle-button"
                  disabled={state.kind === 'saving'}
                  onClick={removeAvatar}>
                  Foto verwijderen
                </Button>
              ) : null}
              <Paragraph className="utrecht-form-field-description">
                Je foto is zichtbaar bij je inzendingen en reacties.
              </Paragraph>
            </div>
          ) : null}
        </div>
      ) : null}

      {allowNickname ? (
        <form className="account-profile__nickname" onSubmit={saveNickName}>
          <FormFieldTextbox
            label={nicknameLabel}
            description={nicknameDescription}
            name="nickName"
            autoComplete="username"
            maxLength={maxLength}
            readOnly={!allowUserEdit}
            value={nickName}
            invalid={!!nickNameError}
            errorMessage={nickNameError || undefined}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setNickName(e.target.value)
            }
          />
          {allowUserEdit ? (
            <Button
              type="submit"
              appearance="primary-action-button"
              disabled={state.kind === 'saving'}>
              Gebruikersnaam opslaan
            </Button>
          ) : null}
        </form>
      ) : null}

      <SaveStatus state={state} />
    </div>
  );
}
