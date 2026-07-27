import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const sanitize = require('./sanitize');

const overlay =
  '<article class="intro"><div id="x" style="position:fixed;inset:0">hoi</div><p>tekst</p></article>';

const youtubeEmbed =
  '<iframe src="https://www.youtube.com/embed/zB8YffmXkmQ" title="Video"></iframe>';

describe('sanitize for submitted content', () => {
  for (const name of ['content', 'safeTags']) {
    it(`${name} removes style and id but keeps the markup`, () => {
      const result = sanitize[name](overlay);

      expect(result).not.toContain('style=');
      expect(result).not.toContain('id=');
      expect(result).toContain('<article class="intro">');
      expect(result).toContain('<p>tekst</p>');
    });

    it(`${name} removes iframes`, () => {
      expect(sanitize[name](youtubeEmbed)).not.toContain('<iframe');
    });
  }
});

describe('sanitize for raw widget code', () => {
  it('keeps style and id', () => {
    const result = sanitize.rawInput(overlay);

    expect(result).toContain('id="x"');
    expect(result).toContain('style="position:fixed;inset:0"');
  });

  it('still removes scripts and event handlers', () => {
    const result = sanitize.rawInput(
      '<script>alert(1)</script><div onclick="alert(1)" style="color:red">hoi</div>'
    );

    expect(result).not.toContain('<script>');
    expect(result).not.toContain('onclick');
    expect(result).toContain('hoi');
  });

  it('still removes style tags with their content', () => {
    const result = sanitize.rawInput('<style>.x{color:red}</style><p>hoi</p>');

    expect(result).not.toContain('<style');
    expect(result).not.toContain('.x{');
    expect(result).toContain('hoi');
  });
});

describe('sanitize iframes in raw widget code', () => {
  for (const src of [
    'https://www.youtube.com/embed/zB8YffmXkmQ',
    'https://youtube.com/embed/zB8YffmXkmQ',
    'https://www.youtube-nocookie.com/embed/zB8YffmXkmQ',
    'https://player.vimeo.com/video/76979871',
  ]) {
    it(`keeps an iframe from ${src}`, () => {
      const result = sanitize.rawInput(`<iframe src="${src}"></iframe>`);

      expect(result).toContain(`<iframe src="${src}"`);
    });
  }

  it('keeps the embed attributes and removes event handlers', () => {
    const result = sanitize.rawInput(
      '<iframe src="https://www.youtube.com/embed/zB8YffmXkmQ" title="Video" width="560" height="315" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" style="width:100%" onload="alert(1)" allowfullscreen></iframe>'
    );

    expect(result).toContain('title="Video"');
    expect(result).toContain('width="560"');
    expect(result).toContain('height="315"');
    expect(result).toContain('allow="autoplay; encrypted-media"');
    expect(result).toContain(
      'referrerpolicy="strict-origin-when-cross-origin"'
    );
    expect(result).toContain('style="width:100%"');
    expect(result).toContain('allowfullscreen');
    expect(result).not.toContain('onload');
  });

  for (const iframe of [
    '<iframe src="https://evil.com/x"></iframe>',
    '<iframe src="https://youtube.com.evil.com/x"></iframe>',
    '<iframe src="javascript:alert(1)"></iframe>',
    '<iframe src="/relative"></iframe>',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  ]) {
    it(`removes ${iframe}`, () => {
      const result = sanitize.rawInput(`${iframe}<p>hoi</p>`);

      expect(result).not.toContain('<iframe');
      expect(result).toContain('<p>hoi</p>');
    });
  }
});

describe('sanitize.widgetConfigRawInput', () => {
  const payload = '<img src=x onerror=alert(1)><p>ok</p>';

  it('sanitises rawInput at the root and under general', () => {
    const result = sanitize.widgetConfigRawInput({
      rawInput: payload,
      general: { rawInput: payload, other: 1 },
    });

    expect(result.rawInput).not.toContain('onerror');
    expect(result.general.rawInput).not.toContain('onerror');
    expect(result.general.rawInput).toContain('<p>ok</p>');
    expect(result.general.other).toBe(1);
  });

  it('leaves configs without rawInput untouched', () => {
    expect(sanitize.widgetConfigRawInput({ a: 1 })).toEqual({ a: 1 });
    expect(sanitize.widgetConfigRawInput(null)).toBe(null);
  });
});

describe('sanitize', () => {
  it('title preserves diacritics', () => {
    const input = 'Café Málagueña ñoño über';
    expect(sanitize.title(input)).toBe(input);
  });

  it('summary preserves diacritics', () => {
    const input = 'Café Málagueña ñoño über';
    expect(sanitize.summary(input)).toBe(input);
  });

  it('content preserves diacritics', () => {
    const input = 'Café Málagueña ñoño über';
    expect(sanitize.content(input)).toBe(input);
  });

  it('strips 4-byte characters (emoji) while keeping the rest of the text', () => {
    expect(sanitize.title('hi 😀')).toBe('hi ');
    expect(sanitize.summary('hi 😀')).toBe('hi ');
    expect(sanitize.content('hi 😀')).toBe('hi ');
  });

  it('returns null when null is passed in (sanitizeIfNotNull contract)', () => {
    // Note: sanitize.title() does not respect this contract (pre-existing
    // bug, unrelated to diacritics: it calls .replace() on the
    // sanitizeIfNotNull() result, which throws for null). Not covered here.
    expect(sanitize.summary(null)).toBeNull();
    expect(sanitize.content(null)).toBeNull();
    expect(sanitize.argument(null)).toBeNull();
    expect(sanitize.safeTags(null)).toBeNull();
    expect(sanitize.noTags(null)).toBeNull();
  });

  it('noTags strips HTML tags', () => {
    expect(sanitize.noTags('<strong>Bold</strong> text')).toBe('Bold text');
  });

  it('safeTags keeps allowed tags', () => {
    expect(sanitize.safeTags('<strong>Bold</strong> text')).toBe(
      '<strong>Bold</strong> text'
    );
  });

  it('content keeps allowed tags', () => {
    expect(sanitize.content('<strong>Bold</strong> text')).toBe(
      '<strong>Bold</strong> text'
    );
  });

  it('title replaces &amp; with &', () => {
    expect(sanitize.title('Fish &amp; Chips')).toBe('Fish & Chips');
  });
});
