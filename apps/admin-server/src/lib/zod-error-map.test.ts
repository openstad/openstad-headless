import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import './zod-error-map';

const messageOf = (schema: z.ZodTypeAny, input: unknown) => {
  const result = schema.safeParse(input);
  if (result.success) return null;
  return result.error.issues[0].message;
};

describe('Dutch zod error map', () => {
  it('asks for a value when a required field is missing or null', () => {
    const schema = z.object({ name: z.string() });
    expect(messageOf(schema, {})).toBe('Dit veld is verplicht.');
    expect(messageOf(schema, { name: null })).toBe('Dit veld is verplicht.');
  });

  it('names a value of the wrong type invalid', () => {
    expect(messageOf(z.string(), 5)).toBe('Ongeldige waarde.');
    expect(messageOf(z.coerce.number(), 'abc')).toBe('Ongeldige waarde.');
  });

  it('translates minimum lengths and amounts', () => {
    expect(messageOf(z.string().min(1), '')).toBe('Dit veld is verplicht.');
    expect(messageOf(z.string().min(3), 'a')).toBe('Minimaal 3 tekens.');
    expect(messageOf(z.array(z.string()).min(1), [])).toBe(
      'Je moet minimaal één item selecteren.'
    );
    expect(messageOf(z.number().min(5), 1)).toBe(
      'Waarde moet minimaal 5 zijn.'
    );
  });

  it('translates maximum lengths and amounts', () => {
    expect(messageOf(z.string().max(2), 'abc')).toBe('Maximaal 2 tekens.');
    expect(messageOf(z.array(z.string()).max(1), ['a', 'b'])).toBe(
      'Maximaal 1 items.'
    );
    expect(messageOf(z.number().max(5), 9)).toBe('Waarde mag maximaal 5 zijn.');
  });

  it('translates invalid e-mail addresses and urls', () => {
    expect(messageOf(z.string().email(), 'geen-adres')).toBe(
      'Ongeldig e-mailadres.'
    );
    expect(messageOf(z.string().url(), 'geen url')).toBe('Ongeldige URL.');
  });

  it('translates an invalid choice', () => {
    expect(messageOf(z.enum(['a', 'b']), 'c')).toBe('Ongeldige keuze.');
  });

  it('keeps a message that the schema sets itself', () => {
    expect(messageOf(z.string().min(1, 'Vul een titel in.'), '')).toBe(
      'Vul een titel in.'
    );
  });

  it('falls back to a message for issues it does not translate', () => {
    expect(typeof messageOf(z.string().regex(/^x$/), 'y')).toBe('string');
  });
});
