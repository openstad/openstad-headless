const {
  shouldForceNewLoginByDefault,
} = require('@openstad-headless/lib/force-new-login');
const pluginExtensions = require('../../services/plugin-extensions');

function getDefaultConfig(project, widgetType, apiConfig) {
  const forceNewLogin = shouldForceNewLoginByDefault(project)
    ? '&forceNewLogin=1'
    : '';
  const loginUrl = `${apiConfig.url}/auth/project/${project.id}/login?useAuth=default${forceNewLogin}&redirectUri=[[REDIRECT_URI]]`;
  const loginUrlAnonymous = `${apiConfig.url}/auth/project/${project.id}/login?useAuth=anonymous${forceNewLogin}&redirectUri=[[REDIRECT_URI]]`;
  const logoutUrl = `${apiConfig.url}/auth/project/${project.id}/logout?useAuth=default&redirectUri=[[REDIRECT_URI]]`;
  const multiProjectLogin = process.env.MULTI_PROJECT_LOGIN === 'true';

  let url = process.env.IMAGE_APP_URL;
  let zipCodeAutofillApiUrl = process.env.ZIPCODE_AUTOFILL_API_URL;
  let zipCodeApiUrl = process.env.ZIPCODE_API_URL;

  let protocol = '';

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    protocol = process.env.FORCE_HTTP ? 'http://' : 'https://';
  }

  let result = {
    api: {
      url: apiConfig.url,
      multiProjectLogin,
    },
    login: {
      url: loginUrl,
      anonymous: {
        url: loginUrlAnonymous,
      },
    },
    logout: {
      url: logoutUrl,
    },
    multiProjectLogin,
    projectId: project.id,
    imageUrl: apiConfig.url + `/api/project/${project.id}/upload`,
    zipCodeApiUrl: zipCodeApiUrl || '',
    zipCodeAutofillApiUrl: zipCodeAutofillApiUrl || '',
    serverTime: new Date().toISOString(),
    gtmEnvironment: process.env.GTM_ENVIRONMENT || 'prod',
    randomSortRotationMs: Number(process.env.RANDOM_SORT_ROTATION_MS) || 0,
  };

  if (
    widgetType == 'resourcedetailmap' ||
    widgetType == 'resourcesmap' ||
    widgetType == 'editormap' ||
    widgetType == 'resourceform'
  ) {
    result.area = project.area?.polygon;
  }

  const pluginCapabilities = pluginExtensions.widgetPluginCapabilities(
    pluginExtensions.get(),
    widgetType
  );
  if (pluginCapabilities) {
    result.pluginCapabilities = pluginCapabilities;
  }

  return result;
}

// Server-owned keys: they decide where the widget sends requests and session
// tokens, so stored widget config (writable by project editors) must not
// override them. Each entry is a path into the config.
const SERVER_OWNED_PATHS = [
  ['api', 'url'],
  ['imageUrl'],
  ['projectId'],
  ['login', 'url'],
  ['login', 'anonymous', 'url'],
  ['logout', 'url'],
  ['zipCodeApiUrl'],
  ['zipCodeAutofillApiUrl'],
];
// Aliases read by the data-store and widgets as request base URLs. The server
// never emits them, so any stored value is dropped.
const SERVER_OWNED_ALIASES = ['apiUrl', 'loginUrl', 'logoutUrl'];

const isPlainObject = (v) =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

const getPath = (obj, path) =>
  path.reduce((o, k) => (isPlainObject(o) ? o[k] : undefined), obj);

function setPath(obj, path, value) {
  let target = obj;
  for (const key of path.slice(0, -1)) {
    if (!isPlainObject(target[key])) target[key] = {};
    target = target[key];
  }
  target[path[path.length - 1]] = value;
}

function pinServerConfig(config, defaultConfig) {
  // Without server defaults (admin preview without a project) nothing is pinned.
  if (!isPlainObject(defaultConfig) || !Object.keys(defaultConfig).length)
    return config;
  for (const alias of SERVER_OWNED_ALIASES) delete config[alias];
  for (const path of SERVER_OWNED_PATHS) {
    const value = getPath(defaultConfig, path);
    if (value !== undefined) setPath(config, path, value);
  }
  return config;
}

module.exports = getDefaultConfig;
module.exports.pinServerConfig = pinServerConfig;
