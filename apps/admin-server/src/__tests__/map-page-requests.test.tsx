import type { Root } from 'react-dom/client';
import {
  type Mock,
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { builtinEnvironments } from 'vitest/environments';

const router = vi.hoisted(() => ({ query: {} as Record<string, string> }));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: router.query,
    pathname: '/projects/[project]/map',
  }),
}));

vi.mock('next/dynamic', () => ({ default: () => () => null }));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let React: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let SWRConfig: typeof import('swr').SWRConfig;
let MapPage: any;
let BaseMap: any;
let container: HTMLDivElement;
let root: Root;
let fetcher: Mock<(key: string) => Promise<null>>;

beforeAll(async () => {
  ({ teardown: teardownDom } = await builtinEnvironments.jsdom.setup(
    globalThis,
    {}
  ));
  const domWindow = document.defaultView as any;
  (globalThis as any).Event = domWindow.Event;
  (globalThis as any).CustomEvent = domWindow.CustomEvent;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  React = await import('react');
  ({ createRoot } = await import('react-dom/client'));
  ({ SWRConfig } = await import('swr'));
  MapPage = (await import('@/pages/projects/[project]/map')).default;
  BaseMap = (await import('@/components/maps/base-map')).default;
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

beforeEach(() => {
  fetcher = vi.fn(async (_key: string) => null);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await React.act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(element: any) {
  await React.act(async () => {
    root.render(
      <SWRConfig
        value={{
          fetcher: (key: string) => fetcher(key),
          provider: () => new Map(),
        }}>
        {element}
      </SWRConfig>
    );
  });
  await React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const requestedKeys = () => fetcher.mock.calls.map(([key]) => String(key));

describe('the admin map page', () => {
  it('does not request a project before the route is known', async () => {
    router.query = {};
    await render(<MapPage />);

    expect(requestedKeys().filter((key) => key.includes('undefined'))).toEqual(
      []
    );
  });

  it('does not request an area when the project has none', async () => {
    await render(<BaseMap projectId="2" areaId={null} />);

    expect(requestedKeys().filter((key) => key.includes('/area/'))).toEqual([]);
  });
});
