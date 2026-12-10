import * as RadixDialog from '@radix-ui/react-dialog';
import React from 'react';

import './index.css';

type LightboxProps = {
  src: string;
  alt?: string;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  caption?: React.ReactNode;
};

export const Lightbox = ({
  src,
  alt = '',
  onClose,
  returnFocusRef,
  caption,
}: LightboxProps) => {
  return (
    <RadixDialog.Root
      open={true}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <RadixDialog.Portal>
        <div className="openstad">
          <RadixDialog.Overlay className="osc-lightbox-overlay" />
          <RadixDialog.Content
            className="osc-lightbox-content"
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => {
              if (!returnFocusRef?.current) return;
              event.preventDefault();
              returnFocusRef.current.focus();
            }}>
            <RadixDialog.Title className="osc-lightbox-srtitle">
              Afbeelding uitvergroot
            </RadixDialog.Title>
            <RadixDialog.Close asChild>
              <button
                className="osc-lightbox-close"
                aria-label="Sluiten"
                type="button">
                ✕
              </button>
            </RadixDialog.Close>
            {caption ? (
              <figure className="osc-lightbox-figure">
                <img className="osc-lightbox-image" src={src} alt={alt} />
                <figcaption className="osc-lightbox-caption">
                  {caption}
                </figcaption>
              </figure>
            ) : (
              <img className="osc-lightbox-image" src={src} alt={alt} />
            )}
          </RadixDialog.Content>
        </div>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
};
