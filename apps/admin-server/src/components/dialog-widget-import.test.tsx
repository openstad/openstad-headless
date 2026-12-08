/** @vitest-environment jsdom */
import { ImportWidgetDialog } from '@/components/dialog-widget-import';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  projects: {
    data: undefined as any,
    isLoading: false,
    error: undefined as any,
  },
}));

vi.mock('@/hooks/use-project-list', () => ({
  default: () => state.projects,
}));

vi.mock('@/hooks/use-widget-definitions', () => ({
  useWidgetDefinitions: () => ({}),
}));

vi.mock('@/hooks/use-widgets', () => ({
  useWidgetsHook: () => ({
    data: undefined,
    isLoading: false,
    error: undefined,
  }),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const LOAD_ERROR = 'De projecten konden niet worden opgehaald.';
const NO_PROJECTS = 'Er zijn geen andere projecten waaruit je kunt importeren.';

describe('ImportWidgetDialog', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function openDialog() {
    act(() =>
      root.render(<ImportWidgetDialog projectId="1" copyWidgets={vi.fn()} />)
    );
    act(() => container.querySelector('button')!.click());
    return document.body.textContent || '';
  }

  it('says the projects could not be loaded when the project list fails', () => {
    state.projects = {
      data: undefined,
      isLoading: false,
      error: new Error('Request failed'),
    };

    const text = openDialog();

    expect(text).toContain(LOAD_ERROR);
    expect(text).not.toContain(NO_PROJECTS);
  });

  it('says there are no other projects when the list only holds this project', () => {
    state.projects = {
      data: [{ id: 1, name: 'Dit project' }],
      isLoading: false,
      error: undefined,
    };

    const text = openDialog();

    expect(text).toContain(NO_PROJECTS);
    expect(text).not.toContain(LOAD_ERROR);
  });

  it('shows neither message when there are other projects', () => {
    state.projects = {
      data: [
        { id: 1, name: 'Dit project' },
        { id: 2, name: 'Ander project' },
      ],
      isLoading: false,
      error: undefined,
    };

    const text = openDialog();

    expect(text).not.toContain(NO_PROJECTS);
    expect(text).not.toContain(LOAD_ERROR);
  });
});
