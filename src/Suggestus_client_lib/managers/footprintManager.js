import globalConfig from "../../config/global_config.js";

const DEVICE_ID_KEY = globalConfig.storageKeys.deviceId;
let fallbackDeviceId = null;

function getOrCreateDeviceId() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      let existing = window.localStorage.getItem(DEVICE_ID_KEY);
      if (!existing) {
        existing =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? `dev_${crypto.randomUUID()}`
            : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem(DEVICE_ID_KEY, existing);
      }
      return existing;
    }
  } catch {
    // Fall back to in-memory device ID when localStorage is blocked.
  }

  if (!fallbackDeviceId) {
    fallbackDeviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
  return fallbackDeviceId;
}

/**
 * Collects device and browser environment details for request auditing and tracking.
 */
export function collectDeviceInfo() {
  const nav = typeof navigator !== "undefined" ? navigator : {};
  const scr = typeof window !== "undefined" && window.screen ? window.screen : {};
  const win = typeof window !== "undefined" ? window : {};

  let timezone = "UTC";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    // Keep UTC fallback.
  }

  return {
    deviceId: getOrCreateDeviceId(),
    userAgent: nav.userAgent || "unknown",
    platform: nav.userAgentData?.platform || nav.platform || "unknown",
    language: nav.language || "en",
    languages: Array.isArray(nav.languages) ? nav.languages : [nav.language || "en"],
    screenResolution:
      scr.width && scr.height ? `${scr.width}x${scr.height}` : "unknown",
    viewportSize:
      win.innerWidth && win.innerHeight
        ? `${win.innerWidth}x${win.innerHeight}`
        : "unknown",
    colorDepth: scr.colorDepth ?? null,
    pixelRatio: win.devicePixelRatio ?? 1,
    timezone,
    timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    hardwareConcurrency: nav.hardwareConcurrency ?? null,
    deviceMemoryGB: nav.deviceMemory ?? null,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    online: typeof nav.onLine === "boolean" ? nav.onLine : true,
    cookieEnabled: typeof nav.cookieEnabled === "boolean" ? nav.cookieEnabled : false,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Gathers device information and prepares both payload and header-ready footprint formats.
 */
export function prepareFootprintPayload() {
  const deviceInfo = collectDeviceInfo();
  const compactSummary = {
    deviceId: deviceInfo.deviceId,
    platform: deviceInfo.platform,
    screen: deviceInfo.screenResolution,
    timezone: deviceInfo.timezone,
    lang: deviceInfo.language,
  };

  return {
    deviceId: deviceInfo.deviceId,
    footprint: deviceInfo,
    footprintHeader: JSON.stringify(compactSummary),
  };
}

export default {
  collectDeviceInfo,
  prepareFootprintPayload,
};
