import { describe, expect, it } from 'vitest';

const path = require('path');
const nunjucks = require('nunjucks');

const env = new nunjucks.Environment(
  new nunjucks.FileSystemLoader(path.join(__dirname)),
  { autoescape: true }
);

const render = (widget) => env.render('widget.html', { data: { widget } });

const buildWidget = (overrides = {}) => ({
  label: 'How do you pick ideas?',
  headingLevel: 2,
  text: {
    items: [{ content: '<p>A <strong>committee</strong> decides.</p>' }],
  },
  ...overrides,
});

describe('accordion widget template', () => {
  it('renders the answer as readable HTML for crawlers without JavaScript', () => {
    const html = render(buildWidget());

    expect(html).toMatch(
      /<details>\s*<summary>How do you pick ideas\?<\/summary>\s*<p>A <strong>committee<\/strong> decides\.<\/p>\s*<\/details>/
    );
  });

  it('keeps the data attributes the React widget reads', () => {
    const html = render(buildWidget());

    expect(html).toContain('data-openstad-accordion');
    expect(html).toContain('data-label="How do you pick ideas?"');
    expect(html).toContain(
      'data-content="&lt;p&gt;A &lt;strong&gt;committee&lt;/strong&gt; decides.&lt;/p&gt;"'
    );
    expect(html).toContain('data-headingLevel="2"');
  });

  it('escapes the label in the summary', () => {
    const html = render(buildWidget({ label: '<script>x</script>' }));

    expect(html).toContain('<summary>&lt;script&gt;x&lt;/script&gt;</summary>');
  });

  it('renders no fallback when the widget has no content', () => {
    const html = render(buildWidget({ text: { items: [] } }));

    expect(html).not.toContain('<details>');
    expect(html).not.toContain('undefined');
  });
});
