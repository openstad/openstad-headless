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

vi.mock('@openstad-headless/data-store/src', () => ({
  default: function FakeDataStore(this: any) {
    this.useTags = () => ({ data: [] });
  },
}));
vi.mock('@openstad-headless/ui/src/form-elements/map', () => ({
  default: () => null,
}));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let React: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let CommentForm: typeof import('./comment-form').CommentForm;
let CommentWidgetContext: typeof import('../comments').CommentWidgetContext;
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
  domWindow.scrollTo = () => {};
  React = await import('react');
  ({ createRoot } = await import('react-dom/client'));
  ({ CommentForm } = await import('./comment-form'));
  ({ CommentWidgetContext } = await import('../comments'));
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await React.act(async () => {
    root.unmount();
  });
  await settle();
  container.remove();
});

async function settle() {
  await React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function render(submitComment: (values: any) => void) {
  await React.act(async () => {
    root.render(
      <CommentWidgetContext.Provider
        value={{ allowCommentImages: false, setRefreshComments: () => {} }}>
        <CommentForm
          projectId="2"
          resourceId="1"
          sentiment="for"
          submitComment={submitComment}
        />
      </CommentWidgetContext.Provider>
    );
  });
  await settle();
}

async function typeInTextarea(text: string) {
  const textarea = container.querySelector('textarea');
  if (!textarea) throw new Error('No textarea');
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value'
  )?.set;
  await React.act(async () => {
    setValue?.call(textarea, text);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
}

async function clickSubmit() {
  const button = Array.from(container.querySelectorAll('button')).find(
    (element) => element.textContent?.includes('Versturen')
  );
  if (!button) throw new Error('No submit button');
  await React.act(async () => {
    button.click();
  });
  await settle();
}

describe('CommentForm after a failed submit', () => {
  test('sends the same values again when the visitor retries', async () => {
    const text = 'Een reactie die langer is dan dertig tekens om te testen';
    const submitComment = vi.fn();
    await render(submitComment);

    await typeInTextarea(text);
    await clickSubmit();
    await clickSubmit();

    expect(submitComment).toHaveBeenCalledTimes(2);
    expect(submitComment.mock.calls[1][0]).toEqual(
      expect.objectContaining({ description: text, sentiment: 'for' })
    );
  });
});
