import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// Editor-controlled link fields must pass through safeRelativeUrl.
const cases = [
  [
    'views/partials/header.html',
    ['buttonHref', 'logoHref', 'data.global.accountButtonHref'],
  ],
  ['views/partials/cookie-warning.html', ['data.global.cookiePageLink']],
  ['modules/openstad-timeline-widget/views/widget.html', ['link.url']],
  [
    'modules/openstad-image-widget/views/widget.html',
    ['data.widget.uploadedImageLink'],
  ],
];

describe('editor link fields in templates', () => {
  for (const [file, vars] of cases) {
    it(`${file} filters hrefs`, () => {
      const src = read(file);
      for (const v of vars) {
        const re = new RegExp(
          `href="\\{\\{\\s*${v.replace(/\./g, '\\.')}\\s*\\}\\}"`
        );
        expect(src).not.toMatch(re);
        expect(src).toMatch(
          new RegExp(
            `href="\\{\\{\\s*${v.replace(/\./g, '\\.')}\\s*\\|\\s*safeRelativeUrl\\s*\\}\\}"`
          )
        );
      }
    });
  }
});
