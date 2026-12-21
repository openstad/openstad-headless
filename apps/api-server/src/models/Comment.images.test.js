import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');

const atMostOneImage = db.Comment.rawAttributes.images.validate.atMostOneImage;

describe('Comment.images', () => {
  it('keeps only the url and a cleaned name', () => {
    const comment = db.Comment.build({
      images: [
        {
          url: ' https://img.test/image/a.jpg ',
          name: '<b>a.jpg</b>',
          extra: 'dropped',
        },
      ],
    });

    expect(comment.images).toEqual([
      { url: 'https://img.test/image/a.jpg', name: 'a.jpg' },
    ]);
  });

  it('drops entries without a url', () => {
    const comment = db.Comment.build({ images: [{ name: 'a.jpg' }] });

    expect(comment.images).toEqual([]);
  });

  it('accepts no image or one image', () => {
    expect(() => atMostOneImage([])).not.toThrow();
    expect(() =>
      atMostOneImage([{ url: 'https://img.test/a.jpg' }])
    ).not.toThrow();
  });

  it('refuses more than one image', () => {
    expect(() =>
      atMostOneImage([
        { url: 'https://img.test/a.jpg' },
        { url: 'https://img.test/b.jpg' },
      ])
    ).toThrow('maximaal één afbeelding');
  });

  it('can only be changed by an editor after creation', () => {
    expect(db.Comment.rawAttributes.images.auth).toEqual({
      updateableBy: 'editor',
    });
  });

  it('is included in the forced reply attributes of includeRepliesOnComments', () => {
    const scope = db.Comment.options.scopes.includeRepliesOnComments(undefined);
    expect(scope.include[0].attributes).toContain('images');
  });
});
