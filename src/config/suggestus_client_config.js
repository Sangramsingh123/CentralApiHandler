import globalConfig from "./global_config.js";

/**
 * Default Suggestus client configuration derived from global_config.
 */
const suggestusConfig = {
  baseUrl: globalConfig.internalBaseUrl,
  endpoint: globalConfig.defaultEndpoint,
  timeout: globalConfig.timeout,
  appVersion: globalConfig.appVersion,
  headers: globalConfig.defaultHeaders,
};

export default suggestusConfig;
