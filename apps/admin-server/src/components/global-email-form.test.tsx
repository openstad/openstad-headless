/** @vitest-environment jsdom */
import { GlobalEmailForm } from '@/components/global-email-form';
import {
  SaveControllerProvider,
  useSaveController,
} from '@/components/ui/save-controller';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  data: undefined as any,
  saved: [] as any[],
}));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: {},
    pathname: '/settings',
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('@/hooks/use-global-settings', () => ({
  default: () => ({
    data: state.data,
    updateGlobalSettings: async (values: unknown) => {
      state.saved.push(values);
      return values;
    },
  }),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let controller: ReturnType<typeof useSaveController>;

function Bar() {
  controller = useSaveController();
  return null;
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

describe('GlobalEmailForm', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function renderForm() {
    act(() =>
      root.render(
        <SaveControllerProvider>
          <Bar />
          <GlobalEmailForm whitelistedEmails={[]} />
        </SaveControllerProvider>
      )
    );
    await settle();
  }

  beforeEach(() => {
    state.saved = [];
    state.data = {
      branding: {},
      email: {
        login: { fromAddress: 'login@example.org' },
        notifications: { fromAddress: 'noreply@example.org' },
      },
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function typeInto(name: string, value: string) {
    const input = container.querySelector(
      `input[name="${name}"]`
    ) as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!;
    act(() => {
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function save() {
    act(() => controller.triggerSave());
    await settle();
  }

  it('does not save without a sender address for the login mails', async () => {
    await renderForm();
    typeInto('loginFromAddress', '');
    await settle();
    await save();

    expect(state.saved).toHaveLength(0);
    expect(controller.errorMessage).toBe('Controleer de gemarkeerde velden.');
  });

  it('saves both sections and sends empty optional fields as empty strings', async () => {
    await renderForm();
    typeInto('notificationsFromName', 'Gemeente');
    await settle();
    await save();

    expect(controller.errorMessage).toBeNull();
    expect(state.saved).toEqual([
      {
        email: {
          login: {
            fromAddress: 'login@example.org',
            fromName: '',
            helpAddress: '',
          },
          notifications: {
            fromAddress: 'noreply@example.org',
            fromName: 'Gemeente',
            replyTo: '',
          },
        },
      },
    ]);
  });

  it('does not save before the stored settings have loaded', async () => {
    state.data = undefined;
    await renderForm();
    typeInto('loginFromAddress', 'login@example.org');
    typeInto('notificationsFromAddress', 'noreply@example.org');
    await settle();
    await save();

    expect(state.saved).toHaveLength(0);
    expect(controller.errorMessage).toBe(
      'De instellingen zijn nog niet geladen.'
    );
  });
});
