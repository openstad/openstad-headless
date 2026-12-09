import { FormValue } from '@openstad-headless/form/src/form';
import {
  Heading2,
  Heading3,
  Heading4,
  Paragraph,
} from '@utrecht/component-library-react';
import React, { FC, useId, useRef, useState } from 'react';

import RteContent, {
  hasBlockLevelContent,
} from '../../rte-formatting/rte-content';
import { unwrapSingleRootDiv } from '../../rte-formatting/rte-formatting';
import './index.css';

export type BeforeAfterFieldProps = {
  title?: string;
  description?: string;
  fieldKey?: string;
  type?: string;
  headingLevel?: 2 | 3 | 4;
  beforeImage?: string;
  beforeImageAlt?: string;
  beforeLabel?: string;
  afterImage?: string;
  afterImageAlt?: string;
  afterLabel?: string;
  overrideDefaultValue?: FormValue;
  defaultValue?: string;
  prevPageText?: string;
  nextPageText?: string;
  fieldOptions?: { value: string; label: string }[];
};

const KEYBOARD_STEP = 5;
// Hide a label once its image is mostly covered, so it never names the wrong
// picture.
const LABEL_HIDE_BELOW = 20;

export const clampPosition = (value: number): number => {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, Math.round(value)));
};

// Shows the current situation and the new design on top of each other. A
// divider reveals the "before" image on the left and the "after" image on the
// right. Dragging works with mouse, pen and touch (vertical swipes still scroll
// the page); the divider is a native range input so keyboard and screen reader
// users can operate it as well.
const BeforeAfterField: FC<BeforeAfterFieldProps> = ({
  title = '',
  description = '',
  headingLevel = 3,
  beforeImage = '',
  beforeImageAlt = '',
  beforeLabel = '',
  afterImage = '',
  afterImageAlt = '',
  afterLabel = '',
}) => {
  const id = useId();
  const frameRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState(50);

  const before = beforeLabel || 'Huidige situatie';
  const after = afterLabel || 'Nieuw ontwerp';

  const HeadingComponent =
    headingLevel === 2 ? Heading2 : headingLevel === 4 ? Heading4 : Heading3;

  const positionFromPointer = (clientX: number) => {
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0) return;
    setPosition(clampPosition(((clientX - rect.left) / rect.width) * 100));
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    draggingRef.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore: some browsers refuse capture for synthetic events
    }
    positionFromPointer(event.clientX);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    positionFromPointer(event.clientX);
  };

  const stopDragging = (event: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };

  // Arrow keys move in larger steps than the native 1%, so keyboard users
  // don't need twenty presses to see a difference.
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const delta =
      event.key === 'ArrowLeft' || event.key === 'ArrowDown'
        ? -KEYBOARD_STEP
        : event.key === 'ArrowRight' || event.key === 'ArrowUp'
          ? KEYBOARD_STEP
          : 0;
    if (!delta) return;
    event.preventDefault();
    setPosition((current) => clampPosition(current + delta));
  };

  const hasBothImages = !!beforeImage && !!afterImage;

  return (
    <div className="before-after-field">
      {title && (
        <HeadingComponent className="before-after-title" id={`${id}-title`}>
          <RteContent
            content={title}
            unwrapSingleRootDiv={true}
            forceInline={true}
          />
        </HeadingComponent>
      )}
      {description &&
        (hasBlockLevelContent(unwrapSingleRootDiv(description)) ? (
          <div className="before-after-description" id={`${id}-description`}>
            <RteContent content={description} unwrapSingleRootDiv={true} />
          </div>
        ) : (
          <Paragraph
            className="before-after-description"
            id={`${id}-description`}>
            <RteContent content={description} unwrapSingleRootDiv={true} />
          </Paragraph>
        ))}

      {hasBothImages && (
        <div
          className="before-after-frame"
          ref={frameRef}
          style={{ '--before-after-position': `${position}%` } as any}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDragging}
          onPointerCancel={stopDragging}>
          <img
            className="before-after-image --after"
            src={afterImage}
            alt={afterImageAlt}
            draggable={false}
          />
          <img
            className="before-after-image --before"
            src={beforeImage}
            alt={beforeImageAlt}
            draggable={false}
          />

          <input
            className="before-after-range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={position}
            aria-label={`Schuif tussen ${before} en ${after}`}
            aria-valuetext={`${position}% ${before}, ${100 - position}% ${after}`}
            aria-describedby={description ? `${id}-description` : undefined}
            onKeyDown={onKeyDown}
            onChange={(event) =>
              setPosition(clampPosition(Number(event.target.value)))
            }
          />

          <div className="before-after-divider" aria-hidden="true" />
          {/* A sibling of the divider rather than its child, so its position
              can be clamped to the frame and it is never cut off at 0% or
              100%. */}
          <span className="before-after-handle" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
            </svg>
          </span>

          <span
            className={`before-after-label --before${
              position < LABEL_HIDE_BELOW ? ' --hidden' : ''
            }`}
            aria-hidden="true">
            {before}
          </span>
          <span
            className={`before-after-label --after${
              position > 100 - LABEL_HIDE_BELOW ? ' --hidden' : ''
            }`}
            aria-hidden="true">
            {after}
          </span>
        </div>
      )}
    </div>
  );
};

export { BeforeAfterField };
export default BeforeAfterField;
