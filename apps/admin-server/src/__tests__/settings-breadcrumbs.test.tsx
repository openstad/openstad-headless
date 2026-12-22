import type { Root } from 'react-dom/client';
import {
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

const rendered = vi.hoisted(() => ({
  breadcrumbs: undefined as { name: string; url: string }[] | undefined,
  project: { id: 2, name: 'Plannen', config: {} },
  areas: [],
  updateProject: () => Promise.resolve(),
}));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2' },
    events: { on() {}, off() {}, emit() {} },
    push() {},
  }),
}));

vi.mock('@/hooks/use-project', () => ({
  useProject: () => ({
    data: rendered.project,
    isLoading: false,
    updateProject: rendered.updateProject,
  }),
}));

vi.mock('@/hooks/use-areas', () => ({
  default: () => ({ data: rendered.areas }),
}));

vi.mock('@/components/ui/page-layout', () => ({
  PageLayout: ({
    breadcrumbs,
    children,
  }: {
    breadcrumbs: { name: string; url: string }[];
    children: any;
  }) => {
    rendered.breadcrumbs = breadcrumbs;
    return children;
  },
}));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let React: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let SaveControllerProvider: any;
let pages: Record<string, any>;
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
  React = await import('react');
  ({ createRoot } = await import('react-dom/client'));
  ({ SaveControllerProvider } =
    await import('@/components/ui/save-controller'));
  pages = {
    map: (await import('@/pages/projects/[project]/settings/map')).default,
    voting: (await import('@/pages/projects/[project]/settings/voting'))
      .default,
  };
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

beforeEach(() => {
  rendered.breadcrumbs = undefined;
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

describe('Settings breadcrumbs', () => {
  it.each(['map', 'voting'])(
    'links Instellingen on the %s page to the settings of the project',
    async (name) => {
      const Page = pages[name];
      await React.act(async () => {
        root.render(
          <SaveControllerProvider>
            <Page />
          </SaveControllerProvider>
        );
      });

      const settings = rendered.breadcrumbs?.find(
        (crumb) => crumb.name === 'Instellingen'
      );
      expect(settings?.url).toBe('/projects/2/settings');
    }
  );
});
