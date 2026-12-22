import { z } from 'zod';

/**
 * Global Dutch error map for zod.
 *
 * The admin UI is Dutch, so zod's built-in English default messages
 * ("Required", "Expected string, received number", …) must never surface in the
 * save bar or form validation. Importing this module once (in _app.tsx) installs
 * the map process-wide. Custom per-field messages (e.g. `z.string().min(1, '…')`)
 * still take precedence — this only replaces the untranslated defaults.
 */
const dutchErrorMap: z.ZodErrorMap = (issue) => {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.input === undefined || issue.input === null) {
        return { message: 'Dit veld is verplicht.' };
      }
      return { message: 'Ongeldige waarde.' };
    case 'too_small':
      if (issue.origin === 'string') {
        return Number(issue.minimum) === 1
          ? { message: 'Dit veld is verplicht.' }
          : { message: `Minimaal ${issue.minimum} tekens.` };
      }
      if (issue.origin === 'array') {
        return { message: 'Je moet minimaal één item selecteren.' };
      }
      if (issue.origin === 'number') {
        return { message: `Waarde moet minimaal ${issue.minimum} zijn.` };
      }
      break;
    case 'too_big':
      if (issue.origin === 'string') {
        return { message: `Maximaal ${issue.maximum} tekens.` };
      }
      if (issue.origin === 'array') {
        return { message: `Maximaal ${issue.maximum} items.` };
      }
      if (issue.origin === 'number') {
        return { message: `Waarde mag maximaal ${issue.maximum} zijn.` };
      }
      break;
    case 'invalid_format':
      if (issue.format === 'email') {
        return { message: 'Ongeldig e-mailadres.' };
      }
      if (issue.format === 'url') {
        return { message: 'Ongeldige URL.' };
      }
      break;
    case 'invalid_value':
      return { message: 'Ongeldige keuze.' };
  }
  return undefined;
};

z.config({ customError: dutchErrorMap });
