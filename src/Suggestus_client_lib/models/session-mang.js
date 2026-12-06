import globalConfig from "../../config/global_config.js";

const TOKEN_KEY = globalConfig.storageKeys.sessionToken;
const DATA_KEY = globalConfig.storageKeys.sessionData;
const DEFAULT_TTL_MS = globalConfig.sessionTTLMs || 30 * 60 * 1000;

const memoryFallback = {
  token: null,
  data: {},
};

function getSessionStorageSafe() {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Fallback for restricted environments where sessionStorage is inaccessible.
  }
  return null;
}

function readStoredSessionData() {
  const storage = getSessionStorageSafe();
  if (!storage) return { ...memoryFallback.data };

  try {
    const raw = storage.getItem(DATA_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStoredSessionData(data) {
  memoryFallback.data = { ...data };
  const storage = getSessionStorageSafe();
  if (!storage) return;

  try {
    storage.setItem(DATA_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors while preserving in-memory session state.
  }
}

/**
 * Stores the session token in sessionStorage.
 */
export function setSessionToken(token) {
  const normalized = token ? String(token).trim() : "";
  memoryFallback.token = normalized || null;

  const storage = getSessionStorageSafe();
  if (storage) {
    try {
      if (normalized) {
        storage.setItem(TOKEN_KEY, normalized);
      } else {
        storage.removeItem(TOKEN_KEY);
      }
    } catch {
      // Ignore storage access errors.
    }
  }
  return getSessionToken();
}

/**
 * Retrieves the current session token from sessionStorage.
 */
export function getSessionToken() {
  const storage = getSessionStorageSafe();
  if (storage) {
    try {
      const stored = storage.getItem(TOKEN_KEY);
      if (stored) {
        memoryFallback.token = stored;
        return stored;
      }
    } catch {
      // Fall back to in-memory token.
    }
  }
  return memoryFallback.token;
}

/**
 * Checks whether the current stored session has passed its expiration timestamp.
 */
export function isSessionExpired() {
  const metadata = readStoredSessionData();
  if (!metadata.expiresAt) return false;
  return Date.now() > new Date(metadata.expiresAt).getTime();
}

/**
 * Removes the session token and all Suggestus session data from sessionStorage.
 */
export function clearSession() {
  memoryFallback.token = null;
  memoryFallback.data = {};
  const storage = getSessionStorageSafe();
  if (storage) {
    try {
      storage.removeItem(TOKEN_KEY);
      storage.removeItem(DATA_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return getSessionData();
}

/**
 * Merges partial session metadata into sessionStorage.
 */
export function updateSessionData(partial = {}) {
  const current = readStoredSessionData();
  const updated = {
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
  writeStoredSessionData(updated);
  return updated;
}

/**
 * Reads the complete stored session state (token + metadata) shared across components.
 */
export function getSessionData() {
  const token = getSessionToken();
  const metadata = readStoredSessionData();
  const expired = metadata.expiresAt
    ? Date.now() > new Date(metadata.expiresAt).getTime()
    : false;

  return {
    sessionToken: token || null,
    isAuthenticated: Boolean(token) && !expired,
    isExpired: expired,
    ...metadata,
  };
}

export function setOrgId(id) {
  return updateSessionData({ orgId: id });
}

export function setMenuId(id) {
  return updateSessionData({ menuId: id });
}

export function setVisitId(id) {
  return updateSessionData({ visitId: id });
}

export function setPatientId(id) {
  return updateSessionData({ patientId: id });
}

export function setUserId(id) {
  return updateSessionData({ userId: id });
}

export function setRoleId(id) {
  return updateSessionData({ roleId: id });
}

/**
 * Validates and renews an existing authenticated session in sessionStorage,
 * or stores a newly issued token from login/server response.
 * Never generates a session token when the user has not logged in.
 */
export function renewSession({
  sessionToken,
  sessionOverrides = {},
  ttlMs = DEFAULT_TTL_MS,
} = {}) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAt = new Date(now + ttlMs).toISOString();

  const existingToken = getSessionToken();
  const existingData = readStoredSessionData();
  const expired = existingData.expiresAt
    ? now > new Date(existingData.expiresAt).getTime()
    : false;

  const providedToken =
    sessionToken !== undefined && sessionToken !== null
      ? String(sessionToken).trim()
      : "";

  // Case 1: Explicit token provided (e.g., after login response)
  if (providedToken) {
    const isSameActiveToken = Boolean(existingToken && existingToken === providedToken && !expired);
    const activeToken = isSameActiveToken ? existingToken : setSessionToken(providedToken);
    const renewAction = isSameActiveToken
      ? "renewed_existing_session"
      : "stored_login_session_token";

    const nextRenewalCount = isSameActiveToken
      ? (existingData.renewalCount || 0) + 1
      : 1;

    const updatedMetadata = updateSessionData({
      ...sessionOverrides,
      createdAt: isSameActiveToken ? existingData.createdAt || nowIso : nowIso,
      lastRenewedAt: nowIso,
      expiresAt,
      ttlMs,
      renewalCount: nextRenewalCount,
      lastAction: renewAction,
    });

    return {
      renewAction,
      renewed: true,
      wasExpired: expired,
      sessionToken: activeToken,
      createdAt: updatedMetadata.createdAt,
      lastRenewedAt: updatedMetadata.lastRenewedAt,
      expiresAt: updatedMetadata.expiresAt,
      renewalCount: updatedMetadata.renewalCount,
      sessionData: getSessionData(),
    };
  }

  // Case 2: No token in sessionStorage -> cannot generate without login
  if (!existingToken) {
    return {
      renewAction: "no_session_token_login_required",
      renewed: false,
      wasExpired: false,
      sessionToken: null,
      createdAt: null,
      lastRenewedAt: null,
      expiresAt: null,
      renewalCount: 0,
      sessionData: getSessionData(),
    };
  }

  // Case 3: Stored session expired -> clear and require re-login (never auto-generate)
  if (expired) {
    clearSession();
    return {
      renewAction: "session_expired_login_required",
      renewed: false,
      wasExpired: true,
      sessionToken: null,
      createdAt: null,
      lastRenewedAt: null,
      expiresAt: null,
      renewalCount: 0,
      sessionData: getSessionData(),
    };
  }

  // Case 4: Valid session exists -> renew TTL without overwriting the existing token
  const nextRenewalCount = (existingData.renewalCount || 0) + 1;
  const updatedMetadata = updateSessionData({
    ...sessionOverrides,
    createdAt: existingData.createdAt || nowIso,
    lastRenewedAt: nowIso,
    expiresAt,
    ttlMs,
    renewalCount: nextRenewalCount,
    lastAction: "renewed_existing_session",
  });

  return {
    renewAction: "renewed_existing_session",
    renewed: true,
    wasExpired: false,
    sessionToken: existingToken,
    createdAt: updatedMetadata.createdAt,
    lastRenewedAt: updatedMetadata.lastRenewedAt,
    expiresAt: updatedMetadata.expiresAt,
    renewalCount: updatedMetadata.renewalCount,
    sessionData: getSessionData(),
  };
}

/**
 * Stores or refreshes session token when returned by a login/API response.
 */
export function syncSessionFromResponse(responseData, responseHeaders = {}) {
  const headerToken =
    responseHeaders?.["x-session-token"] ||
    (typeof responseHeaders?.authorization === "string" &&
    responseHeaders.authorization.toLowerCase().startsWith("bearer ")
      ? responseHeaders.authorization.slice(7).trim()
      : null);

  const bodyToken =
    responseData && typeof responseData === "object"
      ? responseData.sessionToken ||
        responseData.token ||
        responseData.accessToken ||
        responseData.data?.sessionToken ||
        responseData.data?.token ||
        responseData.data?.accessToken
      : null;

  const returnedToken = bodyToken || headerToken;
  if (returnedToken) {
    return renewSession({ sessionToken: returnedToken });
  }
  return null;
}

/**
 * Ensures any active session is renewed via renewSession() in sessionStorage
 * and prepares normalized session data to send further with API requests.
 * Does not generate a token when unauthenticated.
 */
export function prepareSessionPayload({
  sessionToken,
  sessionOverrides = {},
  ttlMs = DEFAULT_TTL_MS,
} = {}) {
  const renewalResult = renewSession({
    sessionToken,
    sessionOverrides,
    ttlMs,
  });

  const currentData = renewalResult.sessionData;
  const preparedSession = {
    sessionToken: currentData.sessionToken,
    isAuthenticated: currentData.isAuthenticated,
    isExpired: renewalResult.wasExpired || currentData.isExpired,
    createdAt: currentData.createdAt ?? null,
    lastRenewedAt: currentData.lastRenewedAt ?? null,
    expiresAt: currentData.expiresAt ?? null,
    renewalCount: currentData.renewalCount ?? 0,
    orgId: currentData.orgId ?? null,
    userId: currentData.userId ?? null,
    roleId: currentData.roleId ?? null,
    menuId: currentData.menuId ?? null,
    visitId: currentData.visitId ?? null,
    patientId: currentData.patientId ?? null,
    updatedAt: currentData.updatedAt ?? null,
  };

  return {
    renewAction: renewalResult.renewAction,
    renewed: renewalResult.renewed,
    wasExpired: renewalResult.wasExpired,
    renewalCount: renewalResult.renewalCount,
    expiresAt: renewalResult.expiresAt,
    lastRenewedAt: renewalResult.lastRenewedAt,
    storageKey: TOKEN_KEY,
    dataKey: DATA_KEY,
    preparedSession,
  };
}

export default {
  setSessionToken,
  getSessionToken,
  isSessionExpired,
  clearSession,
  updateSessionData,
  getSessionData,
  setOrgId,
  setMenuId,
  setVisitId,
  setPatientId,
  setUserId,
  setRoleId,
  renewSession,
  syncSessionFromResponse,
  prepareSessionPayload,
};
