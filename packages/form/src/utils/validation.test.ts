import { describe, expect, test } from 'vitest';

import { getSchemaForField } from './validation';

function firstZodIssueMessage(e: unknown): string | null {
  if (!e || typeof e !== 'object' || !('message' in e)) return null;
  const message = (e as any).message;
  if (typeof message !== 'string') return null;

  try {
    const parsed = JSON.parse(message);
    if (
      Array.isArray(parsed) &&
      parsed[0] &&
      typeof parsed[0].message === 'string'
    ) {
      return parsed[0].message;
    }
  } catch {
    // ignore
  }

  return null;
}

describe('getSchemaForField: text/email variant', () => {
  test('required: empty triggers required warning', () => {
    const field: any = {
      type: 'text',
      title: 'Email',
      fieldKey: 'contactEmail',
      variant: 'email',
      fieldRequired: true,
    };
    const schema = getSchemaForField(field);
    expect(schema).toBeTruthy();

    try {
      schema!.parse('');
      throw new Error('Expected parse to throw');
    } catch (e) {
      expect(firstZodIssueMessage(e)).toMatch(/is verplicht/);
    }
  });

  test('required: invalid email triggers email warning', () => {
    const field: any = {
      type: 'text',
      title: 'Email',
      fieldKey: 'contactEmail',
      variant: 'email',
      fieldRequired: true,
      emailError: 'Geen geldig emailadres',
    };
    const schema = getSchemaForField(field);

    try {
      schema!.parse('not-an-email');
      throw new Error('Expected parse to throw');
    } catch (e) {
      expect(firstZodIssueMessage(e)).toBe('Geen geldig emailadres');
    }
  });

  test('zonder emailError benoemt de standaardmelding de fout, niet de opdracht', () => {
    const field: any = {
      type: 'text',
      title: 'Email',
      fieldKey: 'contactEmail',
      variant: 'email',
      fieldRequired: true,
    };
    const schema = getSchemaForField(field);

    try {
      schema!.parse('not-an-email');
      throw new Error('Expected parse to throw');
    } catch (e) {
      expect(firstZodIssueMessage(e)).toMatch(/geen geldig e-mailadres/i);
    }
  });

  test('optional: empty string allowed, invalid still rejected', () => {
    const field: any = {
      type: 'text',
      title: 'Email',
      fieldKey: 'contactEmail',
      variant: 'email',
      fieldRequired: false,
    };
    const schema = getSchemaForField(field);

    expect(() => schema!.parse('')).not.toThrow();
    expect(() => schema!.parse('test@example.com')).not.toThrow();
    expect(() => schema!.parse('not-an-email')).toThrow();
  });

  test('sanitizes maxCharacters to avoid crashes on nonsense values', () => {
    const field: any = {
      type: 'text',
      title: 'Email',
      fieldKey: 'contactEmail',
      variant: 'email',
      fieldRequired: false,
      maxCharacters: 'not-a-number',
    };
    const schema = getSchemaForField(field);
    expect(() =>
      schema!.parse('this-is-a-very-long-email-address@example.com')
    ).not.toThrow();
  });

  test('negative/zero maxCharacters is treated as "no maximum"', () => {
    const field: any = {
      type: 'text',
      title: 'Email',
      fieldKey: 'contactEmail',
      variant: 'email',
      fieldRequired: false,
      maxCharacters: -1,
    };
    const schema = getSchemaForField(field);
    expect(() =>
      schema!.parse('this-is-a-very-long-email-address@example.com')
    ).not.toThrow();
  });
});

describe('getSchemaForField: modbreak', () => {
  const field: any = {
    type: 'modbreak',
    title: 'Modbreak',
    fieldKey: 'modBreaks',
  };

  test('accepts no modbreaks and modbreaks with content', () => {
    const schema = getSchemaForField(field)!;
    expect(schema.safeParse(undefined).success).toBe(true);
    expect(schema.safeParse([]).success).toBe(true);
    expect(
      schema.safeParse([{ description: '<div>Let op</div>' }]).success
    ).toBe(true);
  });

  test('rejects a modbreak without content', () => {
    const schema = getSchemaForField(field)!;
    const result = schema.safeParse([
      { description: '<div>Let op</div>' },
      { description: '<ul><li><br></li></ul>' },
    ]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      'Vul de inhoud in of verwijder de lege officiële reactie.'
    );
  });
});

describe('getSchemaForField: matrix', () => {
  const field: any = {
    type: 'matrix',
    title: 'Hoe tevreden?',
    fieldKey: 'tevreden',
    fieldRequired: true,
    matrix: {
      rows: [
        { trigger: '1', text: 'Rij een' },
        { trigger: '10', text: 'Rij tien' },
      ],
      columns: [
        { trigger: '0', text: 'Eens' },
        { trigger: '1', text: 'Oneens' },
      ],
    },
  };

  test('does not count an answer in row 10 as an answer in row 1', () => {
    const schema = getSchemaForField(field)!;
    expect(schema.safeParse(['10_0']).success).toBe(false);
  });

  test('requires an answer in every row', () => {
    const schema = getSchemaForField(field)!;
    expect(schema.safeParse(['1_0']).success).toBe(false);
    expect(schema.safeParse(['1_0', '10_1']).success).toBe(true);
  });
});

describe('getSchemaForField: text numeric coercion', () => {
  test('accepts string min/max without throwing', () => {
    const field: any = {
      type: 'text',
      title: 'Omschrijving',
      fieldKey: 'desc',
      fieldRequired: true,
      minCharacters: '2',
      maxCharacters: '5',
    };
    const schema = getSchemaForField(field);

    expect(() => schema!.parse('ab')).not.toThrow();
    expect(() => schema!.parse('a')).toThrow();
    expect(() => schema!.parse('abcdef')).toThrow();
  });
});

describe('resourceLink validation', () => {
  const field = {
    type: 'resourceLink',
    fieldKey: 'links',
    title: 'Koppel stadmaker(s)',
  } as any;

  test('is optional unless required', () => {
    expect(getSchemaForField(field)).toBeUndefined();
  });

  test('requires at least one selected item when required', () => {
    const schema = getSchemaForField({
      ...field,
      fieldRequired: true,
      requiredWarning: 'Kies minimaal een stadmaker',
    });

    let message: string | null = null;
    try {
      schema!.parse([]);
    } catch (e) {
      message = firstZodIssueMessage(e);
    }
    expect(message).toBe('Kies minimaal een stadmaker');
    expect(() =>
      schema!.parse([{ source: 'openstad', id: '2', label: 'Arno' }])
    ).not.toThrow();
  });
});
