// @vitest-environment jsdom
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionContext } from '../auth-context';
import WidgetPreview from './widget-preview';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    text: async () => 'window.previewRan = true;',
  }) as any;
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('WidgetPreview', () => {
  it('runs without inline scripts, so a CSP without unsafe-inline allows it', async () => {
    await act(async () => {
      root.render(
        <SessionContext.Provider
          value={{ id: 7, role: 'admin', jwt: 'token' } as any}>
          <WidgetPreview type="likes" config={{}} projectId="4" />
        </SessionContext.Provider>
      );
    });

    expect((window as any).globalOpenStadUser).toEqual({
      id: 7,
      role: 'admin',
      jwt: 'token',
    });
    const scripts = Array.from(document.querySelectorAll('script'));
    expect(scripts).toHaveLength(1);
    expect(scripts[0].getAttribute('src')).toBe('blob:preview');
    expect(scripts[0].textContent).toBe('');
  });

  it('removes the user global on unmount', async () => {
    await act(async () => {
      root.render(
        <SessionContext.Provider value={{ id: 7 } as any}>
          <WidgetPreview type="likes" config={{}} projectId="4" />
        </SessionContext.Provider>
      );
    });
    act(() => root.unmount());
    root = createRoot(container);

    expect((window as any).globalOpenStadUser).toBeUndefined();
  });
});
