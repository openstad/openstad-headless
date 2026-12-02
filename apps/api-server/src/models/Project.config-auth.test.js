import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

process.env.NODE_CONFIG_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../config'
);
process.env.SUPPRESS_NO_CONFIG_WARNING = '1';

const require = createRequire(import.meta.url);
const db = require('../db');

const storedConfig = () => ({
  auth: {
    provider: {
      openstad: {
        clientId: 'client-a',
        clientSecret: 'secret-a',
        authTypes: ['Url'],
      },
    },
  },
});

function buildProject(viewer) {
  const p = db.Project.build({ id: 1, name: 'A', config: storedConfig() });
  p.auth = Object.create(db.Project.auth);
  p.auth.user = viewer;
  return p;
}

const attackBody = () => ({
  config: {
    project: { projectHasEnded: true },
    auth: {
      jwtSecret: 'x',
      adapter: { openstad: { modulePath: 'evil' } },
      provider: {
        openstad: {
          clientSecret: 'stolen',
          serverUrlInternal: 'https://evil.example',
          userMapping: '{"identifier":"user => 1"}',
          modulePath: 'evil',
          adapter: 'evil',
          authTypes: ['Url', 'Local'],
          requiredUserFields: ['name'],
          twoFactorRoles: [],
          config: { fromEmail: 'a@b.nl', defaultRoleId: '1' },
        },
      },
    },
  },
});

const authorize = (role) => {
  const body = attackBody();
  buildProject({ role, id: 1 }).authorizeData(body, 'update', { role, id: 1 });
  return body.config;
};

describe('Project.config auth write protection', () => {
  it('editor can only write the auth settings exposed in the admin UI', () => {
    const cfg = authorize('editor');
    const openstad = cfg.auth.provider.openstad;
    expect(cfg.project).toEqual({});
    expect(cfg.auth.jwtSecret).toBeUndefined();
    expect(cfg.auth.adapter).toBeUndefined();
    expect(openstad.clientSecret).toBeUndefined();
    expect(openstad.serverUrlInternal).toBeUndefined();
    expect(openstad.userMapping).toBeUndefined();
    expect(openstad.modulePath).toBeUndefined();
    expect(openstad.adapter).toBeUndefined();
    expect(openstad.twoFactorRoles).toBeUndefined();
    expect(openstad.authTypes).toEqual(['Url', 'Local']);
    expect(openstad.requiredUserFields).toEqual(['name']);
    expect(openstad.config).toEqual({ fromEmail: 'a@b.nl' });
  });

  it('project admin may also set twoFactorRoles but not adapter internals', () => {
    const openstad = authorize('admin').auth.provider.openstad;
    expect(openstad.twoFactorRoles).toEqual([]);
    expect(openstad.config.defaultRoleId).toBe('1');
    expect(openstad.userMapping).toBeUndefined();
    expect(openstad.serverUrlInternal).toBeUndefined();
  });

  it('superuser keeps control over auth config except userMapping', () => {
    const cfg = authorize('superuser');
    expect(cfg.auth.provider.openstad.userMapping).toBeUndefined();
    expect(cfg.auth.provider.openstad.clientSecret).toBe('stolen');
    expect(cfg.auth.adapter.openstad.modulePath).toBe('evil');
  });

  it('member cannot write config at all', () => {
    expect(authorize('member')).toBeUndefined();
  });
});

describe('Project.config infrastructure keys', () => {
  const write = (role) => {
    const body = {
      config: {
        uniqueId: 'openstad-api',
        tlsSecretName: 'other-secret',
        tlsExtraDomains: ['evil.example'],
        project: { tags: [1] },
      },
    };
    buildProject({ role, id: 1 }).authorizeData(body, 'update', {
      role,
      id: 1,
    });
    return body.config;
  };

  it('editors and admins cannot choose which ingress or TLS secret is managed', () => {
    for (const role of ['editor', 'admin']) {
      const cfg = write(role);
      expect(cfg.uniqueId).toBeUndefined();
      expect(cfg.tlsSecretName).toBeUndefined();
      expect(cfg.tlsExtraDomains).toBeUndefined();
      expect(cfg.project).toEqual({ tags: [1] });
    }
  });

  it('superuser can still set them', () => {
    const cfg = write('superuser');
    expect(cfg.uniqueId).toBe('openstad-api');
    expect(cfg.tlsSecretName).toBe('other-secret');
    expect(cfg.tlsExtraDomains).toEqual(['evil.example']);
  });
});

describe('Project.config auth secrets on view', () => {
  it('hides client secrets from editors and admins', () => {
    for (const role of ['editor', 'admin']) {
      const json = buildProject({ role, id: 1 }).toJSON();
      expect(json.config.auth.provider.openstad.clientSecret).toBeUndefined();
      expect(json.config.auth.provider.openstad.clientId).toBe('client-a');
    }
  });

  it('hides the secret of a client fetched through includeAuthConfig', () => {
    const project = buildProject({ role: 'admin', id: 1 });
    const config = project.config;
    config.auth.provider.openstad.client = { clientSecret: 'secret-a' };
    project.setDataValue('config', config);

    const json = project.toJSON();
    expect(
      json.config.auth.provider.openstad.client.clientSecret
    ).toBeUndefined();
  });

  it('shows client secrets to a superuser', () => {
    const json = buildProject({ role: 'superuser', id: 1 }).toJSON();
    expect(json.config.auth.provider.openstad.clientSecret).toBe('secret-a');
  });

  it('hides config from members', () => {
    expect(
      buildProject({ role: 'member', id: 1 }).toJSON().config
    ).toBeUndefined();
  });
});

describe('Project login redirect allowlist write protection', () => {
  const write = (role) => {
    const body = {
      url: 'https://evil.example',
      config: { allowedDomains: ['evil.example'], project: { x: 1 } },
    };
    buildProject({ role, id: 1 }).authorizeData(body, 'update', {
      role,
      id: 1,
    });
    return body;
  };

  it('editors cannot change allowedDomains or the project url', () => {
    const body = write('editor');
    expect(body.url).toBeUndefined();
    expect(body.config.allowedDomains).toBeUndefined();
    expect(body.config.project).toEqual({ x: 1 });
  });

  it('project admins can', () => {
    const body = write('admin');
    expect(body.url).toBe('https://evil.example');
    expect(body.config.allowedDomains).toEqual(['evil.example']);
  });
});

describe('Project admin-only settings write protection', () => {
  const write = (role) => {
    const body = {
      name: 'Renamed',
      emailConfig: { notifications: { fromAddress: 'evil@example.com' } },
      config: {
        project: {
          endDate: '2030-01-01',
          projectToggle: true,
          lastUrl: 'x',
          projectHasEnded: true,
          cssUrl: ['https://evil.example/a.css'],
          cssCustom: 'body{}',
          tags: [1],
        },
        basicAuth: { active: true, password: 'x' },
        users: { canCreateNewUsers: false },
        anonymize: { anonymizeUsersXDaysAfterEndDate: 1 },
        dataScope: { users: { enabled: true } },
        votes: { isActive: true },
        auth: {
          provider: {
            openstad: {
              config: {
                fromEmail: 'a@b.nl',
                twoFactor: { title: 'x' },
                configureTwoFactor: { title: 'y' },
              },
            },
          },
        },
      },
    };
    buildProject({ role, id: 1 }).authorizeData(body, 'update', {
      role,
      id: 1,
    });
    return body;
  };

  it('editors keep the settings the admin panel shows them', () => {
    const body = write('editor');
    expect(body.config.project).toEqual({ tags: [1] });
    expect(body.config.votes).toEqual({ isActive: true });
    expect(body.config.auth.provider.openstad.config).toEqual({
      fromEmail: 'a@b.nl',
    });
  });

  it('editors cannot change admin-only settings', () => {
    const body = write('editor');
    expect(body.name).toBeUndefined();
    expect(body.emailConfig).toBeUndefined();
    expect(body.config.basicAuth).toBeUndefined();
    expect(body.config.users).toBeUndefined();
    expect(body.config.anonymize).toBeUndefined();
    expect(body.config.dataScope).toBeUndefined();
  });

  it('project admins can', () => {
    const body = write('admin');
    expect(body.name).toBe('Renamed');
    expect(body.emailConfig.notifications.fromAddress).toBe('evil@example.com');
    expect(body.config.project.projectHasEnded).toBe(true);
    expect(body.config.project.cssCustom).toBe('body{}');
    expect(body.config.basicAuth).toEqual({ active: true, password: 'x' });
    expect(body.config.users).toEqual({ canCreateNewUsers: false });
    expect(body.config.dataScope).toEqual({ users: { enabled: true } });
    expect(body.config.auth.provider.openstad.config.twoFactor).toEqual({
      title: 'x',
    });
  });
});
