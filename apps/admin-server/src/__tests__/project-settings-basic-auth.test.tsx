// @vitest-environment jsdom
import {
  SaveControllerProvider,
  useSaveController,
} from '@/components/ui/save-controller';
import ProjectSettings from '@/pages/projects/[project]/settings/index';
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

vi.mock('@/components/ui/page-layout', () => ({
  PageLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/simple-calender-popup', () => ({
  SimpleCalendar: () => null,
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function Bar() {
  useSaveController();
  return null;
}

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

function storedProject(basicAuthActive: boolean) {
  return {
    id: 2,
    name: 'Plannen',
    url: 'plannen.example.nl',
    config: {
      project: { endDate: '2099-01-31T00:00:00.000Z', projectToggle: true },
      basicAuth: { active: basicAuthActive },
    },
  };
}

describe('Website password protection on the project settings page', () => {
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
    vi.restoreAllMocks();
  });

  async function openPage() {
    act(() =>
      root.render(
        <SaveControllerProvider>
          <Bar />
          <ProjectSettings />
        </SaveControllerProvider>
      )
    );
    await flush();
  }

  const passwordInput = () => container.querySelector('input[name="password"]');

  it('shows the password field of a protected site without a render warning', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    project.data = storedProject(true);
    await openPage();

    expect(passwordInput()).not.toBeNull();
    expect(consoleError.mock.calls.flat().join(' ')).not.toContain(
      'Cannot update a component'
    );
  });

  it('shows the password field after switching protection on', async () => {
    project.data = storedProject(false);
    await openPage();
    expect(passwordInput()).toBeNull();

    const label = Array.from(container.querySelectorAll('label')).find(
      (element) => element.textContent?.includes('Wil je de website beveiligen')
    ) as HTMLElement;
    const toggle = label
      .closest('div')!
      .querySelector('[role="switch"]') as HTMLElement;
    act(() => toggle.click());
    await flush();

    expect(passwordInput()).not.toBeNull();
  });
});
