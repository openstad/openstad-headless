import type { Marker } from '@/components/markers-editor';
import type { Root } from 'react-dom/client';
import {
  type Mock,
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { builtinEnvironments } from 'vitest/environments';

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2', id: '1' },
    pathname: '/projects/[project]/areas/markers/[id]',
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TileLayer: () => null,
  Marker: () => null,
  useMapEvents: () => null,
}));

vi.mock('@/components/image-uploader', () => ({ ImageUploader: () => null }));

(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const markerWithoutImageFields = {
  lat: 52.38,
  lng: 6.27,
  title: 'Molenhof',
  description: '',
  color: '#555588',
  icon: '',
  url: '',
  openInNewTab: false,
  buttonText: '',
} as Marker;

const nodeEvents = {
  Event: globalThis.Event,
  CustomEvent: globalThis.CustomEvent,
};
let teardownDom: (global: any) => unknown;
let act: typeof import('react').act;
let createRoot: typeof import('react-dom/client').createRoot;
let MarkersEditor: typeof import('@/components/markers-editor').default;
let SaveControllerProvider: typeof import('@/components/ui/save-controller').SaveControllerProvider;
let useSaveController: typeof import('@/components/ui/save-controller').useSaveController;
let controller: ReturnType<
  typeof import('@/components/ui/save-controller').useSaveController
>;
let container: HTMLDivElement;
let root: Root;
let onSave: Mock<(name: string, markers: Marker[]) => Promise<void>>;

beforeAll(async () => {
  ({ teardown: teardownDom } = await builtinEnvironments.jsdom.setup(
    globalThis,
    {}
  ));
  const domWindow = document.defaultView as any;
  (globalThis as any).Event = domWindow.Event;
  (globalThis as any).CustomEvent = domWindow.CustomEvent;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  ({ act } = await import('react'));
  ({ createRoot } = await import('react-dom/client'));
  ({ default: MarkersEditor } = await import('@/components/markers-editor'));
  ({ SaveControllerProvider, useSaveController } =
    await import('@/components/ui/save-controller'));
});

afterAll(async () => {
  await teardownDom(globalThis);
  (globalThis as any).Event = nodeEvents.Event;
  (globalThis as any).CustomEvent = nodeEvents.CustomEvent;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Bar() {
  controller = useSaveController();
  return null;
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

async function renderEditor(initialMarkers: Marker[]) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  onSave = vi.fn<(name: string, markers: Marker[]) => Promise<void>>(
    async () => {}
  );
  act(() =>
    root.render(
      <SaveControllerProvider>
        <Bar />
        <MarkersEditor
          initialName="Markers"
          initialMarkers={initialMarkers}
          project="2"
          onSave={onSave}
          useGlobalSave
        />
      </SaveControllerProvider>
    )
  );
  await settle();
}

async function openFirstMarker() {
  const item = container.querySelector('li') as HTMLLIElement;
  act(() => item.click());
  await settle();
}

function typeInto(selector: string, value: string) {
  const input = container.querySelector(selector) as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function clickButton(text: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === text
  ) as HTMLButtonElement;
  act(() => button.click());
}

describe('Markers bewerken: image fields', () => {
  it('keeps the save bar clean when an existing marker without an image is opened', async () => {
    await renderEditor([markerWithoutImageFields]);

    await openFirstMarker();

    expect(controller.isDirty).toBe(false);
  });

  it('keeps the save bar clean when an existing marker with image fields is opened', async () => {
    await renderEditor([
      { ...markerWithoutImageFields, image: '', imageAlt: '' },
    ]);

    await openFirstMarker();

    expect(controller.isDirty).toBe(false);
  });

  it('shows the alt text field with its accessibility description', async () => {
    await renderEditor([markerWithoutImageFields]);

    await openFirstMarker();

    expect(container.textContent).toContain('Alt-tekst afbeelding');
    expect(container.textContent).toContain(
      'wenselijk voor de toegankelijkheid van de website'
    );
    expect(container.querySelector('input[name="imageAlt"]')).not.toBeNull();
  });

  it('saves the alt text with the marker', async () => {
    await renderEditor([markerWithoutImageFields]);
    await openFirstMarker();

    typeInto('input[name="imageAlt"]', 'Plein met bomen');
    await settle();
    clickButton('Toepassen');
    await settle();
    act(() => controller.triggerSave());
    await settle();

    expect(onSave).toHaveBeenCalledTimes(1);
    const [, savedMarkers] = onSave.mock.calls[0];
    expect(savedMarkers[0].imageAlt).toBe('Plein met bomen');
    expect(savedMarkers[0].title).toBe('Molenhof');
  });
});
