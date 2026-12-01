/** @vitest-environment jsdom */
import { GlobalBrandingForm } from '@/components/global-branding-form';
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

vi.mock('@/components/image-uploader', () => ({ ImageUploader: () => null }));

vi.mock('@/hooks/use-admin-project-id', () => ({ default: () => 1 }));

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

const LOGO = 'https://example.com/logo.png';
const FAVICON = 'https://example.com/favicon.png';

function storeBranding(branding: Record<string, string>) {
  state.data = { branding, email: {} };
}

describe('GlobalBrandingForm', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function renderForm() {
    act(() =>
      root.render(
        <SaveControllerProvider>
          <Bar />
          <GlobalBrandingForm />
        </SaveControllerProvider>
      )
    );
    await settle();
  }

  beforeEach(() => {
    state.saved = [];
    storeBranding({ logo: LOGO, favicon: FAVICON, accentColor: '#00325F' });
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

  function remove(label: string) {
    const button = container.querySelector(
      `button[aria-label="${label} verwijderen"]`
    ) as HTMLButtonElement;
    act(() => button.click());
  }

  async function save() {
    act(() => controller.triggerSave());
    await settle();
  }

  it('shows the stored logo, favicon and accent color', async () => {
    await renderForm();

    expect(
      container.querySelector('img[alt="Logo"]')?.getAttribute('src')
    ).toBe(LOGO);
    expect(
      container.querySelector('img[alt="Favicon"]')?.getAttribute('src')
    ).toBe(FAVICON);
    expect(colorText().value).toBe('#00325F');
  });

  it('saves the whole branding section', async () => {
    await renderForm();
    typeColor('#d32f2f');
    remove('Favicon');
    await settle();
    await save();

    expect(controller.errorMessage).toBeNull();
    expect(state.saved).toEqual([
      { branding: { logo: LOGO, favicon: '', accentColor: '#d32f2f' } },
    ]);
  });

  it('does not save an accent color that is not a color code', async () => {
    storeBranding({ logo: LOGO, favicon: FAVICON, accentColor: 'red' });
    await renderForm();
    remove('Logo');
    await settle();
    await save();

    expect(state.saved).toHaveLength(0);
    expect(controller.errorMessage).toBe('Controleer de gemarkeerde velden.');
  });

  it('does not save before the stored settings have loaded', async () => {
    state.data = undefined;
    await renderForm();
    typeColor('#d32f2f');
    await settle();
    await save();

    expect(state.saved).toHaveLength(0);
    expect(controller.errorMessage).toBe(
      'De instellingen zijn nog niet geladen.'
    );
  });
});
