/** @vitest-environment jsdom */
import WidgetMultiProjectSettings from '@/pages/projects/[project]/widgets/multiprojectresourceoverview/[id]/settings';
import { type ComponentProps, act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2', id: '199' },
    events: { on() {}, off() {}, emit() {} },
  }),
}));

vi.mock('@/hooks/use-project-list', () => ({
  default: () => ({
    data: [
      { id: 2, name: 'Plannen' },
      { id: 3, name: 'Begroten' },
      { id: 4, name: 'Keuzewijzer' },
    ],
  }),
}));

vi.mock('@/components/image-uploader', () => ({
  ImageUploader: () => null,
}));

vi.mock('@/components/simple-calender-popup', () => ({
  SimpleCalendar: () => null,
}));

vi.mock('@openstad-headless/ui/src', () => ({
  Spacer: () => null,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as any).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

type SettingsProps = ComponentProps<typeof WidgetMultiProjectSettings>;
type SelectedProject = NonNullable<SettingsProps['selectedProjects']>[number];

const pushed: Array<[string, unknown]> = [];

const wait = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
  });

describe('Instellingen multi project', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    pushed.length = 0;
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(selectedProjects: SelectedProject[]) {
    const props = {
      selectedProjects,
      projectId: '2',
      updateConfig: async () => {},
      onFieldChanged: (name: string, value: unknown) =>
        pushed.push([name, value]),
    } as unknown as SettingsProps;
    act(() => root.render(<WidgetMultiProjectSettings {...props} />));
  }

  function row(projectName: string) {
    const found = Array.from(container.querySelectorAll('form > div')).find(
      (candidate) =>
        candidate.querySelector('label')?.textContent === projectName
    );
    if (!found) throw new Error(`No row for project ${projectName}`);
    return found as HTMLElement;
  }

  function toggleProject(projectName: string) {
    const toggle = row(projectName).querySelector(
      '[role="switch"]'
    ) as HTMLElement;
    act(() => toggle.click());
  }

  function field(projectName: string, fieldName: string) {
    return row(projectName).querySelector(
      `input[name$=".${fieldName}"]`
    ) as HTMLInputElement;
  }

  function type(projectName: string, fieldName: string, value: string) {
    const input = field(projectName, fieldName);
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!;
    act(() => {
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function lastPushedProjects() {
    const entries = pushed.filter(([name]) => name === 'selectedProjects');
    return entries[entries.length - 1]?.[1] as SelectedProject[] | undefined;
  }

  it('keeps a label when another project is switched on afterwards', async () => {
    render([]);
    toggleProject('Plannen');
    await wait();
    type('Plannen', 'label', 'Label Plannen');
    await wait();
    toggleProject('Begroten');
    await wait();

    expect(field('Plannen', 'label').value).toBe('Label Plannen');
    expect(
      lastPushedProjects()?.map((project) => [project.id, project.label])
    ).toEqual([
      [2, 'Label Plannen'],
      [3, ''],
    ]);
  });

  it('keeps a label when another project is switched off afterwards', async () => {
    render([]);
    toggleProject('Plannen');
    await wait();
    toggleProject('Begroten');
    await wait();
    type('Begroten', 'label', 'Label Begroten');
    await wait();
    toggleProject('Plannen');
    await wait();

    expect(field('Begroten', 'label').value).toBe('Label Begroten');
    expect(
      lastPushedProjects()?.map((project) => [project.id, project.label])
    ).toEqual([[3, 'Label Begroten']]);
  });

  it('keeps the tile switch of the first project off when a second project is added', async () => {
    render([]);
    toggleProject('Plannen');
    await wait();
    toggleProject('Begroten');
    await wait();

    expect(
      lastPushedProjects()?.map((project) => [
        project.id,
        project.includeProjectsInOverview,
      ])
    ).toEqual([
      [2, false],
      [3, false],
    ]);
  });

  it('pushes a field of a stored project by its own index', async () => {
    render([
      { id: 2, name: 'Plannen', label: 'Plannen oud' },
      { id: 3, name: 'Begroten', label: 'Begroten oud' },
    ] as unknown as SelectedProject[]);
    type('Begroten', 'label', 'Begroten nieuw');
    type('Plannen', 'detailPageLink', '/plannen/[id]');
    await wait();

    expect(pushed).toEqual([
      ['selectedProjects.1.label', 'Begroten nieuw'],
      ['selectedProjects.0.detailPageLink', '/plannen/[id]'],
    ]);
  });
});
