import { describe, expect, it } from 'vitest';

import { getWidgetJavascriptOutput } from './widget-output.js';

// A minimal widget definition with no js/css files so the bundler does not
// touch the filesystem or resolve real packages.
const widgetSettings = {
  componentName: 'PlainWidget',
  functionName: 'OpenStad',
  packageName: 'plain-widget',
  js: [],
  css: [],
};

describe('getWidgetJavascriptOutput report-load', () => {
  it('omits the report-load call in preview mode', () => {
    const output = getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      'osc-component-1-2',
      '{}',
      null,
      true // isPreview
    );

    expect(output).not.toContain('/report-load');
  });

  it('includes the report-load call for a regular widget', () => {
    const output = getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      'osc-component-1-2',
      '{}',
      null,
      false // isPreview
    );

    expect(output).toContain('/report-load');
  });
});

describe('getWidgetJavascriptOutput string embedding', () => {
  // Evaluates a single generated `const <name> = ...` line, so we can check
  // what the browser would actually compute without running the whole widget.
  function evalLine(output, name) {
    const line = output
      .split('\n')
      .find((l) => l.trim().startsWith(`const ${name} = `));
    const redirectUri = { toString: () => 'https://example.com/' };
    // eslint-disable-next-line no-new-func
    return new Function('redirectUri', `${line}; return ${name};`)(redirectUri);
  }

  function render(widgetConfig, componentId = 'osc-component-1-2') {
    return getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      componentId,
      widgetConfig,
      null,
      true
    );
  }

  it('keeps ${...} in config values literal instead of interpolating it', () => {
    const output = render(JSON.stringify({ title: '${1+1}' }));

    expect(evalLine(output, 'config').title).toBe('${1+1}');
  });

  it('round-trips backslashes, quotes, backticks and line separators', () => {
    const value = 'a\\b"c`d e f</script>';
    const output = render(JSON.stringify({ title: value }));

    expect(output).not.toContain('</script>');
    expect(evalLine(output, 'config').title).toBe(value);
  });

  it('still replaces the redirect uri placeholder', () => {
    const output = render(
      JSON.stringify({ login: '?redirectUri=[[REDIRECT_URI]]' })
    );

    expect(evalLine(output, 'config').login).toBe(
      '?redirectUri=' + encodeURIComponent('https://example.com/')
    );
  });

  it('embeds the component id as an inert string literal', () => {
    const componentId = "osc-component-x'+(1+1)+'-2";
    const output = render('{}', componentId);

    const value = evalLine(output, 'randomComponentId');
    expect(value.startsWith(`${componentId}-`)).toBe(true);
    expect(value.slice(componentId.length + 1)).toMatch(/^\d+$/);
  });
});

describe('getWidgetJavascriptOutput mount node', () => {
  it('never writes the component id into an HTML string', () => {
    const output = getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      'osc-component-1"><img src=x onerror=alert(1)>-2',
      '{}',
      null,
      true
    );

    expect(output).not.toContain('insertAdjacentHTML');
    expect(output).toContain('mountNode.id = randomComponentId');
  });
});

describe('getWidgetJavascriptOutput allowed-domains gate', () => {
  const GATE_MARKER = 'staat niet in de lijst met toegestane websites';

  it('includes the not-allowed gate when allowedDomains has entries', () => {
    const output = getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      'osc-component-1-2',
      '{}',
      ['example.nl'],
      false
    );

    expect(output).toContain(GATE_MARKER);
  });

  it('omits the gate when allowedDomains is empty', () => {
    const output = getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      'osc-component-1-2',
      '{}',
      [],
      false
    );

    expect(output).not.toContain(GATE_MARKER);
  });

  it('omits the gate when allowedDomains is null', () => {
    const output = getWidgetJavascriptOutput(
      widgetSettings,
      'plainwidget',
      'osc-component-1-2',
      '{}',
      null,
      false
    );

    expect(output).not.toContain(GATE_MARKER);
  });
});
