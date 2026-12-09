import type { Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { builtinEnvironments } from 'vitest/environments';

const store = vi.hoisted(() => ({
  activity: { data: [] as unknown, isLoading: false },
}));

vi.mock('@openstad-headless/data-store/src', () => ({
  default: function FakeDataStore(this: any) {
    this.useUserActivity = () => store.activity;
  },
}));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let React: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let Activity: typeof import('./activity').Activity;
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
  ({ Activity } = await import('./activity'));
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

beforeEach(() => {
  store.activity = { data: [], isLoading: false };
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

async function renderActivity() {
  await React.act(async () => {
    root.render(<Activity projectId="2" />);
  });
}

describe('Activity', () => {
  test('shows activity that arrives after the first render', async () => {
    await renderActivity();
    expect(container.textContent).toContain(
      'U heeft geen activiteit op deze website.'
    );

    store.activity = {
      data: {
        activity: [
          {
            description: 'Mijn reactie',
            createdAt: '2026-12-02T10:00:00.000Z',
            resource: { projectId: 2 },
            project: { url: 'site.example.com' },
          },
        ],
      },
      isLoading: false,
    };
    await renderActivity();

    const items = container.querySelectorAll('.activity__item');
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('Mijn reactie');
  });

  test('shows the resource title and the activity type', async () => {
    store.activity = {
      data: {
        activity: [
          {
            description: '',
            type: { slug: 'vote', label: 'stem' },
            createdAt: '2026-12-02T10:00:00.000Z',
            resource: { projectId: 2, title: 'Likes voorbeeld 1' },
            project: { url: 'site.example.com' },
          },
          {
            description: 'Mooi plan',
            type: { slug: 'comment', label: 'reactie' },
            createdAt: '2026-12-01T10:00:00.000Z',
            resource: { projectId: 3, title: 'Plein' },
            project: { url: 'other.example.com' },
          },
        ],
      },
      isLoading: false,
    };
    await renderActivity();

    const headers = Array.from(
      container.querySelectorAll('.activity__header')
    ).map((header) => ({
      text: header.textContent,
      label: header.querySelector('.activity__header--label')?.textContent,
    }));
    expect(headers).toEqual([
      { text: 'Likes voorbeeld 1 stem', label: 'stem' },
      { text: 'Plein reactie', label: 'reactie' },
    ]);
  });
});
