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
    query: { id: '20', project: '4' },
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('next/dynamic', () => ({ default: () => () => null }));

vi.mock('@/hooks/use-tags', () => ({ default: () => ({ data: [] }) }));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let act: typeof import('react').act;
let createRoot: typeof import('react-dom/client').createRoot;
let WidgetChoiceGuideItems: any;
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
  WidgetChoiceGuideItems = (
    await import('@/pages/projects/[project]/widgets/choiceguide/[id]/items')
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

const sliderQuestion = {
  id: 'slider-1',
  trigger: '1',
  title: 'Schuifvraag',
  type: 'a-b-slider',
  weights: {
    1: { weightX: '42', weightAB: 'A' },
    2: { weightX: '17', weightAB: 'B' },
  },
};

async function renderItems() {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(
      <WidgetChoiceGuideItems
        items={[sliderQuestion]}
        choiceGuide={{ choicesType: 'default' }}
        choiceOption={{
          choiceOptions: [
            { id: 1, title: 'Optie A' },
            { id: 2, title: 'Optie B' },
          ],
        }}
        onFieldChanged={vi.fn()}
        updateConfig={vi.fn()}
      />
    );
  });
}

const weightInput = (name: string) =>
  container.querySelector(`input[name="${name}"]`) as HTMLInputElement;

describe('choiceguide question weights', () => {
  it('shows the stored weights when a question is opened', async () => {
    await renderItems();

    const question = Array.from(container.querySelectorAll('span')).find(
      (element) => element.textContent === 'Schuifvraag'
    );
    await act(async () => {
      question!.click();
    });

    const weighting = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Weging'
    );
    expect(weighting).toBeDefined();
    await act(async () => {
      weighting!.click();
    });

    expect(weightInput('weights.1.weightX').value).toBe('42');
    expect(weightInput('weights.2.weightX').value).toBe('17');
  });
});
