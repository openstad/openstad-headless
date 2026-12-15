import { describe, expect, it } from 'vitest';

const path = require('path');
const nunjucks = require('nunjucks');

const env = new nunjucks.Environment(
  new nunjucks.FileSystemLoader(path.join(__dirname)),
  { autoescape: true }
);

const render = (widget) => env.render('widget.html', { data: { widget } });

const content = '<h2>Title</h2><p>Some <a href="/x">linked</a> text.</p>';

describe('rich text widget template', () => {
  it('renders the text as readable HTML for crawlers without JavaScript', () => {
    const html = render({ text: { items: [{ content }] } });

    expect(html).toMatch(
      /<div class="rte">\s*<h2>Title<\/h2><p>Some <a href="\/x">linked<\/a> text\.<\/p>\s*<\/div>/
    );
  });

  it('keeps the data attributes the React widget reads', () => {
    const html = render({ text: { items: [{ content }] } });

    expect(html).toContain('data-openstad-rte');
    expect(html).toContain(
      'data-content="&lt;h2&gt;Title&lt;/h2&gt;&lt;p&gt;Some &lt;a href=&quot;/x&quot;&gt;linked&lt;/a&gt; text.&lt;/p&gt;"'
    );
  });

  it('renders no fallback when the widget has no content', () => {
    const html = render({ text: { items: [] } });

    expect(html).not.toContain('class="rte"');
    expect(html).not.toContain('undefined');
  });
});
