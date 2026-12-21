import { buildImagePreviewUrl } from '@openstad-headless/lib/image-crop/crop-url';
import { ClickableImage } from '@openstad-headless/ui/src/clickable-image';
import React from 'react';

const PREVIEW_MAX_SIZE = 640;

type CommentImagesProps = {
  images?: Array<{ url: string; name?: string }> | null;
};

export function CommentImages({ images }: CommentImagesProps) {
  if (!Array.isArray(images) || images.length === 0) return null;

  return (
    <div className="comment-images">
      {images.map((image) => (
        <ClickableImage
          key={image.url}
          clickable
          src={image.url}
          alt="Afbeelding bij de reactie"
          label="Vergroot de afbeelding bij deze reactie">
          <img
            className="comment-image"
            src={buildImagePreviewUrl(image.url, PREVIEW_MAX_SIZE)}
            alt=""
            loading="lazy"
          />
        </ClickableImage>
      ))}
    </div>
  );
}
