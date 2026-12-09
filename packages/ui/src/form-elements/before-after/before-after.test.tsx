import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import BeforeAfterField, { clampPosition } from '.';

const props = {
  title: 'Het nieuwe plein',
  beforeImage: 'https://example.com/voor.jpg',
  beforeImageAlt: 'Parkeerplaats met auto’s',
  afterImage: 'https://example.com/na.jpg',
  afterImageAlt: 'Plein met bomen en bankjes',
};

describe('BeforeAfterField', () => {
  it('renders both images with their alt texts and a range input', () => {
    const markup = renderToStaticMarkup(<BeforeAfterField {...props} />);
    expect(markup).toContain('alt="Parkeerplaats met auto’s"');
    expect(markup).toContain('alt="Plein met bomen en bankjes"');
    expect(markup).toContain('type="range"');
    expect(markup).toContain(
      'aria-valuetext="50% Huidige situatie, 50% Nieuw ontwerp"'
    );
  });

  it('uses the configured labels', () => {
    const markup = renderToStaticMarkup(
      <BeforeAfterField {...props} beforeLabel="2024" afterLabel="2027" />
    );
    expect(markup).toContain('>2024<');
    expect(markup).toContain('>2027<');
    expect(markup).toContain('aria-label="Schuif tussen 2024 en 2027"');
  });

  it('renders no slider while an image is missing', () => {
    const markup = renderToStaticMarkup(
      <BeforeAfterField {...props} afterImage="" />
    );
    expect(markup).toContain('Het nieuwe plein');
    expect(markup).not.toContain('type="range"');
  });

  it('renders the handle beside the divider so CSS can keep it inside the frame', () => {
    const markup = renderToStaticMarkup(<BeforeAfterField {...props} />);
    expect(markup).toContain(
      '<div class="before-after-divider" aria-hidden="true"></div>'
    );
    expect(markup).toContain(
      '<span class="before-after-handle" aria-hidden="true">'
    );
  });

  it('keeps the position between 0 and 100', () => {
    expect(clampPosition(-12)).toBe(0);
    expect(clampPosition(42.6)).toBe(43);
    expect(clampPosition(180)).toBe(100);
    expect(clampPosition(NaN)).toBe(50);
  });
});
