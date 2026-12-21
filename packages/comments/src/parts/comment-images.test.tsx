import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CommentImages } from './comment-images';

const render = (images: any) =>
  renderToStaticMarkup(<CommentImages images={images} />);

describe('CommentImages (comments widget)', () => {
  it('renders nothing when the comment has no image', () => {
    expect(render(undefined)).toBe('');
    expect(render(null)).toBe('');
    expect(render([])).toBe('');
  });

  it('renders a resized preview that opens the image large', () => {
    const html = render([
      { url: 'https://img.test/image/a.jpg', name: 'a.jpg' },
    ]);

    expect(html).toContain('class="comment-images"');
    expect(html).toContain('role="button"');
    expect(html).toContain(
      'aria-label="Vergroot de afbeelding bij deze reactie"'
    );
    expect(html).toContain(
      'src="https://img.test/image/a.jpg/:/rs=w:640,h:640"'
    );
  });
});
