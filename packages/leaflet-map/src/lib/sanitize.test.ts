import { describe, expect, test } from 'vitest';

import { sanitizeColor } from './sanitize';

describe('sanitizeColor', () => {
  test.each([
    '#fff',
    '#555588',
    'red',
    'rgb(255, 0, 0)',
    'rgba(0,0,0,0.5)',
    'rgb(0 0 0 / 50%)',
    'hsl(120, 50%, 50%)',
  ])('keeps %s', (color) => {
    expect(sanitizeColor(color)).toBe(color);
  });

  test.each([
    'rgb(a"/><img src=x onerror=alert`1`>)',
    'rgb(1,2,3)"><svg onload=alert(1)>',
    'rgb(1,2,"3")',
    'hsl(1 2 3 <b>)',
  ])('falls back for %s', (color) => {
    expect(sanitizeColor(color)).toBe('#000000');
  });
});
