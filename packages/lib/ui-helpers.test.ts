// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';

import { elipsizeHTML } from './ui-helpers';

describe('elipsizeHTML', () => {
  const render = (html: string, max = 100) => {
    const el = document.createElement('div');
    el.innerHTML = elipsizeHTML(html, max);
    return el;
  };

  test('keeps escaped text as text', () => {
    const el = render('a&lt;style&gt;*{color:red}', 100);
    expect(el.querySelector('style')).toBeNull();
    expect(el.textContent).toBe('a<style>*{color:red}');
  });

  test('keeps escaped form markup as text when truncating', () => {
    const el = render('a&lt;form&gt;&lt;input&gt;', 6);
    expect(el.querySelector('form, input')).toBeNull();
  });

  test('keeps allowed markup and truncates', () => {
    const el = render('<p>Hello <strong>world</strong></p>', 8);
    expect(el.querySelector('strong')).not.toBeNull();
    expect(el.textContent).toBe('Hello wo...');
  });
});
