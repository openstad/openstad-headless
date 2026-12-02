import DataStore from '@openstad-headless/data-store/src';
import { loadWidget } from '@openstad-headless/lib/load-widget';
import { BaseProps, ProjectSettingProps } from '@openstad-headless/types';
import { Banner, Spacer } from '@openstad-headless/ui/src';
import { FormFieldLabel } from '@openstad-headless/ui/src/form-elements/form-field-label';
import '@utrecht/component-library-css';
import {
  Button,
  Checkbox,
  Fieldset,
  FieldsetLegend,
  FormField,
  FormFieldTextbox,
  FormLabel,
  Heading,
  Paragraph,
} from '@utrecht/component-library-react';
import '@utrecht/design-tokens/dist/root.css';
import React, { useEffect, useState } from 'react';
import { useSWRConfig } from 'swr';

import hasRole from '../../lib/has-role';
import './account.css';
import { FollowsList } from './parts/follows-list';
import { NotificationSettings } from './parts/notification-settings';
import { ProfileSection } from './parts/profile-section';
import {
  SaveState,
  SaveStatus,
  errorMessageOf,
  idle,
} from './parts/save-status';

export type AccountWidgetProps = BaseProps &
  AccountProps &
  ProjectSettingProps & {
    resourceId?: string;
    imageUrl?: string;
  };

export type AccountProps = {
  allowNickname?: boolean;
  minLength?: number;
  maxLength?: number;
  allowUserEdit?: boolean;
  formData?: object;
  overview_title?: string;
  overview_description?: string;
  info_title?: string;
  info_description?: string;
  user_title?: string;
  user_description?: string;
  loginButtonText?: string;
  loginRequiredText?: string;
  showLogoutButton?: boolean;
  showEmailConsentField?: boolean;
  allowAvatar?: boolean;
  profile_title?: string;
  profile_description?: string;
  showNotificationSettings?: boolean;
  notifications_title?: string;
  notifications_description?: string;
  showFollows?: boolean;
  follows_title?: string;
  follows_description?: string;
  noFollowsText?: string;
};

type FormData = {
  email: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  name?: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  straatnaam?: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  huisnummer?: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  postalCode?: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  city?: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  nickname?: {
    label: string | undefined;
    value: string | undefined;
    description?: string | undefined;
  };
  emailNotificationConsent?: {
    label: string | undefined;
    value: boolean | undefined;
    description?: string | undefined;
  };
};

// ponytail: een readonly <input> kan zijn waarde niet afbreken, dus bij 200%
// zoom valt een lange naam of e-mailadres buiten het vakje en is er geen enkele
// manier om de rest te zien — de pagina scrollt niet horizontaal (1.4.4/1.4.10).
// Tekst loopt wél door op een volgende regel. Bewerken gebeurt in een echt
// invoerveld; dit is alleen de kijkmodus.
function ReadonlyField({
  label,
  value,
}: {
  label: string | undefined;
  value: string | undefined;
}) {
  return (
    <div className="account-readonly-field">
      <Paragraph className="account-readonly-field__label">{label}</Paragraph>
      <Paragraph className="account-readonly-field__value">{value}</Paragraph>
    </div>
  );
}

function Account({
  allowNickname = false,
  minLength = 2,
  maxLength = 140,
  allowUserEdit = true,
  overview_title,
  overview_description,
  info_title,
  info_description,
  user_title,
  user_description,
  formData = {
    email: {
      value: '',
      label: 'E-mailadres',
      description: '',
    },
    name: {
      value: '',
      label: 'Naam',
      description: '',
    },
    straatnaam: {
      value: '',
      label: 'Straatnaam',
      description: '',
    },
    huisnummer: {
      value: '',
      label: 'Huisnummer',
      description: '',
    },
    postalCode: {
      value: '',
      label: 'Postcode',
      description: '',
    },
    city: {
      value: '',
      label: 'Woonplaats',
      description: '',
    },
    nickname: {
      value: '',
      label: 'Gebruikersnaam',
      description: '',
    },
    emailNotificationConsent: {
      value: false,
      label: 'E-mail toestemming',
      description:
        'Toestemming om e-mail notificaties te ontvangen wanneer er een reactie is geplaatst op jouw inzending of reactie.',
    },
  },
  loginButtonText = undefined,
  loginRequiredText = undefined,
  showLogoutButton = false,
  showEmailConsentField = false,
  allowAvatar = false,
  profile_title,
  profile_description,
  showNotificationSettings = false,
  notifications_title,
  notifications_description,
  showFollows = false,
  follows_title,
  follows_description,
  noFollowsText,
  ...props
}: AccountWidgetProps) {
  const urlParams = new URLSearchParams(window.location.search);
  const resourceId =
    urlParams.get('openstadResourceId') || props.resourceId || '';

  const [canEditUser, setCanEditUser] = useState(false);
  const [detailsState, setDetailsState] = useState<SaveState>(idle);
  const [editButtonText] = useState([
    ['Gegevens bewerken'],
    ['Gegevens opslaan'],
  ]);
  const [userFormData, setUserFormData] = useState<FormData>(
    formData as FormData
  );
  const [fetchedUser, setFetchedUser] = useState(false);

  const datastore = new DataStore({
    projectId: props.projectId,
    api: props.api,
  });

  const { data: currentUser, isLoading: currentUserIsLoading } =
    datastore.useCurrentUser({
      ...props,
      projectId: props.projectId,
    });

  const { mutate } = useSWRConfig();
  const refreshCurrentUser = () =>
    mutate({ type: 'current-user', projectId: props.projectId });

  const saveUserData = async (data: any) => {
    if (currentUser?.id === undefined) {
      return;
    }

    // Change street and number to address
    const copyObj = Object.assign({}, data) as { [key: string]: any }; // Changed type to any to accommodate different value types
    if (copyObj.huisnummer !== undefined && copyObj.straatnaam !== undefined) {
      copyObj.address = {
        label: 'Adres',
        value: `${copyObj.straatnaam.value ?? ''} ${
          copyObj.huisnummer.value ?? ''
        }`,
      };
      delete copyObj.huisnummer; // Remove huisnummer from the object
      delete copyObj.straatnaam; // Remove straatnaam from the object
    }

    if (copyObj?.nickname !== undefined) {
      copyObj.nickName = copyObj.nickname;
      delete copyObj.nickname;
    }

    // only get values and add id using the modified copyObj
    let updatedData = {
      ...Object.fromEntries(
        Object.entries(copyObj).map(([key, value]) => [
          key,
          typeof value === 'object' && value !== null ? value.value : value,
        ])
      ),
      id: currentUser?.id,
    };

    // these have their own sections that save on their own
    delete (updatedData as any).nickName;
    if (!showEmailConsentField || showNotificationSettings) {
      delete (updatedData as any).emailNotificationConsent;
    }

    await datastore.api.user.update({
      projectId: props.projectId,
      user: {
        ...updatedData,
      },
    });
  };

  const toggleEditDetails = async () => {
    if (!canEditUser) {
      setDetailsState(idle);
      setCanEditUser(true);
      return;
    }
    setDetailsState({ kind: 'saving' });
    try {
      await saveUserData(userFormData);
      setDetailsState({
        kind: 'saved',
        message: 'Je gegevens zijn opgeslagen',
      });
      setCanEditUser(false);
      refreshCurrentUser();
    } catch (err) {
      // stay in edit mode so nothing typed is lost
      setDetailsState({
        kind: 'error',
        message: errorMessageOf(err, 'Opslaan is niet gelukt.'),
      });
    }
  };

  useEffect(() => {
    if (
      currentUser !== undefined &&
      currentUser !== undefined &&
      fetchedUser === false
    ) {
      setFetchedUser(currentUser);

      // Assuming address is a string like "Main Street 24"
      const address = currentUser?.address;
      const addressParts = address?.split(' ');
      const huisnummer = addressParts?.pop();
      const straatnaam = addressParts?.join(' ');

      setUserFormData((prev: FormData) => {
        return {
          ...prev,
          email: {
            label: prev?.email?.label,
            value: currentUser?.email,
            description: prev?.email?.description,
          },
          name: {
            label: prev?.name?.label,
            value: currentUser?.name,
            description: prev?.name?.description,
          },
          straatnaam: {
            label: prev?.straatnaam?.label,
            value: straatnaam,
            description: prev?.straatnaam?.description,
          },
          huisnummer: {
            label: prev?.huisnummer?.label,
            value: huisnummer,
            description: prev?.huisnummer?.description,
          },
          postalCode: {
            label: prev?.postalCode?.label,
            value: currentUser?.postcode,
            description: prev?.postalCode?.description,
          },
          city: {
            label: prev?.city?.label,
            value: currentUser?.city,
            description: prev?.city?.description,
          },
          nickname: {
            label: prev?.nickname?.label,
            value: currentUser?.nickName,
            description: prev?.nickname?.description,
          },
          emailNotificationConsent: {
            label: prev?.emailNotificationConsent?.label,
            value: currentUser?.emailNotificationConsent || false,
            description: prev?.emailNotificationConsent?.description,
          },
        };
      });
    }
  }, [currentUser]);

  function lowercaseFirstLetter(str: string) {
    if (!str) return str;
    return str.charAt(0).toLowerCase() + str.slice(1);
  }

  return (
    <section className="account osc" aria-label="Accountgegevens">
      {currentUserIsLoading ? null : !hasRole(currentUser, 'member') ? (
        <>
          <Banner className="big">
            <Heading level={4} appearance="utrecht-heading-6">
              {loginRequiredText || 'Je moet ingelogd zijn om verder te gaan.'}
            </Heading>
            <Spacer size={1} />
            <Button
              type="button"
              onClick={() => {
                if (props.login?.url) {
                  document.location.href = props.login.url;
                }
              }}
              appearance="primary-action-button">
              {loginButtonText || 'Inloggen'}
            </Button>
          </Banner>
          <Spacer size={2} />
        </>
      ) : (
        <>
          <div>
            {overview_title && <Heading level={2}>{overview_title}</Heading>}
            {overview_description && (
              <Paragraph>{overview_description}</Paragraph>
            )}

            {Object.entries(formData).map(
              (field, index) =>
                field[0] === 'email' && (
                  <div key={index}>
                    <ReadonlyField
                      label={field[1].label}
                      value={userFormData?.email?.value as string}
                    />
                    <Paragraph className="utrecht-form-field-description">
                      Niet aanpasbaar
                    </Paragraph>
                  </div>
                )
            )}
          </div>
          {(allowAvatar || allowNickname) && (
            <ProfileSection
              datastore={datastore}
              projectId={props.projectId}
              currentUser={currentUser}
              imageUrl={props.imageUrl}
              allowAvatar={allowAvatar}
              allowNickname={allowNickname}
              allowUserEdit={allowUserEdit}
              title={profile_title || user_title}
              description={profile_description || user_description}
              nicknameLabel={(formData as FormData)?.nickname?.label}
              nicknameDescription={
                (formData as FormData)?.nickname?.description
              }
              minLength={minLength}
              maxLength={maxLength}
              onSaved={refreshCurrentUser}
            />
          )}

          <div>
            {info_title && <Heading level={2}>{info_title}</Heading>}
            {info_description && <Paragraph> {info_description} </Paragraph>}

            {Object.entries(userFormData).map((field, index) => {
              return field[0] === 'emailNotificationConsent'
                ? showEmailConsentField &&
                    // the notifications section has its own switch for this
                    !showNotificationSettings && (
                      <Fieldset className="consent-checkbox-container">
                        <FieldsetLegend>{field[1].label}</FieldsetLegend>
                        <FormField type="checkbox" key={index}>
                          <FormFieldLabel className="utrecht-form-field__label--checkbox">
                            <FormLabel
                              htmlFor={field[0]}
                              type="checkbox"
                              className="--label-grid"
                              disabled={!canEditUser}>
                              <Checkbox
                                className="utrecht-form-field__input"
                                id={field[0]}
                                name={field[0]}
                                checked={field[1].value as boolean}
                                onChange={(e) => {
                                  const target = e.target as HTMLInputElement; // Type assertion
                                  setUserFormData((prev) => ({
                                    ...prev,
                                    [field[0]]: {
                                      label: field[1].label,
                                      value: target.checked,
                                      description: field[1].description,
                                    },
                                  }));
                                }}
                                disabled={!canEditUser}
                              />
                              <span>{field[1]?.description}</span>
                            </FormLabel>
                          </FormFieldLabel>
                        </FormField>
                      </Fieldset>
                    )
                : field[0] !== 'nickname' &&
                    field[0] !== 'email' &&
                    (!canEditUser ? (
                      <ReadonlyField
                        label={field[1].label}
                        value={field[1].value as string}
                        key={index}
                      />
                    ) : (
                      <FormFieldTextbox
                        label={field[1].label}
                        name={field[1].label}
                        placeholder={field[1].label}
                        // ponytail: autocomplete-doel per persoonsgegeven-veld (1.3.5)
                        autoComplete={
                          {
                            name: 'name',
                            naam: 'name',
                            straatnaam: 'street-address',
                            huisnummer: 'address-line2',
                            postalCode: 'postal-code',
                            postcode: 'postal-code',
                            city: 'address-level2',
                            plaats: 'address-level2',
                          }[field[0] as string]
                        }
                        maxLength={maxLength}
                        minLength={minLength}
                        value={field[1].value as string}
                        onChange={(e) => {
                          const target = e.target as HTMLInputElement; // Type assertion
                          setUserFormData((prev) => ({
                            ...prev,
                            [field[0]]: {
                              label: target.name,
                              value: target.value,
                              description: field[1].description,
                            },
                          }));
                        }}
                        key={index}
                      />
                    ));
            })}

            {allowUserEdit && (
              <Button
                className="account-edit-button"
                appearance={'primary-action-button'}
                disabled={detailsState.kind === 'saving'}
                onClick={toggleEditDetails}>
                {canEditUser ? editButtonText[1] : editButtonText[0]}
              </Button>
            )}
            <SaveStatus state={detailsState} />
          </div>
          {showNotificationSettings && (
            <NotificationSettings
              datastore={datastore}
              projectId={props.projectId}
              currentUser={currentUser}
              title={notifications_title}
              description={notifications_description}
              onSaved={refreshCurrentUser}
            />
          )}

          {showFollows && (
            <FollowsList
              datastore={datastore}
              projectId={props.projectId}
              currentUser={currentUser}
              title={follows_title}
              description={follows_description}
              emptyText={noFollowsText}
            />
          )}

          {showLogoutButton && (
            <div className="account-logout-button-wrapper">
              <Button
                className="account-logout-button"
                appearance="primary-action-button"
                onClick={() => {
                  if (currentUser?.logout) {
                    currentUser.logout({ url: props.logout?.url });
                    return;
                  }

                  if (props.logout?.url) {
                    document.location.href = props.logout.url;
                  }
                }}>
                Uitloggen
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

Account.loadWidget = loadWidget;
export { Account };
