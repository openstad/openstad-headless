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
let flushAllFields: () => void;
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
  ({ flushAllFields } = await import('@/hooks/useFieldDebounce'));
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

const colourQuestion = {
  id: 'radio-1',
  trigger: '2',
  title: 'Kleurvraag',
  type: 'radiobox',
  options: [
    { trigger: '0', titles: [{ key: 'Rood' }] },
    { trigger: '1', titles: [{ key: 'Blauw' }] },
  ],
  weights: {
    1: { choice: { Rood: { weightX: '30' }, Blauw: { weightX: '70' } } },
  },
};

async function renderItems(
  items: any[] = [sliderQuestion],
  onFieldChanged = vi.fn()
) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(
      <WidgetChoiceGuideItems
        items={items}
        choiceGuide={{ choicesType: 'default' }}
        choiceOption={{
          choiceOptions: [
            { id: 1, title: 'Optie A' },
            { id: 2, title: 'Optie B' },
          ],
        }}
        onFieldChanged={onFieldChanged}
        updateConfig={vi.fn()}
      />
    );
  });
}

const weightInput = (name: string) =>
  container.querySelector(`input[name="${name}"]`) as HTMLInputElement;

async function openQuestionWeights(title: string) {
  const question = Array.from(container.querySelectorAll('span')).find(
    (element) => element.textContent === title
  );
  await act(async () => {
    question!.click();
  });
  const weighting = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === 'Weging'
  );
  await act(async () => {
    weighting!.click();
  });
}

async function typeWeight(name: string, value: string) {
  const input = weightInput(name);
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )!.set!;
  await act(async () => {
    setValue.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function chooseQuestionType(type: string) {
  const select = Array.from(container.querySelectorAll('select')).find(
    (element) =>
      Array.from(element.options).some((option) => option.value === 'radiobox')
  ) as HTMLSelectElement;
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    'value'
  )!.set!;
  await act(async () => {
    setValue.call(select, type);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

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

  it('keeps an edited weight when the question type changes afterwards', async () => {
    const onFieldChanged = vi.fn();
    await renderItems([colourQuestion], onFieldChanged);
    await openQuestionWeights('Kleurvraag');

    await typeWeight('weights.1.choice.Rood.weightX', '45');
    await chooseQuestionType('checkbox');
    await act(async () => {
      flushAllFields();
    });

    const [, committed] = onFieldChanged.mock.calls.at(-1)!;
    expect(committed[0].type).toBe('checkbox');
    expect(committed[0].weights[1].choice.Rood.weightX).toBe('45');
    expect(committed[0].weights[1].choice.Blauw.weightX).toBe('70');
  });
});
