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

const widget = vi.hoisted(() => ({ saved: {} as any, puts: [] as any[] }));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { id: '7', project: '2' },
    pathname: '/projects/[project]/widgets/resourcedetail/[id]',
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('@/hooks/use-widget-config', async () => {
  const { useCallback, useState } = await import('react');
  return {
    useWidgetConfig: () => {
      const [saved, setSaved] = useState(() => widget.saved);
      const updateConfig = useCallback(
        async (config: any) => {
          widget.puts.push(config);
          const next = { ...saved, ...config };
          setSaved(next);
          return { config: next };
        },
        [saved]
      );
      return { data: { config: saved }, isLoading: false, updateConfig };
    },
  };
});

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let act: typeof import('react').act;
let createRoot: typeof import('react-dom/client').createRoot;
let SaveControllerProvider: any;
let useSaveController: any;
let useWidgetDraft: any;
let extractConfig: any;
let ArgumentsForm: any;
let controller: any;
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
  ({ SaveControllerProvider, useSaveController } =
    await import('@/components/ui/save-controller'));
  ({ useWidgetDraft } = await import('@/hooks/useWidgetDraft'));
  ({ extractConfig } = await import('@/lib/sub-widget-helper'));
  ArgumentsForm = (
    await import('@/pages/projects/[project]/widgets/comments/[id]/form')
  ).default;
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

function Bar() {
  controller = useSaveController();
  return null;
}

function Editor() {
  const { previewConfig, updatePreview } = useWidgetDraft({
    projectId: '2',
  });
  if (!previewConfig) return null;
  return (
    <ArgumentsForm
      {...extractConfig({
        subWidgetKey: 'commentsWidget',
        previewConfig,
        updatePreview,
      })}
    />
  );
}

const settle = (ms = 400) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

async function open(commentsWidget: Record<string, unknown>) {
  widget.saved = { commentsWidget };
  widget.puts = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <SaveControllerProvider>
        <Bar />
        <Editor />
      </SaveControllerProvider>
    )
  );
  await settle();
}

function imageSwitch() {
  const label = Array.from(container.querySelectorAll('label')).find(
    (element) =>
      element.textContent === 'Afbeelding toevoegen bij een reactie toestaan'
  ) as HTMLLabelElement;
  return container.querySelector(
    `[id="${label.htmlFor}"]`
  ) as HTMLButtonElement;
}

describe('Afbeelding bij een reactie on the Formulier tab', () => {
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('is off when nothing is stored, and opens clean', async () => {
    await open({});

    expect(imageSwitch().getAttribute('aria-checked')).toBe('false');
    expect(controller.isDirty).toBe(false);
  });

  it('shows a stored choice, and opens clean', async () => {
    await open({ allowCommentImages: true });

    expect(imageSwitch().getAttribute('aria-checked')).toBe('true');
    expect(controller.isDirty).toBe(false);
  });

  it('stores the choice in the comments block of the widget', async () => {
    await open({});
    act(() => imageSwitch().click());
    await settle();
    expect(controller.isDirty).toBe(true);

    act(() => controller.triggerSave());
    await settle(100);

    expect(controller.errorMessage).toBeNull();
    expect(widget.puts[0].commentsWidget.allowCommentImages).toBe(true);
  });
});
