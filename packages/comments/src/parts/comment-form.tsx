import DataStore from '@openstad-headless/data-store/src';
import Form from '@openstad-headless/form/src/form';
import type { CombinedFieldPropsWithType } from '@openstad-headless/form/src/props';
import { Spacer } from '@openstad-headless/ui/src';
import '@utrecht/component-library-css';
import '@utrecht/design-tokens/dist/root.css';
import React, { useContext } from 'react';

import { commentImageUploadField } from '../comment-image-upload';
import { CommentWidgetContext } from '../comments';
import type { CommentFormProps } from '../types/comment-form-props';

function CommentForm({
  comment,
  descriptionMinLength = 30,
  descriptionMaxLength = 500,
  formIntro = 'Test',
  placeholder = 'Typ hier uw reactie',
  parentId = 0,
  activeMode = '',
  sentiment = '',
  disableSubmit = false,
  maxCharactersWarning = 'Je hebt nog {maxCharacters} tekens over',
  minCharactersWarning = 'Nog minimaal {minCharacters} tekens',
  minCharactersError = 'De tekst mag niet korter zijn dan {minCharacters} tekens',
  maxCharactersError = 'De tekst mag niet langer zijn dan {maxCharacters} tekens',
  extraFieldsTagGroups = [],
  ...props
}: CommentFormProps) {
  const commentsContext = useContext(CommentWidgetContext);

  const args = {
    comment,
    descriptionMinLength,
    descriptionMaxLength,
    maxCharactersWarning,
    minCharactersWarning,
    minCharactersError,
    maxCharactersError,
    ...props,
  } as CommentFormProps;

  const formFields: Array<CombinedFieldPropsWithType> = [];

  formFields.push({
    type: 'text',
    // ponytail: zichtbaar label i.p.v. alleen placeholder (WCAG 3.3.2); placeholder telt niet als label
    title: 'Uw reactie',
    variant: 'textarea',
    minCharacters: descriptionMinLength,
    maxCharacters: descriptionMaxLength,
    fieldRequired: false,
    requiredWarning: 'Dit veld is verplicht',
    fieldKey: 'description',
    placeholder: commentsContext?.placeholder,
    defaultValue: !parentId ? args.comment?.description : '',
    maxCharactersWarning:
      maxCharactersWarning || 'Je hebt nog {maxCharacters} tekens over',
    minCharactersWarning:
      minCharactersWarning || 'Nog minimaal {minCharacters} tekens',
    minCharactersError:
      minCharactersError ||
      'De tekst mag niet korter zijn dan {minCharacters} tekens',
    maxCharactersError:
      maxCharactersError ||
      'De tekst mag niet langer zijn dan {maxCharacters} tekens',
  });

  if (
    !parentId &&
    !args?.comment?.parentId &&
    extraFieldsTagGroups &&
    Array.isArray(extraFieldsTagGroups) &&
    extraFieldsTagGroups.length > 0
  ) {
    const datastore = new DataStore({
      projectId: props.projectId,
      api: props.api,
    });

    const { data: allTags } = datastore.useTags({
      projectId: props.projectId,
      type: '',
    });

    extraFieldsTagGroups.map((tagGroup) => {
      const options = !!allTags
        ? allTags
            .filter((tag: any) => tag.type === tagGroup.type)
            .map((tag: any) => ({
              label: tag.name,
              value: tag.id,
            }))
        : [];

      const defaultValue =
        args.comment?.tags
          ?.map((tag: any) => {
            if (tag.type === tagGroup.type) {
              return tag.id;
            }
          })
          ?.filter((id: any) => !!id) || [];

      formFields.push({
        type: 'select',
        title: tagGroup.label || 'Tags',
        fieldKey: `tags-${tagGroup.type}`,
        fieldRequired: false,
        multiple: !!tagGroup.multiple,
        choices: options,
        defaultValue: defaultValue.length ? defaultValue : [],
      });
    });
  }

  if (commentsContext?.allowCommentImages && activeMode !== 'edit') {
    formFields.push(commentImageUploadField(commentsContext));
  }

  formFields.push({
    type: 'hidden',
    fieldKey: 'sentiment',
    defaultValue: sentiment === 'none' ? 'no sentiment' : sentiment,
  });

  if (
    typeof args.comment !== 'undefined' &&
    !!parentId &&
    activeMode === 'reply'
  ) {
    formFields.push({
      type: 'hidden',
      fieldKey: 'parentId',
      defaultValue: parentId.toString(),
    });
  }

  if (
    typeof args.comment !== 'undefined' &&
    typeof args.comment.parentId !== 'undefined' &&
    !!args.comment.parentId &&
    activeMode === 'edit'
  ) {
    formFields.push({
      type: 'hidden',
      fieldKey: 'parentId',
      defaultValue: args.comment.parentId.toString(),
    });
  }

  if (
    typeof args.comment !== 'undefined' &&
    typeof args.comment.id !== 'undefined' &&
    activeMode === 'edit'
  ) {
    formFields.push({
      type: 'hidden',
      fieldKey: 'id',
      defaultValue: args.comment.id.toString(),
    });
  }

  if (!commentsContext) {
    return null;
  }

  return (
    <div className="reaction-input-container">
      {commentsContext.formIntro ? <p>{commentsContext.formIntro}</p> : null}
      <Spacer size={1} />
      {args.formIntro ? <p>{args.formIntro}</p> : null}
      <Form
        fields={formFields}
        submitDisabled={disableSubmit}
        submitHandler={props.submitComment}
        allowResetAfterSubmit={false}
        submitText="Versturen"
        title=""
      />
    </div>
  );
}

export { CommentForm as default, CommentForm };
