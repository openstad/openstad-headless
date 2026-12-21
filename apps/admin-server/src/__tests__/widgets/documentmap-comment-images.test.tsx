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

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2', id: '193' },
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('@/hooks/use-resources', () => ({
  default: () => ({ data: [{ id: 32, title: 'Plan 32' }] }),
}));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let act: typeof import('react').act;
let createRoot: typeof import('react-dom/client').createRoot;
let DocumentGeneral: any;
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
  DocumentGeneral = (
    await import('@/pages/projects/[project]/widgets/documentmap/[id]/general')
  ).default;
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

describe('Document map comment image switch', () => {
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function render(
    props: Record<string, unknown>,
    onFieldChanged = vi.fn()
  ) {
    act(() =>
      root.render(
        <DocumentGeneral
          {...props}
          projectId="2"
          updateConfig={vi.fn()}
          onFieldChanged={onFieldChanged}
        />
      )
    );
    await act(async () => {});
    const label = Array.from(container.querySelectorAll('label')).find(
      (element) =>
        element.textContent === 'Afbeelding toevoegen bij een reactie toestaan'
    ) as HTMLLabelElement;
    return container.querySelector(
      `[id="${label.htmlFor}"]`
    ) as HTMLButtonElement;
  }

  it('is off when nothing is stored', async () => {
    const imageSwitch = await render({});

    expect(imageSwitch.getAttribute('aria-checked')).toBe('false');
  });

  it('shows a stored choice', async () => {
    const imageSwitch = await render({ allowCommentImages: true });

    expect(imageSwitch.getAttribute('aria-checked')).toBe('true');
  });

  it('reports the change to the widget draft', async () => {
    const onFieldChanged = vi.fn();
    const imageSwitch = await render({}, onFieldChanged);

    act(() => imageSwitch.click());

    expect(onFieldChanged).toHaveBeenCalledWith('allowCommentImages', true);
    expect(imageSwitch.getAttribute('aria-checked')).toBe('true');
  });
});
