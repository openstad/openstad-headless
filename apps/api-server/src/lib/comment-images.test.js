import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const {
  hasCommentImages,
  widgetAllowsCommentImages,
} = require('./comment-images');

describe('hasCommentImages', () => {
  it('is true for a list with an image url', () => {
    expect(hasCommentImages([{ url: 'https://img.test/a.jpg' }])).toBe(true);
  });

  it('is false for missing or empty values', () => {
    expect(hasCommentImages(undefined)).toBe(false);
    expect(hasCommentImages(null)).toBe(false);
    expect(hasCommentImages([])).toBe(false);
    expect(hasCommentImages('')).toBe(false);
  });

  it('is false when no entry has a url', () => {
    expect(hasCommentImages([{ name: 'a.jpg' }, { url: '  ' }])).toBe(false);
  });
});

describe('widgetAllowsCommentImages', () => {
  it('allows images when the widget enables them at the root', () => {
    expect(widgetAllowsCommentImages({ allowCommentImages: true })).toBe(true);
  });

  it('allows images when an embedded comments block enables them', () => {
    expect(
      widgetAllowsCommentImages({
        commentsWidget: { allowCommentImages: true },
      })
    ).toBe(true);
    expect(
      widgetAllowsCommentImages({
        commentsWidget_multiple: { allowCommentImages: true },
      })
    ).toBe(true);
  });

  it('refuses images when nothing enables them', () => {
    expect(widgetAllowsCommentImages(undefined)).toBe(false);
    expect(widgetAllowsCommentImages({})).toBe(false);
    expect(
      widgetAllowsCommentImages({
        allowCommentImages: false,
        commentsWidget: { allowCommentImages: false },
      })
    ).toBe(false);
  });

  it('only accepts a real boolean true', () => {
    expect(widgetAllowsCommentImages({ allowCommentImages: 'true' })).toBe(
      false
    );
  });
});
