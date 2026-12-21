import type { Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { builtinEnvironments } from 'vitest/environments';

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let React: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let KeepClicksInPopup: typeof import('./comment-popup').KeepClicksInPopup;
let saveCommentEdit: typeof import('./comment-popup').saveCommentEdit;
let map: HTMLDivElement;
let popupContent: HTMLDivElement;
let root: Root;

beforeAll(async () => {
  ({ teardown: teardownDom } = await builtinEnvironments.jsdom.setup(
    globalThis,
    {}
  ));
  const domWindow = document.defaultView as any;
  (globalThis as any).Event = domWindow.Event;
  (globalThis as any).CustomEvent = domWindow.CustomEvent;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  React = await import('react');
  ({ createRoot } = await import('react-dom/client'));
  ({ KeepClicksInPopup, saveCommentEdit } = await import('./comment-popup'));
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

beforeEach(() => {
  map = document.createElement('div');
  popupContent = document.createElement('div');
  map.appendChild(popupContent);
  document.body.appendChild(map);
  root = createRoot(popupContent);
});

afterEach(async () => {
  await React.act(async () => {
    root.unmount();
  });
  map.remove();
});

function ButtonThatDisappears() {
  const [visible, setVisible] = React.useState(true);
  if (!visible) return <p>Formulier</p>;
  return <button onClick={() => setVisible(false)}>Bewerken</button>;
}

describe('KeepClicksInPopup', () => {
  test('keeps a click away from the map when the clicked button disappears', async () => {
    const mapClick = vi.fn();
    map.addEventListener('click', mapClick);
    await React.act(async () => {
      root.render(
        <KeepClicksInPopup>
          <ButtonThatDisappears />
        </KeepClicksInPopup>
      );
    });

    const button = popupContent.querySelector('button');
    if (!button) throw new Error('No button');
    await React.act(async () => {
      button.click();
    });

    expect(popupContent.querySelector('button')).toBeNull();
    expect(popupContent.textContent).toBe('Formulier');
    expect(mapClick).not.toHaveBeenCalled();
  });
});

describe('saveCommentEdit', () => {
  test('sends the form values with the widget and page, and reports success', async () => {
    const update = vi.fn(async () => ({}));

    const saved = await saveCommentEdit(
      { update },
      { id: '7', description: 'Nieuwe tekst', sentiment: '' },
      { widgetId: 3, embeddedUrl: 'http://example.test/kaart' }
    );

    expect(saved).toBe(true);
    expect(update).toHaveBeenCalledWith({
      id: '7',
      description: 'Nieuwe tekst',
      widgetId: 3,
      embeddedUrl: 'http://example.test/kaart',
    });
  });

  test('reports failure when saving fails', async () => {
    const update = vi.fn(async () => {
      throw new Error('forced');
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const saved = await saveCommentEdit(
      { update },
      { id: '7', description: 'Nieuwe tekst' },
      { widgetId: 3, embeddedUrl: 'http://example.test/kaart' }
    );

    expect(saved).toBe(false);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
