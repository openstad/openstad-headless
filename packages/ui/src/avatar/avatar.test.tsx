import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Avatar, initialsOf } from './index';

describe('Avatar', () => {
  it('makes initials from the first and last word', () => {
    expect(initialsOf('kim de vries')).toBe('KV');
    expect(initialsOf('Sam')).toBe('S');
    expect(initialsOf('  ')).toBe('');
    expect(initialsOf(undefined)).toBe('');
  });

  it('renders a decorative, resized image when there is a photo', () => {
    const markup = renderToStaticMarkup(
      <Avatar src="https://img.example/image/abc.jpg" name="Kim" size={40} />
    );
    expect(markup).toContain('<img');
    expect(markup).toContain('alt=""');
    expect(markup).toContain('rs=w:80,h:80');
  });

  it('renders nothing without a photo unless a fallback is asked for', () => {
    expect(renderToStaticMarkup(<Avatar name="Kim" />)).toBe('');
    const markup = renderToStaticMarkup(<Avatar name="Kim Jansen" fallback />);
    expect(markup).toContain('KJ');
    expect(markup).toContain('aria-hidden="true"');
  });
});
