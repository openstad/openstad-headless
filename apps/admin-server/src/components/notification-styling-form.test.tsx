/** @vitest-environment jsdom */
import { NotificationStylingForm } from '@/components/notification-styling-form';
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
  refreshMailStyling: undefined as any,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2' },
    pathname: '/projects/[project]/notifications',
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('@/components/image-uploader', () => ({ ImageUploader: () => null }));

vi.mock('@/hooks/use-project', () => ({
  useProject: () => ({
    data: state.data,
    updateProjectEmails: async (emailConfig: unknown) => {
      state.saved.push(emailConfig);
      return { id: 2 };
    },
  }),
}));

vi.mock('@/hooks/use-mail-styling', () => ({
  default: () => ({ mutate: state.refreshMailStyling }),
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

const LOGO = 'https://example.com/logo.png';

function storeStyling(styling: { logo?: string; accentColor?: string }) {
  state.data = { emailConfig: { styling } };
}

describe('NotificationStylingForm', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function renderForm() {
    act(() =>
      root.render(
        <SaveControllerProvider>
          <Bar />
          <NotificationStylingForm project="2" />
        </SaveControllerProvider>
      )
    );
    await settle();
  }

  beforeEach(() => {
    state.saved = [];
    state.refreshMailStyling = vi.fn();
    storeStyling({ logo: LOGO, accentColor: '#00325F' });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function colorText() {
    return container.querySelector('input[type="text"]') as HTMLInputElement;
  }

  function typeColor(value: string) {
    const input = colorText();
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!;
    act(() => {
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function removeLogo() {
    const button = container.querySelector(
      'button[aria-label="Logo verwijderen"]'
    ) as HTMLButtonElement;
    act(() => button.click());
  }

  async function save() {
    act(() => controller.triggerSave());
    await settle();
  }

  it('shows the stored logo and accent color', async () => {
    await renderForm();

    const logo = container.querySelector(
      'img[alt="Logo voor de e-mails"]'
    ) as HTMLImageElement;
    expect(logo.getAttribute('src')).toBe(LOGO);
    expect(colorText().value).toBe('#00325F');
  });

  it('saves the logo and accent color and refreshes the mail styling', async () => {
    await renderForm();
    typeColor('#d32f2f');
    await settle();
    await save();

    expect(controller.errorMessage).toBeNull();
    expect(state.saved).toEqual([
      { styling: { logo: LOGO, accentColor: '#d32f2f' } },
    ]);
    expect(state.refreshMailStyling).toHaveBeenCalledTimes(1);
  });

  it('does not save an accent color that is not a color code', async () => {
    storeStyling({ logo: LOGO, accentColor: 'red' });
    await renderForm();
    removeLogo();
    await settle();
    await save();

    expect(state.saved).toHaveLength(0);
    expect(state.refreshMailStyling).not.toHaveBeenCalled();
    expect(controller.errorMessage).toBe('Controleer de gemarkeerde velden.');
  });

  it('saves an empty logo after the logo is removed', async () => {
    await renderForm();
    removeLogo();
    await settle();

    expect(
      container.querySelector('img[alt="Logo voor de e-mails"]')
    ).toBeNull();

    await save();

    expect(state.saved).toEqual([
      { styling: { logo: '', accentColor: '#00325F' } },
    ]);
  });
});
