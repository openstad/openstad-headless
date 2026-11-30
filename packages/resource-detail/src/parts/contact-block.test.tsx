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
}));

vi.mock('@openstad-headless/data-store/src', () => ({
  default: function FakeDataStore(this: any) {
    this.useCurrentUser = () => ({ data: store.currentUser });
    this.useResourceLinks = () => ({ data: [], refresh: () => {} });
    this.api = {
      links: {
        fetchContactStatus: store.fetchContactStatus,
        fetchOptions: async () => [],
        sendContact: async () => ({}),
      },
    };
  },
}));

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
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  React = await import('react');
  ({ createRoot } = await import('react-dom/client'));
  ({ ContactBlock } = await import('./contact-block'));
});

afterAll(async () => {
  await teardownDom(globalThis);
});

beforeEach(() => {
  store.currentUser = undefined;
  store.fetchContactStatus = vi.fn(async () => ({ contactable: true }));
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

async function render() {
  await React.act(async () => {
    root.render(
      <ContactBlock
        display={true}
        projectId="2"
        resourceId="5"
        headingLevel={2}
        currentUserProps={{}}
        ownerId={7}
      />
    );
  });
  await React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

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
