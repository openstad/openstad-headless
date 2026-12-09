// @vitest-environment jsdom
// Lives outside src/pages/** on purpose: every file under the pages router is
// a route, and a test file there breaks `next build` ("failed to collect page
// data"), which `next dev` never surfaces.
import WidgetAgendaItems from '@/pages/projects/[project]/widgets/agenda/[id]/items';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/router', () => ({
  useRouter: () => ({ query: {}, events: { on() {}, off() {}, emit() {} } }),
}));

// React's `act` needs this flag to suppress its "not wrapped in act" warning.
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('WidgetAgendaItems', () => {
  let root: Root | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    root = undefined;
    container = undefined;
  });

  function render(props: any) {
    container = document.createElement('div');
    document.body.appendChild(container);
    act(() => {
      root = createRoot(container!);
      root.render(<WidgetAgendaItems {...props} />);
    });
  }

  function click(element: Element | undefined | null) {
    expect(element).toBeTruthy();
    act(() => {
      (element as HTMLElement).click();
    });
  }

  function findByText(selector: string, text: string) {
    return Array.from(container!.querySelectorAll(selector)).find(
      (element) => element.textContent?.trim() === text
    );
  }

  const savedItem = {
    trigger: '1',
    title: 'Bijeenkomst',
    description: '',
    active: true,
  };

  it('opening the Items tab does not write to the widget draft', () => {
    const onFieldChanged = vi.fn();

    render({
      items: [savedItem],
      onFieldChanged,
      updateConfig: vi.fn(),
    });

    // Seeding is not an edit: a mount-time write used to push an empty list,
    // which the global save bar then persisted over the saved items.
    expect(onFieldChanged).not.toHaveBeenCalled();
  });

  it('shows the saved items instead of an empty list', () => {
    render({
      items: [savedItem],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });

    expect(container!.textContent).toContain('Bijeenkomst');
  });

  it('starts a new item without the selected link', () => {
    render({
      items: [
        {
          ...savedItem,
          links: [
            {
              trigger: '0',
              title: 'Verslag',
              url: 'https://example.com',
              openInNewWindow: false,
            },
          ],
        },
      ],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });

    click(findByText('span', 'Bijeenkomst'));
    click(findByText('button', 'Pas website links (1) aan'));
    click(findByText('span', 'Verslag'));
    expect(findByText('button', 'Nieuwe link')).toBeTruthy();

    click(findByText('button', 'Nieuw item'));
    click(findByText('button', 'Pas website links (0) aan'));

    expect(findByText('button', 'Voeg link toe aan lijst')).toBeTruthy();
    expect(findByText('button', 'Nieuwe link')).toBeUndefined();
  });
});
