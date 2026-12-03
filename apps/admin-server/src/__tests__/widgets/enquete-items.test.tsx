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

  function matrixList(heading: string) {
    return findByText('h1, h2, h3, h4, h5, h6', heading)?.closest(
      '.justify-between'
    );
  }

  function matrixEntries(heading: string) {
    return Array.from(
      matrixList(heading)?.querySelectorAll('.gap-1 > div') || []
    ).map((element) => element.textContent?.trim());
  }

  function input(name: string) {
    return container!.querySelector<HTMLInputElement>(`input[name="${name}"]`);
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

  const matrixQuestion = {
    id: 'q2',
    trigger: '2',
    title: 'Hoe tevreden?',
    fieldKey: 'tevreden',
    questionType: 'matrix',
    matrix: {
      rows: [
        { trigger: '0', text: 'Rij A' },
        { trigger: '1', text: 'Rij B' },
      ],
      columns: [{ trigger: '0', text: 'Kolom 1' }],
    },
  };

  function openMatrix() {
    render({
      items: [matrixQuestion],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });
    click(findByText('span', 'Hoe tevreden?'));
    click(findByText('button', 'Matrix antwoordopties aanpassen'));
  }

  it('keeps a typed column when a row is added first', () => {
    openMatrix();

    type(input('matrix.columns.1.text')!, 'Kolom 2');
    type(input('matrix.rows.2.text')!, 'Rij C');
    click(
      buttonIn(matrixList('Lijst van onderwerpen'), 'Voeg optie toe aan lijst')
    );
    click(buttonIn(matrixList('Lijst van kopjes'), 'Voeg optie toe aan lijst'));

    expect(matrixEntries('Lijst van onderwerpen')).toEqual([
      'Rij A',
      'Rij B',
      'Rij C',
    ]);
    expect(matrixEntries('Lijst van kopjes')).toEqual(['Kolom 1', 'Kolom 2']);
  });

  it('adds a row while a column is selected and keeps the column edit', () => {
    openMatrix();

    click(findByText('span', 'Kolom 1'));
    type(input('matrix.columns.0.text')!, 'Kolom 1 aangepast');
    type(input('matrix.rows.2.text')!, 'Rij C');
    click(
      buttonIn(matrixList('Lijst van onderwerpen'), 'Voeg optie toe aan lijst')
    );

    expect(matrixEntries('Lijst van onderwerpen')).toEqual([
      'Rij A',
      'Rij B',
      'Rij C',
    ]);
    expect(matrixEntries('Lijst van kopjes')).toEqual(['Kolom 1 aangepast']);
  });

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

  function selectType(value: string) {
    const select = Array.from(
      container!.querySelectorAll<HTMLSelectElement>(
        'select[aria-hidden="true"]'
      )
    ).find((element) => element.querySelector(`option[value="${value}"]`));
    expect(select).toBeTruthy();
    act(() => {
      select!.value = value;
      select!.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it('starts a new item without the selected matrix entry', () => {
    openMatrix();

    click(findByText('span', 'Kolom 1'));
    expect(
      buttonIn(matrixList('Lijst van kopjes'), 'Nieuwe optie')
    ).toBeTruthy();

    click(buttonIn(card('Lijst van huidige items'), 'Nieuw item'));
    selectType('matrix');
    click(findByText('button', 'Matrix antwoordopties aanpassen'));

    expect(
      buttonIn(matrixList('Lijst van kopjes'), 'Voeg optie toe aan lijst')
    ).toBeTruthy();
    expect(
      buttonIn(matrixList('Lijst van kopjes'), 'Nieuwe optie')
    ).toBeUndefined();
  });

  const skipSummaryLabel =
    'Wil je het overzicht van gemaakte keuzes overslaan?';

  it('shows the saved skip summary setting for a dilemma question', () => {
    render({
      items: [
        {
          id: 'q3',
          trigger: '3',
          title: 'Kies je richting',
          fieldKey: 'richting',
          questionType: 'dilemma',
          skipChoicesSummary: true,
          options: [
            { trigger: '0', titles: [{ key: 'Parkeren', key_b: 'Groen' }] },
          ],
        },
      ],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });
    click(findByText('span', 'Kies je richting'));

    const label = findByText('label', skipSummaryLabel);
    expect(label).toBeTruthy();
    expect(
      label!.parentElement!.querySelector('button[role="combobox"]')
        ?.textContent
    ).toContain('Ja');
  });

  it('hides the skip summary setting for a multiple choice question', () => {
    render({
      items: [question],
      onFieldChanged: vi.fn(),
      updateConfig: vi.fn(),
    });
    click(findByText('span', 'Welke kleur?'));

    expect(findByText('label', 'Is dit veld verplicht?')).toBeTruthy();
    expect(findByText('label', skipSummaryLabel)).toBeUndefined();
  });
});
