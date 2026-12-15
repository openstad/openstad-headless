/** @vitest-environment jsdom */
import { YesNoSelect } from '@/lib/form-widget-helpers';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { Controller, useForm } from 'react-hook-form';
import { SWRConfig } from 'swr';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSyncDraftForm, useWidgetDraft } from './useWidgetDraft';

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { id: '6', project: '2' },
    isReady: true,
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('@/components/ui/save-controller', () => ({
  useRegisterSave() {},
  useSaveController: () => ({ invalidateInFlightSave() {} }),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let stored: any;
let puts: any[];
let api: ReturnType<typeof useWidgetDraft<any>>;

function Tab({
  config,
  onFieldChanged,
}: {
  config: any;
  onFieldChanged: (key: string, value: any) => void;
}) {
  const form = useForm({
    defaultValues: {
      items: config.items,
      ctaButton: config.ctaButton,
    },
  });
  useSyncDraftForm(form, onFieldChanged);
  return (
    <>
      <Controller
        control={form.control}
        name="items.1.flag"
        render={({ field }) => YesNoSelect(field, {})}
      />
      <Controller
        control={form.control}
        name="ctaButton.show"
        render={({ field }) => YesNoSelect(field, {})}
      />
    </>
  );
}

function Editor() {
  api = useWidgetDraft<any>({});
  if (!api.previewConfig) return null;
  return <Tab config={api.previewConfig} onFieldChanged={api.onFieldChanged} />;
}

const wait = (ms = 350) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

describe('useWidgetDraft: a stored key that is named like a field path', () => {
  let container: HTMLDivElement;
  let root: Root;

  const mount = async (config: any) => {
    stored = config;
    puts = [];
    vi.stubGlobal('fetch', async (_url: string, init?: any) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(init.body);
        puts.push(body.config);
        stored = { ...stored, ...body.config };
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({ id: 6, config: stored }),
      };
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() =>
      root.render(
        <SWRConfig
          value={{
            provider: () => new Map(),
            dedupingInterval: 0,
            fetcher: (url: string) => fetch(url).then((res: any) => res.json()),
          }}>
          <Editor />
        </SWRConfig>
      )
    );
    await wait(30);
    await wait(30);
  };

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  const toggle = (index: number) =>
    act(() =>
      (
        container.querySelectorAll('[role="switch"]')[index] as HTMLElement
      ).click()
    );

  const items = () => [
    { id: 1, flag: false },
    { id: 2, flag: false },
  ];

  it('saves a switch of a list item in the list', async () => {
    await mount({
      items: items(),
      ctaButton: { show: false },
      'items.1.flag': false,
    });

    toggle(0);
    await wait();
    await act(async () => {
      await api.save();
    });

    expect(puts[0]).toEqual({
      items: [
        { id: 1, flag: false },
        { id: 2, flag: true },
      ],
    });
  });

  it('sees and saves a switch whose stray key already holds the new value', async () => {
    await mount({
      items: items(),
      ctaButton: { show: false },
      'ctaButton.show': true,
    });

    toggle(1);
    await wait();
    expect(api.isDirty).toBe(true);
    await act(async () => {
      await api.save();
    });

    expect(puts[0]).toEqual({ ctaButton: { show: true } });
  });

  it('saves a switch of a list item when there is no stray key', async () => {
    await mount({ items: items(), ctaButton: { show: false } });

    toggle(0);
    await wait();
    await act(async () => {
      await api.save();
    });

    expect(puts[0]).toEqual({
      items: [
        { id: 1, flag: false },
        { id: 2, flag: true },
      ],
    });
  });
});
