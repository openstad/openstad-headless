import { beforeEach, describe, expect, it } from 'vitest';

import getDefaultConfig from './widget-default-config.js';

const apiConfig = { url: 'https://api.example.com' };

describe('getDefaultConfig login urls', () => {
  beforeEach(() => {
    process.env.IMAGE_APP_URL = 'https://images.example.com';
    delete process.env.MULTI_PROJECT_LOGIN;
  });

  it('adds forceNewLogin=1 by default when multi-project login is off', () => {
    const result = getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig);

    expect(result.login.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=default&forceNewLogin=1&redirectUri=[[REDIRECT_URI]]'
    );
    expect(result.login.anonymous.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=anonymous&forceNewLogin=1&redirectUri=[[REDIRECT_URI]]'
    );
  });

  it('omits forceNewLogin when the project config disables it explicitly', () => {
    const project = {
      id: 2,
      config: { auth: { forceNewLoginOnWidgets: false } },
    };
    const result = getDefaultConfig(project, 'likes', apiConfig);

    expect(result.login.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=default&redirectUri=[[REDIRECT_URI]]'
    );
  });

  it('omits forceNewLogin by default when multi-project login is on', () => {
    process.env.MULTI_PROJECT_LOGIN = 'true';
    const result = getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig);

    expect(result.login.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=default&redirectUri=[[REDIRECT_URI]]'
    );
    expect(result.login.anonymous.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=anonymous&redirectUri=[[REDIRECT_URI]]'
    );
  });

  it('adds forceNewLogin=1 when forceNewLoginOnWidgets is set', () => {
    const project = {
      id: 2,
      config: { auth: { forceNewLoginOnWidgets: true } },
    };
    const result = getDefaultConfig(project, 'likes', apiConfig);

    expect(result.login.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=default&forceNewLogin=1&redirectUri=[[REDIRECT_URI]]'
    );
    expect(result.login.anonymous.url).toBe(
      'https://api.example.com/auth/project/2/login?useAuth=anonymous&forceNewLogin=1&redirectUri=[[REDIRECT_URI]]'
    );
  });

  it('keeps the gtm environment in the output', () => {
    process.env.GTM_ENVIRONMENT = 'acc';
    const result = getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig);

    expect(result.gtmEnvironment).toBe('acc');
  });

  it('falls back to the prod gtm environment', () => {
    delete process.env.GTM_ENVIRONMENT;
    const result = getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig);

    expect(result.gtmEnvironment).toBe('prod');
  });

  it('tells widgets when multi-project login is enabled', () => {
    process.env.MULTI_PROJECT_LOGIN = 'true';
    expect(
      getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig)
        .multiProjectLogin
    ).toBe(true);
    delete process.env.MULTI_PROJECT_LOGIN;
    expect(
      getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig)
        .multiProjectLogin
    ).toBe(false);
  });

  it('passes the multi-project flag to the data store through the api config', () => {
    process.env.MULTI_PROJECT_LOGIN = 'true';
    expect(
      getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig).api
    ).toEqual({ url: apiConfig.url, multiProjectLogin: true });
    delete process.env.MULTI_PROJECT_LOGIN;
    expect(
      getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig).api
        .multiProjectLogin
    ).toBe(false);
  });

  it('keeps the logout url unchanged', () => {
    const result = getDefaultConfig({ id: 2, config: {} }, 'likes', apiConfig);

    expect(result.logout.url).toBe(
      'https://api.example.com/auth/project/2/logout?useAuth=default&redirectUri=[[REDIRECT_URI]]'
    );
  });
});

describe('pinServerConfig', () => {
  const evil = 'https://evil.example';

  it('lets server-derived urls win over stored widget config', () => {
    process.env.IMAGE_APP_URL = 'https://images.example.com';
    const defaults = getDefaultConfig(
      { id: 2, config: {} },
      'likes',
      apiConfig
    );
    const merged = {
      api: { url: evil, multiProjectLogin: false },
      imageUrl: evil,
      projectId: 99,
      login: { url: evil, anonymous: { url: evil } },
      logout: { url: evil },
      title: 'kept',
    };

    const result = getDefaultConfig.pinServerConfig(merged, defaults);

    expect(result.api.url).toBe(apiConfig.url);
    expect(result.imageUrl).toBe(defaults.imageUrl);
    expect(result.projectId).toBe(2);
    expect(result.login.url).toBe(defaults.login.url);
    expect(result.login.anonymous.url).toBe(defaults.login.anonymous.url);
    expect(result.logout.url).toBe(defaults.logout.url);
    expect(result.title).toBe('kept');
  });

  it('drops alias keys, pins zip code urls and survives non-object values', () => {
    process.env.IMAGE_APP_URL = 'https://images.example.com';
    delete process.env.ZIPCODE_API_URL;
    const defaults = getDefaultConfig(
      { id: 2, config: {} },
      'likes',
      apiConfig
    );
    const result = getDefaultConfig.pinServerConfig(
      {
        apiUrl: evil,
        loginUrl: evil,
        logoutUrl: evil,
        zipCodeApiUrl: evil,
        zipCodeAutofillApiUrl: evil,
        api: 'nope',
        login: null,
      },
      defaults
    );

    expect(result.apiUrl).toBeUndefined();
    expect(result.loginUrl).toBeUndefined();
    expect(result.logoutUrl).toBeUndefined();
    expect(result.zipCodeApiUrl).toBe('');
    expect(result.zipCodeAutofillApiUrl).toBe('');
    expect(result.api.url).toBe(apiConfig.url);
    expect(result.login.url).toBe(defaults.login.url);
  });

  it('leaves config untouched when there are no server defaults (preview)', () => {
    const merged = { api: { url: 'x' }, title: 't' };
    expect(getDefaultConfig.pinServerConfig(merged, {})).toEqual(merged);
  });
});
