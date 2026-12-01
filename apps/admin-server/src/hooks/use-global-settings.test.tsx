/** @vitest-environment jsdom */
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import useGlobalSettings from './use-global-settings';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const STORED = {
  branding: { accentColor: '#00325F' },
  email: {},
};

let api: ReturnType<typeof useGlobalSettings>;

function Probe() {
  api = useGlobalSettings();
  return null;
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

describe('useGlobalSettings', () => {
  let container: HTMLDivElement;
  let root: Root;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() =>
      root.render(
        <SWRConfig
          value={{
            provider: () => new Map(),
            fetcher: async () => STORED,
          }}>
          <Probe />
        </SWRConfig>
      )
    );
    await settle();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('saves with a PUT and keeps the saved settings', async () => {
    const saved = { branding: { accentColor: '#d32f2f' }, email: {} };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(saved), { status: 200 })
    );

    await act(async () => {
      await api.updateGlobalSettings({ branding: saved.branding });
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/openstad/api/global-settings',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ branding: saved.branding }),
      })
    );
    expect(api.data).toEqual(saved);
  });

  it("passes on the API's message when saving fails", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message: 'Het afzenderadres van de inlogmails is verplicht',
        }),
        { status: 400 }
      )
    );

    await expect(
      api.updateGlobalSettings({ email: { notifications: {} } })
    ).rejects.toThrow('Het afzenderadres van de inlogmails is verplicht');
    expect(api.data).toEqual(STORED);
  });
});
