import { callCentralApi } from "../Suggestus_client_lib/suggestusClient.js";

/**
 * Minimal entry point for any component or project:
 * Pass only (processId, method, data) — or (processId, data, method) —
 * and the central handler executes all steps automatically.
 */
export async function CallApi(processId, methodOrData = "POST", dataOrMethod = {}, options) {
  return callCentralApi(processId, methodOrData, dataOrMethod, options);
}

export default CallApi;
