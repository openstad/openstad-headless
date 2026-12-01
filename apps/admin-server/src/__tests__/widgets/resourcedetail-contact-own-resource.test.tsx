import type { Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { builtinEnvironments } from 'vitest/environments';

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { id: '2', project: '2' },
    pathname: '/projects/[project]/widgets/resourcedetail/[id]',
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('next/dynamic', () => ({ default: () => () => null }));

vi.mock('@/hooks/use-tags', () => ({ default: () => ({ data: [] }) }));

vi.mock('@/hooks/use-plugin-capabilities', () => ({
  default: () => ({
    capabilities: {
      linkRequests: true,
      contactHandlers: [{ key: 'link-request', label: 'Koppelverzoek' }],
      sources: [],
      notificationTypes: [],
    },
    error: undefined,
  }),
}));

vi.mock('@/components/ui/select', async () => {
  const React = await import('react');
  const Choice = React.createContext<any>(null);
  return {
    Select: ({ value, onValueChange, children }: any) => (
      <Choice.Provider value={{ value, onValueChange }}>
        {children}
      </Choice.Provider>
    ),
    SelectTrigger: ({ children }: any) => <>{children}</>,
    SelectValue: () => null,
    SelectContent: ({ children }: any) => {
      const choice = React.useContext(Choice);
      return (
        <select
          value={choice.value ?? ''}
          onChange={(event) => choice.onValueChange(event.target.value)}>
          {children}
        </select>
      );
    },
    SelectItem: ({ value, children }: any) => (
      <option value={value}>{children}</option>
    ),
  };
});

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let act: typeof import('react').act;
let createRoot: typeof import('react-dom/client').createRoot;
let WidgetResourceDetailLinks: any;
let container: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  ({ teardown: teardownDom } = await builtinEnvironments.jsdom.setup(
    globalThis,
    {}
  ));
  const domWindow = document.defaultView as any;
  (globalThis as any).Event = domWindow.Event;
  (globalThis as any).CustomEvent = domWindow.CustomEvent;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  ({ act } = await import('react'));
  ({ createRoot } = await import('react-dom/client'));
  WidgetResourceDetailLinks = (
    await import('@/pages/projects/[project]/widgets/resourcedetail/[id]/links')
  ).default;
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function open(contactBlock: Record<string, unknown>) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <WidgetResourceDetailLinks
        contactBlock={contactBlock}
        updateConfig={vi.fn()}
        onFieldChanged={vi.fn()}
      />
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('Eigen inzending laten kiezen on the Koppelingen tab', () => {
  it('turns on choosing an own submission when the config has no value', async () => {
    await open({ display: true, handler: 'link-request' });

    expect(container.textContent).toContain('Label eigen inzending');
  });

  it('keeps an explicit off', async () => {
    await open({
      display: true,
      handler: 'link-request',
      showOwnResource: false,
    });

    expect(container.textContent).toContain('Eigen inzending laten kiezen');
    expect(container.textContent).not.toContain('Label eigen inzending');
  });
});
