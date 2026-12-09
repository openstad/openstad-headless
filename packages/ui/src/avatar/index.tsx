import { buildImagePreviewUrl } from '@openstad-headless/lib/image-crop/crop-url';
import React from 'react';

import './index.css';

export function initialsOf(name?: string | null): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  const first = words[0][0] || '';
  const last = words.length > 1 ? words[words.length - 1][0] || '' : '';
  return (first + last).toUpperCase();
}

type AvatarProps = {
  src?: string | null;
  name?: string | null;
  size?: number;
  // Next to a visible name the photo adds nothing for screen readers, so it is
  // decorative unless an alt text is given.
  alt?: string;
  // Show initials when there is no photo. Lists leave this off so nothing
  // changes for users without a photo.
  fallback?: boolean;
  className?: string;
};

export function Avatar({
  src,
  name,
  size = 32,
  alt = '',
  fallback = false,
  className = '',
}: AvatarProps) {
  const style = { '--osc-avatar-size': `${size}px` } as React.CSSProperties;
  const classes = `osc-avatar ${className}`.trim();

  if (src) {
    return (
      <img
        className={classes}
        style={style}
        src={buildImagePreviewUrl(src, size * 2)}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
      />
    );
  }

  if (!fallback) return null;

  return (
    <span
      className={`${classes} osc-avatar--initials`}
      style={style}
      aria-hidden={alt ? undefined : true}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}>
      {initialsOf(name)}
    </span>
  );
}
