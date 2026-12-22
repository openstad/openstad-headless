import { redirectTo } from '@openstad-headless/lib/sanitize-url';
import type { Marker as LeafletMarkerType, LeafletMouseEvent } from 'leaflet';
import React, { useEffect, useRef } from 'react';
import { Marker as LeafletMarker } from 'react-leaflet';
// @ts-ignore
import { useMap } from 'react-leaflet/hooks';

// @ts-ignore
import { addToClassname, removeFromClassName } from '../../lib/class-name.js';
import MarkerIcon from './marker-icon';
import type { MarkerProps } from './types/marker-props';

export default function Marker({
  lat = undefined,
  lng = undefined,
  isFaded = false,
  isSelected = false,
  isVisible = true,
  icon = undefined,
  iconCreateFunction = undefined,
  defaultIcon = undefined,
  href = undefined,
  onMouseDown = undefined,
  onMouseUp = undefined,
  onDragStart = undefined,
  onDragEnd = undefined,
  title = undefined,
  ...props
}: MarkerProps) {
  const map = useMap();
  const markerRef = useRef<LeafletMarkerType | null>(null);

  // icon
  let iconTitle: string | undefined;
  if (icon) {
    try {
      icon = JSON.parse(icon as string);
    } catch (err) {}
    iconTitle = (icon as any)?.title;
    const iconClassTarget = (icon as any)?.options || icon;
    addToClassname(iconClassTarget, 'osc-map-marker', { before: true });
    isFaded
      ? addToClassname(iconClassTarget, 'osc-map-marker-faded')
      : removeFromClassName(iconClassTarget, 'osc-map-marker-faded');
    isSelected
      ? addToClassname(iconClassTarget, 'osc-map-marker-selected')
      : removeFromClassName(iconClassTarget, 'osc-map-marker-selected');
  }
  icon = MarkerIcon({ icon, iconCreateFunction, defaultIcon });

  let eventHandlers: {
    [eventname: string]: (e: LeafletMouseEvent) => void;
  } = {};

  for (let eventname of [
    'click',
    'mouseDown',
    'mouseUp',
    'dragStart',
    'dragEnd',
  ]) {
    let EventName =
      'on' + eventname.charAt(0).toUpperCase() + eventname.slice(1);
    eventname = eventname.toLowerCase();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    let onEvent = (props as any)[EventName] || [];
    if (!Array.isArray(onEvent)) onEvent = [onEvent];

    if (EventName === 'onClick' && href) {
      onEvent.push(() => {
        redirectTo(href);
      });
    }

    if (onEvent.length) {
      eventHandlers[eventname] = (e: LeafletMouseEvent) => {
        onEvent.forEach(
          (func: ((e: LeafletMouseEvent, map: any) => void) | string) => {
            let customEvent = new CustomEvent('osc-map-marker-click', {
              detail: e,
            });
            window.dispatchEvent(customEvent);

            if (typeof func === 'string') {
              const resolvedFunction = (globalThis as Record<string, any>)[
                func
              ];

              if (typeof resolvedFunction === 'function') {
                resolvedFunction(e, map);
              } else {
                console.warn(
                  `Function "${func}" is not defined on globalThis.`
                );
              }
            } else {
              func(e, map);
            }
          }
        );
      };
    }
  }

  const handleClick = eventHandlers['click'];
  if (handleClick) {
    eventHandlers['keydown'] = (e: any) => {
      const key = e?.originalEvent?.key;
      if (key === 'Enter' || key === ' ') {
        e.originalEvent.preventDefault();
        handleClick(e);
      }
    };
  }

  let draggable = eventHandlers['dragstart'] || eventHandlers['dragend'];

  const ariaLabel = title || iconTitle || 'Locatie pin';

  useEffect(() => {
    const el = markerRef.current?.getElement?.();
    if (el) {
      el.setAttribute('aria-label', ariaLabel);
    }
  }, [ariaLabel]);

  return isVisible && typeof lat === 'number' && typeof lng === 'number' ? (
    <LeafletMarker
      {...props}
      ref={markerRef}
      draggable={!!draggable}
      eventHandlers={eventHandlers}
      icon={icon}
      position={[lat, lng]}
    />
  ) : null;
}
