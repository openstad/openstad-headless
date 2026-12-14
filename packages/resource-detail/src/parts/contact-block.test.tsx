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
  currentUser: undefined as { id: number } | undefined,
  fetchContactStatus: null as unknown as ReturnType<typeof vi.fn>,
  fetchOptions: null as unknown as ReturnType<typeof vi.fn>,
  sendContact: null as unknown as ReturnType<typeof vi.fn>,
}));

vi.mock('@openstad-headless/data-store/src', () => ({
  default: function FakeDataStore(this: any) {
    this.useCurrentUser = () => ({ data: store.currentUser });
    this.useResourceLinks = () => ({ data: [], refresh: () => {} });
    this.api = {
      links: {
        fetchContactStatus: store.fetchContactStatus,
        fetchOptions: store.fetchOptions,
        sendContact: store.sendContact,
      },
    };
  },
}));

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let React: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let ContactBlock: typeof import('./contact-block').ContactBlock;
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
  ({ ContactBlock } = await import('./contact-block'));
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

beforeEach(() => {
  store.currentUser = undefined;
  store.fetchContactStatus = vi.fn(async () => ({ contactable: true }));
  store.fetchOptions = vi.fn(async () => []);
  store.sendContact = vi.fn(async () => ({ result: { requested: [1] } }));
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

async function render(props: Record<string, unknown> = {}) {
  await React.act(async () => {
    root.render(
      <ContactBlock
        display={true}
        projectId="2"
        resourceId="5"
        headingLevel={2}
        currentUserProps={{}}
        ownerId={7}
        {...props}
      />
    );
  });
  await settle();
}

async function clickButton(text: string, scope: ParentNode = container) {
  const button = Array.from(scope.querySelectorAll('button')).find((element) =>
    element.textContent?.includes(text)
  );
  if (!button) throw new Error(`No button "${text}"`);
  await React.act(async () => {
    button.click();
  });
  await settle();
}

async function sendInvitation(props: Record<string, unknown> = {}) {
  store.currentUser = { id: 9 };
  store.fetchOptions = vi.fn(async () => [
    { id: '8', label: 'Mijn inzending' },
  ]);
  await render({
    handler: 'link-request',
    availableHandlers: ['link-request'],
    successMessage: 'De uitnodiging is verstuurd.',
    ...props,
  });
  await clickButton('Stuur een bericht');
  const consent = document.querySelector<HTMLInputElement>(
    '.osc-contact-block-dialog input[id$="-consent"]'
  );
  if (!consent) throw new Error('No consent checkbox');
  await React.act(async () => {
    consent.click();
  });
  await clickButton('Versturen', document.body);
}

describe('ContactBlock confirmation after sending', () => {
  test('shows a pop-up with the message and keeps the button', async () => {
    await sendInvitation();

    expect(store.sendContact).toHaveBeenCalledTimes(1);
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('De uitnodiging is verstuurd.');
    expect(container.textContent).toContain('Stuur een bericht');
    expect(container.querySelector('.osc-contact-block-status')).toBeNull();
  });

  test('closes the pop-up with Sluiten and moves focus back to the button', async () => {
    await sendInvitation();
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('No dialog');

    await clickButton('Sluiten', dialog);

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement?.textContent).toContain('Stuur een bericht');
    expect(container.contains(document.activeElement)).toBe(true);
  });

  test('shows the not-sent message when nothing was sent', async () => {
    store.sendContact = vi.fn(async () => ({ result: { skipped: [1] } }));
    await sendInvitation({
      notSentMessage: 'Er staat al een uitnodiging open.',
    });

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Er staat al een uitnodiging open.');
  });
});

describe('ContactBlock contact status', () => {
  test('fetches the contact status again after login', async () => {
    await render();
    expect(store.fetchContactStatus).toHaveBeenCalledTimes(1);

    store.currentUser = { id: 9 };
    await render();

    expect(store.fetchContactStatus).toHaveBeenCalledTimes(2);
    expect(store.fetchContactStatus).toHaveBeenLastCalledWith({
      projectId: '2',
      resourceId: '5',
    });
  });
});

describe('ContactBlock own submission', () => {
  test('lets the visitor choose an own submission by default for a plugin handler', async () => {
    store.currentUser = { id: 9 };
    await render({
      handler: 'link-request',
      availableHandlers: ['link-request'],
    });

    await clickButton('Stuur een bericht');

    expect(document.querySelector('textarea')).not.toBeNull();
    expect(store.fetchOptions).toHaveBeenCalledWith(
      expect.objectContaining({ mine: true, source: 'openstad' })
    );
  });
});
