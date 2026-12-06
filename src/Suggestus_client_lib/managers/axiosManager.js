import axios from "axios";
import globalConfig from "../../config/global_config.js";
import { buildRequestHeaders } from "./headerManager.js";
import { prepareSessionPayload } from "../models/session-mang.js";
import { prepareFootprintPayload } from "./footprintManager.js";

/**
 * Shared Axios instance configured with internalBaseUrl from config/global_config.js.
 */
export const axiosInstance = axios.create({
  baseURL: globalConfig.internalBaseUrl,
  timeout: globalConfig.timeout,
  headers: {
    ...globalConfig.defaultHeaders,
  },
});

axiosInstance.interceptors.request.use(
  (config) => {
    config.metadata = { startTime: Date.now() };

    if (!config._skipAutoEnrich) {
      const sessionBundle = prepareSessionPayload();
      const footprintBundle = prepareFootprintPayload();
      const autoHeaders = buildRequestHeaders({
        processId: config.headers?.["X-Process-Id"] || config.data?.processId,
        sessionData: sessionBundle.preparedSession,
        footprint: footprintBundle,
        requestHeaders: config.headers,
      });
      config.headers = autoHeaders;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

axiosInstance.interceptors.response.use(
  (response) => {
    const startTime = response.config?.metadata?.startTime;
    response.durationMs = startTime ? Date.now() - startTime : null;
    return response;
  },
  (error) => {
    const startTime = error.config?.metadata?.startTime;
    error.durationMs = startTime ? Date.now() - startTime : null;
    return Promise.reject(error);
  }
);

function createSimulatedAdapter(mode) {
  return async (config) => {
    await new Promise((resolve) => setTimeout(resolve, 180));
    const parsedBody =
      typeof config.data === "string" ? JSON.parse(config.data) : config.data;

    if (mode === "mock-error") {
      const errorResponse = {
        data: {
          success: false,
          code: "PROCESS_REJECTED",
          message: "Simulated API error from internal server.",
          processId: parsedBody?.processId || config.headers?.["X-Process-Id"] || null,
          timestamp: new Date().toISOString(),
        },
        status: 500,
        statusText: "Internal Server Error",
        headers: { "content-type": "application/json" },
        config,
      };
      const err = new axios.AxiosError(
        "Request failed with status code 500",
        "ERR_BAD_RESPONSE",
        config,
        null,
        errorResponse
      );
      return Promise.reject(err);
    }

    const processId =
      parsedBody?.processId || config.headers?.["X-Process-Id"] || null;

    return {
      data: {
        success: true,
        message: "Processed successfully via Suggestus Central API Handler.",
        processId,
        receivedEndpoint: `${config.baseURL || ""}${config.url || ""}`,
        method: (config.method || "POST").toUpperCase(),
        echo: {
          headers: config.headers,
          payload: parsedBody ?? config.params ?? null,
        },
        processedAt: new Date().toISOString(),
      },
      status: 200,
      statusText: "OK",
      headers: {
        "content-type": "application/json",
        "x-process-id": processId || "",
      },
      config,
    };
  };
}

/**
 * Executes an Axios HTTP request carrying processId, prepared headers,
 * prepared session data, and prepared device footprint.
 */
export async function executeAxiosRequest({
  processId,
  baseUrl = globalConfig.internalBaseUrl,
  endpoint = globalConfig.defaultEndpoint,
  method = "POST",
  data = {},
  params = undefined,
  headers = {},
  preparedSession = {},
  preparedFootprint = {},
  simulationMode = "live",
} = {}) {
  const normalizedMethod = String(method || "POST").toUpperCase();
  const requestBody = {
    processId,
    data,
    session: preparedSession,
    footprint: preparedFootprint,
    requestedAt: new Date().toISOString(),
  };

  const requestConfig = {
    baseURL: baseUrl,
    url: endpoint,
    method: normalizedMethod,
    headers,
    _skipAutoEnrich: true,
    ...(normalizedMethod === "GET" || normalizedMethod === "DELETE"
      ? {
          params: {
            processId,
            ...(params || {}),
            ...(data && typeof data === "object" ? data : {}),
          },
        }
      : {
          data: requestBody,
          ...(params ? { params } : {}),
        }),
  };

  if (simulationMode === "mock-success" || simulationMode === "mock-error") {
    requestConfig.adapter = createSimulatedAdapter(simulationMode);
  }

  const requestSnapshot = {
    baseURL: requestConfig.baseURL,
    url: requestConfig.url,
    fullUrl: `${String(requestConfig.baseURL || "").replace(/\/$/, "")}${requestConfig.url}`,
    method: requestConfig.method,
    simulationMode,
    headers: requestConfig.headers,
    payload: requestConfig.data || requestConfig.params,
  };

  try {
    const response = await axiosInstance.request(requestConfig);
    return {
      ok: true,
      requestSnapshot,
      response,
    };
  } catch (error) {
    return {
      ok: false,
      requestSnapshot,
      error,
    };
  }
}

export default {
  axiosInstance,
  executeAxiosRequest,
};
