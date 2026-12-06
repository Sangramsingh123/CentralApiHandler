import globalConfig from "../config/global_config.js";
import {
  getConfiguredHeaders,
  setHeader,
  setHeaders,
  removeHeader,
  clearCustomHeaders,
  buildRequestHeaders,
} from "./managers/headerManager.js";
import {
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
} from "./models/session-mang.js";
import {
  collectDeviceInfo,
  prepareFootprintPayload,
} from "./managers/footprintManager.js";
import { axiosInstance, executeAxiosRequest } from "./managers/axiosManager.js";
import {
  handleSuccessResponse,
  handleErrorResponse,
} from "./managers/responseHandler.js";

let clientRuntimeConfig = {
  baseUrl: globalConfig.internalBaseUrl,
  endpoint: globalConfig.defaultEndpoint,
  defaultMethod: globalConfig.defaultMethod || "POST",
  appVersion: globalConfig.appVersion,
  simulationMode: globalConfig.simulationMode || "live",
  showSwal: globalConfig.showSwalAlerts ?? true,
  initialized: false,
};

const stepListeners = new Set();

/**
 * Subscribe to live step-by-step execution events without changing caller signatures.
 */
export function subscribePipelineSteps(listener) {
  if (typeof listener !== "function") return () => { };
  stepListeners.add(listener);
  return () => {
    stepListeners.delete(listener);
  };
}

function emitStep(onStepComplete, payload) {
  if (typeof onStepComplete === "function") {
    onStepComplete(payload);
  }
  stepListeners.forEach((listener) => {
    try {
      listener(payload);
    } catch {
      // Prevent UI listener errors from interrupting API execution.
    }
  });
}

function normalizeCentralArgs(arg1, arg2, arg3, arg4) {
  // Object signature: callCentralApi({ processId, method, data, ... })
  if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1)) {
    return arg1;
  }

  // (processId, method, data, options)
  if (typeof arg2 === "string") {
    return {
      ...(arg4 && typeof arg4 === "object" ? arg4 : {}),
      processId: arg1,
      method: arg2,
      data: arg3 ?? {},
    };
  }

  // (processId, data, method, options)
  if (typeof arg3 === "string") {
    return {
      ...(arg4 && typeof arg4 === "object" ? arg4 : {}),
      processId: arg1,
      method: arg3,
      data: arg2 ?? {},
    };
  }

  // (processId, data, options)
  return {
    ...(arg3 && typeof arg3 === "object" ? arg3 : {}),
    processId: arg1,
    method: arg3?.method || clientRuntimeConfig.defaultMethod,
    data: arg2 ?? {},
  };
}

/**
 * Initializes the Suggestus client library with global or custom configuration.
 */
export async function initializeSuggestus(config = {}) {
  clientRuntimeConfig = {
    ...clientRuntimeConfig,
    ...config,
    baseUrl: config.baseUrl || config.internalBaseUrl || globalConfig.internalBaseUrl,
    endpoint: config.endpoint || globalConfig.defaultEndpoint,
    defaultMethod: config.defaultMethod || globalConfig.defaultMethod || "POST",
    simulationMode: config.simulationMode || globalConfig.simulationMode || "live",
    initialized: true,
  };

  if (config.headers) {
    setHeaders(config.headers);
  }

  return {
    initialized: true,
    config: { ...clientRuntimeConfig },
    headers: getConfiguredHeaders(),
    session: getSessionData(),
    footprint: collectDeviceInfo(),
  };
}

/**
 * Central ProcessID / API Handler.
 * Callers only need to pass (processId, method, data) — all steps run automatically:
 * 1. Automatic Headers Management
 * 2. SessionStorage & renewSession() Management
 * 3. Device Footprint Collection
 * 4. Axios Request Execution with Process ID & Prepared Data
 * 5. Response & Error Handling via SweetAlert2 (swal)
 */
export async function callCentralApi(arg1, arg2, arg3, arg4) {
  const {
    processId,
    method = clientRuntimeConfig.defaultMethod,
    data = {},
    endpoint = clientRuntimeConfig.endpoint,
    baseUrl = clientRuntimeConfig.baseUrl,
    customHeaders = {},
    sessionToken,
    sessionOverrides = {},
    showSwal = clientRuntimeConfig.showSwal,
    simulationMode = clientRuntimeConfig.simulationMode,
    params = undefined,
    onStepComplete,
  } = normalizeCentralArgs(arg1, arg2, arg3, arg4);

  const resolvedProcessId =
    processId ||
    (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `proc_${Date.now()}`);
  const resolvedMethod = String(method || "POST").toUpperCase();

  const steps = [];

  // STEP 1: Manage Headers (automatic headers added to every request)
  const step1Start = Date.now();
  if (customHeaders && Object.keys(customHeaders).length > 0) {
    setHeaders(customHeaders);
  }
  const baseAutoHeaders = buildRequestHeaders({
    processId: resolvedProcessId,
    requestHeaders: customHeaders,
  });
  const step1Result = {
    step: 1,
    key: "headers",
    title: "Automatic Headers Management",
    status: "completed",
    durationMs: Date.now() - step1Start,
    completedAt: new Date().toISOString(),
    processId: resolvedProcessId,
    method: resolvedMethod,
    result: {
      configuredHeaders: getConfiguredHeaders(),
      preparedBaseHeaders: baseAutoHeaders,
    },
  };
  steps.push(step1Result);
  emitStep(onStepComplete, step1Result);

  // STEP 2: Manage SessionStorage & renewSession (store/renew token & prepare session data)
  const step2Start = Date.now();
  const sessionBundle = prepareSessionPayload({
    sessionToken,
    sessionOverrides,
  });

  const step2Result = {
    step: 2,
    key: "session",
    title: "SessionStorage & renewSession",
    status: "completed",
    durationMs: Date.now() - step2Start,
    completedAt: new Date().toISOString(),
    processId: resolvedProcessId,
    method: resolvedMethod,
    result: sessionBundle,
  };
  steps.push(step2Result);
  emitStep(onStepComplete, step2Result);

  // STEP 3: Manage Footprint (collect device info & prepare to send further)
  const step3Start = Date.now();
  const footprintBundle = prepareFootprintPayload();
  const step3Result = {
    step: 3,
    key: "footprint",
    title: "Device Footprint Collection",
    status: "completed",
    durationMs: Date.now() - step3Start,
    completedAt: new Date().toISOString(),
    processId: resolvedProcessId,
    method: resolvedMethod,
    result: footprintBundle,
  };
  steps.push(step3Result);
  emitStep(onStepComplete, step3Result);

  // STEP 4: Manage Axios (combine all prepared data, final headers & processId and dispatch)
  const step4Start = Date.now();
  const finalHeaders = buildRequestHeaders({
    processId: resolvedProcessId,
    sessionData: sessionBundle.preparedSession,
    footprint: footprintBundle,
    requestHeaders: customHeaders,
  });

  const axiosOutcome = await executeAxiosRequest({
    processId: resolvedProcessId,
    baseUrl,
    endpoint,
    method: resolvedMethod,
    data,
    params,
    headers: finalHeaders,
    preparedSession: sessionBundle.preparedSession,
    preparedFootprint: footprintBundle.footprint,
    simulationMode,
  });

  if (axiosOutcome.ok) {
    syncSessionFromResponse(
      axiosOutcome.response?.data,
      axiosOutcome.response?.headers
    );
  }

  const step4Result = {
    step: 4,
    key: "axios",
    title: "Axios Request & Process ID Dispatch",
    status: axiosOutcome.ok ? "completed" : "error",
    durationMs: Date.now() - step4Start,
    completedAt: new Date().toISOString(),
    processId: resolvedProcessId,
    method: resolvedMethod,
    result: axiosOutcome.ok
      ? {
        request: axiosOutcome.requestSnapshot,
        responseStatus: axiosOutcome.response.status,
        responseHeaders: axiosOutcome.response.headers,
        responseData: axiosOutcome.response.data,
        networkDurationMs: axiosOutcome.response.durationMs,
      }
      : {
        request: axiosOutcome.requestSnapshot,
        errorCode: axiosOutcome.error?.code || "AXIOS_ERROR",
        errorStatus: axiosOutcome.error?.response?.status ?? 0,
        errorMessage: axiosOutcome.error?.message,
        errorResponseData: axiosOutcome.error?.response?.data ?? null,
        networkDurationMs: axiosOutcome.error?.durationMs ?? null,
      },
  };
  steps.push(step4Result);
  emitStep(onStepComplete, step4Result);

  // STEP 5: Manage Error & Response using SweetAlert2 (swal)
  const step5Start = Date.now();
  const finalOutcome = axiosOutcome.ok
    ? await handleSuccessResponse(axiosOutcome.response, {
      processId: resolvedProcessId,
      showSwal,
    })
    : await handleErrorResponse(axiosOutcome.error, {
      processId: resolvedProcessId,
      showSwal,
    });

  const step5Result = {
    step: 5,
    key: "swal",
    title: "SweetAlert2 Response & Error Handler",
    status: finalOutcome.ok ? "completed" : "error",
    durationMs: Date.now() - step5Start,
    completedAt: new Date().toISOString(),
    processId: resolvedProcessId,
    method: resolvedMethod,
    result: finalOutcome,
  };
  steps.push(step5Result);
  emitStep(onStepComplete, step5Result);

  return {
    ok: finalOutcome.ok,
    processId: resolvedProcessId,
    method: resolvedMethod,
    baseUrl,
    endpoint,
    steps,
    finalResult: finalOutcome,
  };
}

/**
 * Compatibility wrapper for suggestApi.js calls.
 */
export async function callSuggestusAPI(
  process_id,
  request_array,
  application_ver,
  otherdata = "",
  userdata = "",
  metadata = "",
  tab_id,
  showToastFlag = true,
  callBackInt
) {
  if (application_ver) {
    setHeader("X-App-Version", application_ver);
  }
  if (tab_id) {
    setHeader("X-Tab-Id", tab_id);
  }

  return callCentralApi({
    processId: process_id,
    method: clientRuntimeConfig.defaultMethod,
    data: {
      request_array,
      otherdata,
      userdata,
      metadata,
      tab_id,
    },
    showSwal: Boolean(showToastFlag),
    onStepComplete: typeof callBackInt === "function" ? callBackInt : undefined,
  });
}

export {
  setMenuId,
  setVisitId,
  setPatientId,
  setUserId,
  setRoleId,
  setOrgId,
  setSessionToken,
  getSessionToken,
  isSessionExpired,
  clearSession,
  updateSessionData,
  getSessionData,
  renewSession,
  syncSessionFromResponse,
  prepareSessionPayload,
  getConfiguredHeaders,
  setHeader,
  setHeaders,
  removeHeader,
  clearCustomHeaders,
  buildRequestHeaders,
  collectDeviceInfo,
  prepareFootprintPayload,
  axiosInstance,
  executeAxiosRequest,
  handleSuccessResponse,
  handleErrorResponse,
};

export default {
  initializeSuggestus,
  callCentralApi,
  callSuggestusAPI,
  subscribePipelineSteps,
  renewSession,
  setMenuId,
  setVisitId,
  setPatientId,
  setUserId,
  setRoleId,
  setOrgId,
};
