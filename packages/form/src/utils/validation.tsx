import { stripHtmlTags } from '@openstad-headless/lib/strip-html-tags';
import { isMatrixAnswerForRow } from '@openstad-headless/ui/src/form-elements/matrix/matrix-answer';
import {
  EMPTY_MODBREAK_MESSAGE,
  hasModBreakContent,
} from '@openstad-headless/ui/src/form-elements/modbreak/normalize-modbreaks';
import { z } from 'zod';

import { CombinedFieldPropsWithType } from '../props';

const toFiniteInt = (value: unknown, fallback: number): number => {
  if (value === null || typeof value === 'undefined' || value === '') {
    return fallback;
  }

  const n = typeof value === 'number' ? value : Number(String(value));
  if (!Number.isFinite(n)) return fallback;

  return Math.floor(n);
};

const toMinInt = (value: unknown): number => {
  // minCharacters <= 0 is effectively "no minimum"
  const n = toFiniteInt(value, 0);
  return n > 0 ? n : 0;
};

const toMaxInt = (value: unknown): number => {
  // maxCharacters <= 0 or non-numeric is effectively "no maximum"
  const n = toFiniteInt(value, Infinity);
  return n > 0 ? n : Infinity;
};

export const getSchemaForField = (field: CombinedFieldPropsWithType) => {
  const fileSchema = z.object({
    name: z.string(),
    url: z.string(),
  });

  const fieldTitle =
    'title' in field && field.title ? ` '${stripHtmlTags(field.title)}' ` : ' ';

  switch (field.type) {
    case 'text':
      // Some widgets (e.g. Enquete) want an "email field" while still using the generic text field type.
      // We model that as a variant so the UI can render `type="email"` and the schema can validate it.
      if ((field as any)?.variant === 'email') {
        const requiredWarning =
          field.requiredWarning || 'Het veld' + fieldTitle + 'is verplicht';

        // ponytail: 3.3.1 wil dat de melding benoemt wát er mis is. "Vul een
        // geldig e-mailadres in" is een opdracht — na het invullen leest dat
        // als "je hebt niks ingevuld". Zelfde tekst als de auth-server al
        // gebruikt (jquery.validate.nl.js), zodat het formulier en de login
        // hetzelfde zeggen.
        const emailWarning =
          (field as any)?.emailError ||
          'Dit is geen geldig e-mailadres. Gebruik het formaat naam@domein.nl.';

        const max = toMaxInt((field as any)?.maxCharacters);
        let maxWarning =
          field.maxCharactersError ||
          'De tekst mag niet langer zijn dan {maxCharacters} tekens';
        maxWarning = maxWarning.replace('{maxCharacters}', String(max));

        if (field.fieldRequired) {
          // Empty should show the required warning, non-empty but invalid should show the email warning.
          let schema = z.string().min(1, requiredWarning).email(emailWarning);
          if (Number.isFinite(max)) schema = schema.max(max, maxWarning);
          return schema;
        }

        // When not required the value is typically an empty string, not `undefined`.
        // Allow '' but validate any other value.
        return z.union([
          z.literal(''),
          (() => {
            let schema = z.string().email(emailWarning);
            if (Number.isFinite(max)) schema = schema.max(max, maxWarning);
            return schema;
          })(),
        ]);
      }

      const maxRaw = toMaxInt((field as any)?.maxCharacters);
      const minRaw = toMinInt((field as any)?.minCharacters);

      const max = maxRaw;
      let min = minRaw;

      // If both are configured but contradictory, prefer a non-crashing, non-surprising clamp.
      if (Number.isFinite(max) && min > max) {
        min = max;
      }

      let minWarning =
        field.minCharactersError ||
        'De tekst mag niet korter zijn dan {minCharacters} tekens';

      if (field.fieldRequired && min == 0) {
        min = 1;
        minWarning =
          field.requiredWarning || 'Het veld' + fieldTitle + 'is verplicht';
      } else {
        minWarning = minWarning.replace('{minCharacters}', min.toString());
      }

      let maxWarning =
        field.maxCharactersError ||
        'De tekst mag niet langer zijn dan {maxCharacters} tekens';
      maxWarning = maxWarning.replace('{maxCharacters}', String(max));

      if (field.fieldRequired) {
        let schema = z.string().min(min, minWarning);
        if (Number.isFinite(max)) schema = schema.max(max, maxWarning);
        return schema;
      } else {
        let schema = z.string().min(min, minWarning);
        if (Number.isFinite(max)) schema = schema.max(max, maxWarning);
        return schema.optional();
      }

    case 'checkbox': {
      const minChoicesNum = toMinInt(field.minChoices);
      const isRequired =
        typeof field.fieldRequired !== 'undefined' && field.fieldRequired;

      if (minChoicesNum > 0) {
        const minMessage = field.minChoicesMessage
          ? field.minChoicesMessage.replace(
              '{minChoices}',
              String(minChoicesNum)
            )
          : `Selecteer minimaal ${minChoicesNum} opties.`;
        return z.preprocess(
          (value) => (value === undefined || value === null ? '' : value),
          z.string().refine(
            (value) => {
              try {
                const parsed = JSON.parse(value || '[]');
                return Array.isArray(parsed) && parsed.length >= minChoicesNum;
              } catch {
                return false;
              }
            },
            { message: minMessage }
          )
        );
      }

      if (isRequired) {
        return z
          .string()
          .min(
            3,
            field.requiredWarning || 'Het veld' + fieldTitle + 'is verplicht'
          );
      }

      return undefined;
    }
    case 'documentUpload':
    case 'imageUpload': {
      const isFieldRequired =
        typeof field.fieldRequired !== 'undefined' && field.fieldRequired;
      const isCropRequired =
        field.type === 'imageUpload' &&
        !!(field as any).imageCropEnabled &&
        !!(field as any).imageCropRequired;

      if (!isFieldRequired && !isCropRequired) {
        return undefined;
      }

      let uploadSchema = z.array(fileSchema);
      if (isFieldRequired) {
        uploadSchema = uploadSchema.min(
          1,
          field.requiredWarning || 'Het veld' + fieldTitle + 'is verplicht'
        );
      }
      if (isCropRequired) {
        return uploadSchema.refine(
          (uploads) => uploads.every((upload) => upload.url.includes('/:/cr=')),
          { message: 'Snijd de afbeelding(en) eerst bij.' }
        );
      }

      return uploadSchema;
    }
    case 'map':
      const mapSchema = z.object({
        lat: z.number().optional(),
        lng: z.number().optional(),
      });

      if (typeof field.fieldRequired !== 'undefined' && field.fieldRequired) {
        return mapSchema.refine((value) => Object.keys(value).length > 0, {
          message:
            field.requiredWarning || 'Het veld' + fieldTitle + 'is verplicht',
        });
      }

      return mapSchema.optional();

    case 'radiobox':
    case 'select':
    case 'tickmark-slider':
    case 'imageChoice':
      if (typeof field.fieldRequired !== 'undefined' && field.fieldRequired) {
        const warning: string =
          'customWarning' in field
            ? (field.customWarning as string)
            : 'Het veld' + fieldTitle + 'is verplicht';
        return z.string().nonempty(warning);
      } else {
        return undefined;
      }
    case 'hidden':
      return undefined;

    case 'matrix':
      if (typeof field.fieldRequired !== 'undefined' && field.fieldRequired) {
        const warning: string =
          'customWarning' in field
            ? (field.customWarning as string)
            : 'Het veld' + fieldTitle + 'is verplicht';
        const triggers =
          field?.matrix?.rows?.map((row) => row?.trigger).filter(Boolean) || [];
        const uniqueTriggers = Array.from(new Set(triggers));

        return z.array(z.string()).refine(
          (answers) =>
            uniqueTriggers.every((trigger) => {
              return answers.some((answer) =>
                isMatrixAnswerForRow(answer, trigger)
              );
            }),
          { message: warning }
        );
      } else {
        return undefined;
      }

    case 'sort':
      if (typeof field.fieldRequired !== 'undefined' && field.fieldRequired) {
        return z
          .string()
          .min(
            1,
            field.requiredWarning || 'Het veld' + fieldTitle + 'is verplicht'
          );
      } else {
        return undefined;
      }

    // Default value for range is "50", so it's never empty.
    // If skipQuestion is true, the value is ignored anyway.
    // Therefore, we don't need validation here.
    case 'range':
      return undefined;

    case 'timeline':
      if (typeof field.fieldRequired !== 'undefined' && field.fieldRequired) {
        const timelineLinkSchema = z
          .object({
            url: z.string(),
            title: z.string().optional(),
            kind: z.enum(['link', 'document']).optional(),
          })
          .passthrough();
        const timelineItemSchema = z
          .object({
            activeFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            title: z.string().optional(),
            description: z.string().optional(),
            links: z.array(timelineLinkSchema).optional(),
          })
          .passthrough();
        return z
          .array(timelineItemSchema)
          .min(
            1,
            'requiredWarning' in field && field.requiredWarning
              ? field.requiredWarning
              : 'Het veld' + fieldTitle + 'is verplicht'
          );
      }
      return undefined;

    case 'resourceLink':
      if (typeof field.fieldRequired !== 'undefined' && field.fieldRequired) {
        return z
          .array(z.object({ source: z.string(), id: z.string() }).passthrough())
          .min(
            1,
            'requiredWarning' in field && field.requiredWarning
              ? field.requiredWarning
              : 'Het veld' + fieldTitle + 'is verplicht'
          );
      }
      return undefined;

    case 'modbreak':
      return z
        .any()
        .refine(
          (items) =>
            !Array.isArray(items) ||
            items.every((item) => hasModBreakContent(item?.description)),
          EMPTY_MODBREAK_MESSAGE
        );

    default:
      return undefined;
  }
};
