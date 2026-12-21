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
    this.useCurrentUser = () => ({ data: { id: 3, role: 'member' } });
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
let Comment: typeof import('./comment').default;
let CommentWidgetContext: typeof import('../comments').CommentWidgetContext;
let container: HTMLDivElement;
let root: Root;

const replyText = 'Een antwoord dat langer is dan dertig tekens om te testen';
const editText = 'Een aangepaste reactie die langer is dan dertig tekens';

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
  ({ default: Comment } = await import('./comment'));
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

async function render(submitComment: (values: any) => Promise<boolean>) {
  const comment = {
    id: 1,
    description: 'Een bestaande reactie die langer is dan dertig tekens',
    can: { reply: true, edit: true },
    replies: [],
  };
  await React.act(async () => {
    root.render(
      <CommentWidgetContext.Provider
        value={{
          canComment: true,
          canReply: true,
          requiredUserRole: 'member',
          allowCommentImages: false,
          setRefreshComments: () => {},
        }}>
        <Comment
          comment={comment as any}
          disableLocationLink
          setRefreshComments={() => {}}
          submitComment={submitComment}
        />
      </CommentWidgetContext.Provider>
    );
  });
  await settle();
}

function findButton(text: string, scope: ParentNode = container) {
  const button = Array.from(scope.querySelectorAll('button')).find(
    (element) => element.textContent?.trim() === text
  );
  if (!button) throw new Error(`No button "${text}"`);
  return button;
}

async function click(element: HTMLElement) {
  await React.act(async () => {
    element.click();
  });
  await settle();
}

async function typeInTextarea(textarea: HTMLTextAreaElement, text: string) {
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

function replyTextarea() {
  return container.querySelector<HTMLTextAreaElement>(
    '.reaction-container textarea'
  );
}

async function sendReply() {
  await click(findButton('Reageren'));
  const textarea = replyTextarea();
  if (!textarea) throw new Error('No reply form');
  await typeInTextarea(textarea, replyText);
  await click(findButton('Versturen'));
}

describe('Comment reply form', () => {
  test('stays open with the text when posting the reply fails', async () => {
    const submitComment = vi.fn(async () => false);
    await render(submitComment);

    await sendReply();

    expect(submitComment).toHaveBeenCalledTimes(1);
    expect(submitComment.mock.calls[0][0]).toEqual(
      expect.objectContaining({ description: replyText, parentId: '1' })
    );
    expect(replyTextarea()?.value).toBe(replyText);
  });

  test('closes when the reply was posted', async () => {
    const submitComment = vi.fn(async () => true);
    await render(submitComment);

    await sendReply();

    expect(submitComment).toHaveBeenCalledTimes(1);
    expect(replyTextarea()).toBeNull();
  });

  test('closes when the handler reports no result', async () => {
    const submitComment = vi.fn(async () => undefined as any);
    await render(submitComment);

    await sendReply();

    expect(submitComment).toHaveBeenCalledTimes(1);
    expect(replyTextarea()).toBeNull();
  });
});

describe('Comment edit form', () => {
  test('stays open with the text when saving the edit fails', async () => {
    const submitComment = vi.fn(async () => false);
    await render(submitComment);

    const menuToggle = container.querySelector<HTMLButtonElement>(
      '.edit-delete-button-group button'
    );
    if (!menuToggle) throw new Error('No edit menu');
    await click(menuToggle);
    await click(
      findButton('Bewerken', container.querySelector('.DropdownMenuContent')!)
    );

    const textarea = container.querySelector<HTMLTextAreaElement>('textarea');
    if (!textarea) throw new Error('No edit form');
    await typeInTextarea(textarea, editText);
    await click(findButton('Versturen'));

    expect(submitComment).toHaveBeenCalledTimes(1);
    expect(submitComment.mock.calls[0][0]).toEqual(
      expect.objectContaining({ description: editText, id: '1' })
    );
    expect(container.querySelector('textarea')?.value).toBe(editText);
  });
});
