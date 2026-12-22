import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { EmailPreviewFrame } from './email-preview-frame';

describe('EmailPreviewFrame', () => {
  it('renders the template in a fully sandboxed iframe', () => {
    const html = renderToStaticMarkup(
      <EmailPreviewFrame html="<script>alert(1)</script>" />
    );
    expect(html).toMatch(/sandbox=""/);
    expect(html).not.toMatch(/allow-scripts|allow-same-origin/);
  });
});
