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
  useRouter: () => ({ pathname: '/projects', query: {} }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: any) => (
    <a data-next-link="" href={href} {...rest}>
      {children}
    </a>
  ),
}));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
const nodeFetch = globalThis.fetch;
let teardownDom: (global: any) => unknown;
let act: typeof import('react').act;
let createRoot: typeof import('react-dom/client').createRoot;
let Sidenav: typeof import('@/components/ui/sidenav').Sidenav;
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
  (globalThis as any).fetch = vi.fn(async () => new Response('[]'));
  ({ act } = await import('react'));
  ({ createRoot } = await import('react-dom/client'));
  ({ Sidenav } = await import('@/components/ui/sidenav'));
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
  (globalThis as any).fetch = nodeFetch;
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe('Uitloggen in the sidebar', () => {
  it('is a plain link, so Next never prefetches the sign out', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<Sidenav />);
    });

    const signout = Array.from(container.querySelectorAll('a')).find((anchor) =>
      anchor.textContent?.includes('Uitloggen')
    );

    expect(signout?.getAttribute('href')).toBe('/signout');
    expect(signout?.hasAttribute('data-next-link')).toBe(false);
  });
});
