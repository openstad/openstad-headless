/**
 * @vitest-environment jsdom
 */
import WidgetEnqueteItems from '@/pages/projects/[project]/widgets/enquete/[id]/items';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/router', () => ({
  useRouter: () => ({ query: {}, events: { on() {}, off() {}, emit() {} } }),
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

Element.prototype.scrollIntoView ??= () => {};

describe('WidgetEnqueteItems answer options', () => {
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
      root.render(<WidgetEnqueteItems {...props} />);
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

  function card(heading: string) {
    return findByText('h1, h2, h3, h4, h5, h6', heading)?.closest(
      '.rounded-md'
    );
  }

  function buttonIn(container: Element | null | undefined, text: string) {
    return Array.from(container?.querySelectorAll('button') || []).find(
      (element) => element.textContent?.trim() === text
    );
  }

  function optionInput() {
    return container!.querySelector<HTMLInputElement>(
      'input[name$=".titles.0.key"]'
    );
  }

  function type(input: HTMLInputElement, value: string) {
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!;
    act(() => {
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  const question = {
    id: 'q1',
    trigger: '1',
    title: 'Welke kleur?',
    fieldKey: 'kleur',
    questionType: 'multiplechoice',
    options: [
      { trigger: '0', titles: [{ key: 'Rood' }] },
      { trigger: '1', titles: [{ key: 'Blauw' }] },
    ],
  };

  it('starts a new option with an empty field after editing one', () => {
    render({
      items: [question],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });

    click(findByText('span', 'Welke kleur?'));
    click(findByText('button', 'Antwoordopties (2) aanpassen'));
    click(findByText('span', 'Rood'));

    const input = optionInput();
    expect(input?.value).toBe('Rood');
    type(input!, 'Rood aangepast');

    click(findByText('button', 'Nieuwe optie'));

    expect(optionInput()?.value).toBe('');
    expect(findByText('span', 'Rood aangepast')).toBeTruthy();
    expect(findByText('button', 'Voeg optie toe aan lijst')).toBeTruthy();
  });

  it('shows the new item button in the list instead of below the form', () => {
    render({
      items: [question],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });

    click(findByText('span', 'Welke kleur?'));

    expect(buttonIn(card('Enquete items'), 'Nieuw item')).toBeUndefined();
    click(buttonIn(card('Lijst van huidige items'), 'Nieuw item'));

    expect(findByText('button', 'Voeg item toe aan lijst')).toBeTruthy();
    expect(findByText('button', 'Nieuw item')).toBeUndefined();
  });

  it('closes the answer options panel when starting a new item', () => {
    render({
      items: [question],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });

    click(findByText('span', 'Welke kleur?'));
    click(findByText('button', 'Antwoordopties (2) aanpassen'));
    expect(card('Lijst van antwoordopties')).toBeTruthy();

    click(buttonIn(card('Lijst van huidige items'), 'Nieuw item'));

    expect(card('Lijst van antwoordopties')).toBeFalsy();
    expect(findByText('button', 'Voeg item toe aan lijst')).toBeTruthy();
  });
});
