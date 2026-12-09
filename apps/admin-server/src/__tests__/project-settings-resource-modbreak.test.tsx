// @vitest-environment jsdom
import {
  SaveControllerProvider,
  useSaveController,
} from '@/components/ui/save-controller';
import ProjectSettingsResource from '@/pages/projects/[project]/settings/resource/index';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const project = vi.hoisted(() => ({
  data: undefined as any,
  updateProject: undefined as any,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({
    query: { project: '2' },
    events: { on() {}, off() {}, emit() {} },
    push() {},
  }),
}));

vi.mock('@/hooks/use-project', () => ({
  useProject: () => ({
    data: project.data,
    isLoading: false,
    updateProject: project.updateProject,
  }),
}));

vi.mock('@/hooks/use-tags', () => ({
  default: () => ({ data: [] }),
}));

vi.mock('@/hooks/use-statuses', () => ({
  default: () => ({ data: [] }),
}));

vi.mock('@/components/ui/page-layout', () => ({
  PageLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let controller: ReturnType<typeof useSaveController>;

function Bar() {
  controller = useSaveController();
  return null;
}

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function storedProject(resources: Record<string, unknown>) {
  return {
    id: 2,
    name: 'Plannen',
    config: {
      resources: {
        canAddNewResources: true,
        minimumYesVotes: 100,
        titleMinLength: 10,
        titleMaxLength: 50,
        summaryMinLength: 20,
        summaryMaxLength: 140,
        descriptionMinLength: 140,
        descriptionMaxLength: 5000,
        ...resources,
      },
      project: { imageCropRatioWidth: 16, imageCropRatioHeight: 9 },
    },
  };
}

describe('Inzendingsinstellingen and the modbreak title', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    project.updateProject = vi.fn(async () => project.data);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function openPage() {
    act(() =>
      root.render(
        <SaveControllerProvider>
          <Bar />
          <ProjectSettingsResource />
        </SaveControllerProvider>
      )
    );
    await flush();
  }

  function typeInto(field: string, value: string) {
    const input = container.querySelector(
      `input[name="${field}"]`
    ) as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!;
    act(() => {
      setValue.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function changeTitleMaxLengthAndSave() {
    await openPage();
    typeInto('titleMaxLength', '51');
    await flush();
    act(() => controller.triggerSave());
    await flush();
  }

  it('saves a project that never had a modbreak title', async () => {
    project.data = storedProject({});
    await changeTitleMaxLengthAndSave();

    expect(controller.errorMessage).toBeNull();
    expect(project.updateProject).toHaveBeenCalledTimes(1);
    const sent = project.updateProject.mock.calls[0][0];
    expect(sent.resources.titleMaxLength).toBe(51);
    expect(sent.resources.modbreakTitle).toBe('');
  });

  it('keeps a stored modbreak title when saving another setting', async () => {
    project.data = storedProject({ modbreakTitle: 'Reactie gemeente' });
    await changeTitleMaxLengthAndSave();

    expect(controller.errorMessage).toBeNull();
    expect(project.updateProject).toHaveBeenCalledTimes(1);
    expect(project.updateProject.mock.calls[0][0].resources.modbreakTitle).toBe(
      'Reactie gemeente'
    );
  });
});
