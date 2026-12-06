import Swal from "sweetalert2";

/**
 * Formats and displays API success responses via SweetAlert2 (swal).
 */
export async function handleSuccessResponse(
  response,
  { processId, showSwal = true, title = "API Request Successful" } = {}
) {
  const normalized = {
    ok: true,
    status: response?.status ?? 200,
    statusText: response?.statusText || "OK",
    processId: processId || response?.data?.processId || null,
    data: response?.data ?? response ?? null,
    headers: response?.headers ?? {},
    durationMs: response?.durationMs ?? null,
    handledAt: new Date().toISOString(),
    swalShown: false,
  };

  if (showSwal) {
    const message =
      normalized.data?.message ||
      `Process ${normalized.processId || "N/A"} completed with status ${normalized.status}.`;

    await Swal.fire({
      icon: "success",
      title,
      text: message,
      footer: normalized.processId
        ? `Process ID: ${normalized.processId}`
        : undefined,
      confirmButtonText: "OK",
      confirmButtonColor: "#059669",
    });
    normalized.swalShown = true;
  }

  return normalized;
}

/**
 * Extracts readable error information and displays an error modal via SweetAlert2 (swal).
 */
export async function handleErrorResponse(
  error,
  { processId, showSwal = true, title = "API Request Failed" } = {}
) {
  const status = error?.response?.status ?? error?.status ?? 0;
  const responseData = error?.response?.data ?? null;
  const code = error?.code || (status ? `HTTP_${status}` : "NETWORK_ERROR");

  let message =
    responseData?.message ||
    responseData?.error ||
    error?.message ||
    "An unexpected error occurred while processing the API request.";

  if (code === "ERR_NETWORK") {
    message = `Unable to reach API server (${error?.config?.baseURL || "configured baseURL"}).`;
  }

  const normalized = {
    ok: false,
    status,
    code,
    message,
    processId: processId || error?.config?.headers?.["X-Process-Id"] || null,
    details: responseData || {
      url: error?.config?.url || null,
      baseURL: error?.config?.baseURL || null,
      method: error?.config?.method || null,
    },
    durationMs: error?.durationMs ?? null,
    handledAt: new Date().toISOString(),
    swalShown: false,
  };

  if (showSwal) {
    await Swal.fire({
      icon: "error",
      title: `${title} (${code})`,
      text: normalized.message,
      footer: normalized.processId
        ? `Process ID: ${normalized.processId}`
        : undefined,
      confirmButtonText: "Dismiss",
      confirmButtonColor: "#dc2626",
    });
    normalized.swalShown = true;
  }

  return normalized;
}

export default {
  handleSuccessResponse,
  handleErrorResponse,
};
