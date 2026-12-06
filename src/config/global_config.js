/**
 * Global application configuration for internal API endpoints, session TTL, and client defaults.
 */
export const INTERNAL_BASE_URL =
  import.meta.env?.VITE_INTERNAL_BASE_URL || "http://localhost:5000/api";

export const globalConfig = {
  internalBaseUrl: INTERNAL_BASE_URL,
  defaultEndpoint: "/process",
  defaultMethod: "POST",
  timeout: 15000,
  appVersion: "1.0.0",
  environment: import.meta.env?.MODE || "development",
  // Sliding session lifetime in milliseconds (30 minutes) used by renewSession()
  sessionTTLMs: 30 * 60 * 1000,
  // Central execution mode: "live" | "mock-success" | "mock-error"
  simulationMode: "live",
  showSwalAlerts: true,
  storageKeys: {
    sessionToken: "suggestus_session_token",
    sessionData: "suggestus_session_data",
    deviceId: "suggestus_device_id",
  },
  defaultHeaders: {
    "Content-Type": "application/json",
    Accept: "application/json",
    "X-Client-Lib": "suggestus_client_lib",
  },
};

export default globalConfig;
