/**
 * @vitest-environment jsdom
 */
import { CoreWidgetDefinitions } from '@/lib/widget-definitions';
import CreateWidget from '@/pages/projects/[project]/widgets/create';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2' },
    pathname: '/projects/[project]/widgets/create',
    events: { on() {}, off() {}, emit() {} },
    push,
  }),
}));

vi.mock('@/components/ui/page-layout', () => ({
  PageLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('react-hot-toast', () => ({ default: toast }));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

type PostReply = { ok: boolean; status: number; body: unknown };

const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });

describe('Widget aanmaken: the name field', () => {
  let container: HTMLDivElement;
  let root: Root;
  let posts: { url: string; body: any }[];
  let postReply: (body: any) => PostReply;

  beforeEach(async () => {
    vi.useFakeTimers();
    push.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
    posts = [];
    postReply = (body) => ({
      ok: true,
      status: 200,
      body: { id: 46, type: body.type, description: body.description },
    });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body));
        posts.push({ url, body });
        const reply = postReply(body);
        return {
          ok: reply.ok,
          status: reply.status,
          json: async () => reply.body,
        };
      }
      const listBody =
        url === '/api/widget-definitions' ? CoreWidgetDefinitions : [];
      return { ok: true, status: 200, json: async () => listBody };
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() =>
      root.render(
        <SWRConfig
          value={{
            fetcher: (url: string) => fetch(url).then((res) => res.json()),
            provider: () => new Map(),
          }}>
          <CreateWidget apiUrl="" />
        </SWRConfig>
      )
    );
    await settle();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function openDialog(index: number) {
    const triggers = Array.from(container.querySelectorAll('button')).filter(
      (button) => button.textContent === 'Widget kiezen'
    );
    act(() => triggers[index].click());
  }

  function dialog() {
    return document.querySelector('[role="dialog"]') as HTMLElement | null;
  }

  function nameInput() {
    return dialog()!.querySelector('#name') as HTMLInputElement;
  }

  function typeName(value: string) {
    const element = nameInput();
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function clickInDialog(label: string) {
    const button = Array.from(dialog()!.querySelectorAll('button')).find(
      (candidate) => candidate.textContent === label
    ) as HTMLButtonElement;
    act(() => button.click());
  }

  function errorText() {
    const describedBy = nameInput().getAttribute('aria-describedby');
    if (!describedBy) return null;
    return document.getElementById(describedBy)?.textContent ?? null;
  }

  it('shows an error at the field and does not post when the name is empty', async () => {
    openDialog(0);

    clickInDialog('Aanmaken');
    await settle();

    expect(posts).toHaveLength(0);
    expect(nameInput().getAttribute('aria-invalid')).toBe('true');
    expect(errorText()).toBe('Vul een naam in voor de widget.');
    expect(dialog()).not.toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('treats a name of only spaces as empty', async () => {
    openDialog(0);
    typeName('   ');

    clickInDialog('Aanmaken');
    await settle();

    expect(posts).toHaveLength(0);
    expect(errorText()).toBe('Vul een naam in voor de widget.');
    expect(push).not.toHaveBeenCalled();
  });

  it('rejects a name longer than the api allows', async () => {
    openDialog(0);
    typeName('a'.repeat(256));

    clickInDialog('Aanmaken');
    await settle();

    expect(posts).toHaveLength(0);
    expect(errorText()).toBe('De naam mag maximaal 255 tekens lang zijn.');
  });

  it('clears the error once the name is typed', async () => {
    openDialog(0);
    clickInDialog('Aanmaken');
    await settle();

    typeName('Mijn widget');

    expect(nameInput().getAttribute('aria-invalid')).not.toBe('true');
    expect(errorText()).toBeNull();
  });

  it('does not send a name typed in another, cancelled dialog', async () => {
    openDialog(0);
    typeName('Naam uit het eerste venster');
    clickInDialog('Annuleren');
    await settle();

    openDialog(1);
    expect(nameInput().value).toBe('');
    clickInDialog('Aanmaken');
    await settle();

    expect(posts).toHaveLength(0);
    expect(errorText()).toBe('Vul een naam in voor de widget.');
  });

  it('keeps the dialog open and does not navigate when the api refuses the widget', async () => {
    postReply = () => ({
      ok: false,
      status: 400,
      body: { status: 400, message: 'Invalid widget description' },
    });
    openDialog(0);
    typeName('Mijn widget');

    clickInDialog('Aanmaken');
    await settle();

    expect(posts).toHaveLength(1);
    expect(toast.error).toHaveBeenCalledWith(
      'Widget kon niet worden aangemaakt!'
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });

  it('creates the widget and opens it when the name is valid', async () => {
    openDialog(0);
    typeName('Mijn widget');

    clickInDialog('Aanmaken');
    await settle();

    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe('/api/openstad/api/project/2/widgets');
    expect(posts[0].body.description).toBe('Mijn widget');
    expect(toast.success).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith(
      `/projects/2/widgets/${posts[0].body.type}/46`
    );
  });
});
