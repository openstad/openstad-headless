import { describe, expect, it } from 'vitest';

import { commentImageUploadField } from './comment-image-upload';

describe('commentImageUploadField', () => {
  it('describes one optional jpg, png or webp image of at most 10 MB', () => {
    const field = commentImageUploadField({});

    expect(field).toMatchObject({
      type: 'imageUpload',
      fieldKey: 'images',
      multiple: false,
      allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
      maxUploadSizeMB: 10,
    });
    expect(field.fieldRequired).toBeUndefined();
  });

  it('passes the upload url and the api settings of the widget', () => {
    const field = commentImageUploadField({
      imageUrl: 'https://api.test/api/project/2/upload',
      api: { url: 'https://api.test' },
      projectId: '2',
    });

    expect(field.imageUrl).toBe('https://api.test/api/project/2/upload');
    expect(field.api).toEqual({ url: 'https://api.test' });
    expect(field.projectId).toBe('2');
  });
});
