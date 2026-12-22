import { describe, expect, it } from 'vitest';

import { popupLoginPage } from './popup-login-page.js';

const page = (overrides = {}) =>
  popupLoginPage({
    origin: 'https://site.example.com',
    projectId: 7,
    code: 'olc1_7_code',
    fallbackUrl: 'https://site.example.com/page?openstadlogintoken=olc1_7_code',
    ...overrides,
  });

const scriptBody = (html) =>
  html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));

describe('popupLoginPage', () => {
  it('posts the message to the validated origin only', () => {
    const html = page();

    expect(html).toContain('"https://site.example.com");');
    expect(html).not.toContain("'*'");
    expect(html).not.toContain('"*"');
  });

  it('includes the project id and the login code in the message', () => {
    expect(page()).toContain(
      '{"type":"openstad-login","projectId":7,"code":"olc1_7_code"}'
    );
  });

  it('never puts a jwt in the page', () => {
    expect(page()).not.toContain('"jwt"');
  });

  it('redirects to the fallback url without an opener', () => {
    expect(page()).toContain(
      'window.location.replace("https://site.example.com/page?openstadlogintoken=olc1_7_code");'
    );
  });

  it('escapes values that try to close the script tag', () => {
    const html = page({
      code: '</script><script>alert(1)</script>',
      fallbackUrl: 'https://site.example.com/</script>',
    });

    expect(scriptBody(html)).not.toContain('</script');
    expect(scriptBody(html)).toContain('\\u003c/script>');
  });

  it('does not navigate to a non-web fallback url', () => {
    const html = page({
      fallbackUrl: 'javascript://site.example.com/%0aalert(1)',
    });

    expect(html).not.toContain('javascript:');
    expect(html).toContain(
      'window.location.replace("https://site.example.com")'
    );
  });
});
