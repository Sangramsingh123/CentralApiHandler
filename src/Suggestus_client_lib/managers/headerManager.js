import globalConfig from "../../config/global_config.js";

/**
 * Manages default and dynamic HTTP headers automatically attached to every request.
 */
let customHeaders = {};

/**
 * Returns a copy of all configured base and custom headers.
 */
export function getConfiguredHeaders() {
  return {
    ...globalConfig.defaultHeaders,
    ...customHeaders,
  };
}

/**
 * Sets or updates a single custom header for subsequent requests.
 */
export function setHeader(key, value) {
  if (!key) return getConfiguredHeaders();
  if (value === undefined || value === null || value === "") {
    delete customHeaders[key];
  } else {
    customHeaders[key] = String(value);
  }
  return getConfiguredHeaders();
}

/**
 * Merges multiple custom headers into the header store.
 */
export function setHeaders(headersObj = {}) {
  Object.entries(headersObj).forEach(([key, value]) => {
    setHeader(key, value);
  });
  return getConfiguredHeaders();
}

/**
 * Removes a custom header by key.
 */
export function removeHeader(key) {
  delete customHeaders[key];
  return getConfiguredHeaders();
}

/**
 * Clears all dynamically added custom headers while keeping global defaults.
 */
export function clearCustomHeaders() {
  customHeaders = {};
  return getConfiguredHeaders();
}

/**
 * Builds the complete automatic header map for an outgoing API request.
 */
export function buildRequestHeaders({
  processId,
  sessionData,
  footprint,
  requestHeaders = {},
} = {}) {
  const headers = {
    ...getConfiguredHeaders(),
    "X-App-Version": globalConfig.appVersion,
    "X-Request-Timestamp": new Date().toISOString(),
  };

  if (processId) {
    headers["X-Process-Id"] = String(processId);
  }

  if (sessionData?.sessionToken) {
    headers["Authorization"] = `Bearer ${sessionData.sessionToken}`;
    headers["X-Session-Token"] = sessionData.sessionToken;
  }

  if (sessionData?.expiresAt) {
    headers["X-Session-Expires-At"] = String(sessionData.expiresAt);
  }

  if (sessionData?.orgId) {
    headers["X-Org-Id"] = String(sessionData.orgId);
  }

  if (sessionData?.userId) {
    headers["X-User-Id"] = String(sessionData.userId);
  }

  if (footprint?.deviceId) {
    headers["X-Device-Id"] = String(footprint.deviceId);
  }

  if (footprint?.footprintHeader) {
    headers["X-Device-Footprint"] = footprint.footprintHeader;
  }

  return {
    ...headers,
    ...requestHeaders,
  };
}

export default {
  getConfiguredHeaders,
  setHeader,
  setHeaders,
  removeHeader,
  clearCustomHeaders,
  buildRequestHeaders,
};
