import { useEffect, useState } from "react";
import globalConfig from "./config/global_config.js";
import { CallApi } from "./suggest-us/callSuggest.js";
import {
  clearSession,
  getSessionData,
  renewSession,
  subscribePipelineSteps,
} from "./Suggestus_client_lib/suggestusClient.js";

const INITIAL_STEPS = [
  {
    step: 1,
    key: "headers",
    title: "Automatic Headers Management",
    description: "Attaches default, process, session, and footprint headers.",
    status: "pending",
    durationMs: null,
    completedAt: null,
    result: null,
  },
  {
    step: 2,
    key: "session",
    title: "SessionStorage & renewSession",
    description: "Renews active login session in sessionStorage and prepares session data.",
    status: "pending",
    durationMs: null,
    completedAt: null,
    result: null,
  },
  {
    step: 3,
    key: "footprint",
    title: "Device Footprint Collection",
    description: "Collects device/browser metadata and prepares footprint payload.",
    status: "pending",
    durationMs: null,
    completedAt: null,
    result: null,
  },
  {
    step: 4,
    key: "axios",
    title: "Axios Request & Process ID Dispatch",
    description: "Sends prepared data and processId via Axios using global_config baseURL.",
    status: "pending",
    durationMs: null,
    completedAt: null,
    result: null,
  },
  {
    step: 5,
    key: "swal",
    title: "SweetAlert2 Response & Error Handler",
    description: "Handles final response or error and displays SweetAlert2 modal.",
    status: "pending",
    durationMs: null,
    completedAt: null,
    result: null,
  },
];

function createUuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `proc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-slate-100 text-slate-600 border-slate-200",
    running: "bg-amber-50 text-amber-700 border-amber-200 animate-pulse",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    error: "bg-rose-50 text-rose-700 border-rose-200",
  };
  const labels = {
    pending: "Pending",
    running: "Running...",
    completed: "Completed",
    error: "Error",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        styles[status] || styles.pending
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

function App() {
  // Minimal API handler inputs: ONLY processId, method, and data
  const [processId, setProcessId] = useState(() => createUuid());
  const [method, setMethod] = useState(globalConfig.defaultMethod || "POST");
  const [dataText, setDataText] = useState(
    JSON.stringify(
      {
        username: "sangram",
        password: "123",
      },
      null,
      2
    )
  );
  const [dataError, setDataError] = useState("");

  const [steps, setSteps] = useState(INITIAL_STEPS);
  const [isRunning, setIsRunning] = useState(false);
  const [finalOutcome, setFinalOutcome] = useState(null);
  const [sessionSnapshot, setSessionSnapshot] = useState(() => getSessionData());
  const [expandedSteps, setExpandedSteps] = useState({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
  });

  useEffect(() => {
    const unsubscribe = subscribePipelineSteps((completedStep) => {
      setSteps((prev) =>
        prev.map((item) => {
          if (item.step === completedStep.step) {
            return {
              ...item,
              status: completedStep.status,
              durationMs: completedStep.durationMs,
              completedAt: completedStep.completedAt,
              result: completedStep.result,
            };
          }
          if (item.step === completedStep.step + 1) {
            return {
              ...item,
              status: "running",
            };
          }
          return item;
        })
      );

      if (completedStep.step === 2 || completedStep.step === 4) {
        setSessionSnapshot(getSessionData());
      }
    });

    return unsubscribe;
  }, []);

  const toggleStepExpand = (stepNumber) => {
    setExpandedSteps((prev) => ({
      ...prev,
      [stepNumber]: !prev[stepNumber],
    }));
  };

  const handleManualRenewSession = () => {
    renewSession();
    setSessionSnapshot(getSessionData());
  };

  const handleClearSession = () => {
    clearSession();
    setSessionSnapshot(getSessionData());
  };

  const handleRunPipeline = async (e) => {
    e.preventDefault();
    setDataError("");

    let parsedData = {};
    try {
      parsedData = dataText.trim() ? JSON.parse(dataText) : {};
    } catch {
      setDataError("Please enter valid JSON for Data.");
      return;
    }

    const activeProcessId = processId.trim() || createUuid();
    setProcessId(activeProcessId);
    setIsRunning(true);
    setFinalOutcome(null);

    setSteps(
      INITIAL_STEPS.map((item) => ({
        ...item,
        status: item.step === 1 ? "running" : "pending",
        durationMs: null,
        completedAt: null,
        result: null,
      }))
    );

    try {
      // Minimal integration call: ONLY processId, method, and data
      const response = await CallApi(activeProcessId, method, parsedData);
      setFinalOutcome(response);
      setSessionSnapshot(getSessionData());
    } catch (err) {
      setFinalOutcome({
        ok: false,
        error: err?.message || "Unexpected error executing central API handler",
      });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Suggestus Central ProcessID &amp; API Handler
            </h1>
            <p className="text-xs text-slate-500">
              Base URL (<code>src/config/global_config.js</code>):{" "}
              <span className="font-mono font-semibold text-indigo-600">
                {globalConfig.internalBaseUrl}
                {globalConfig.defaultEndpoint}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                sessionSnapshot.isAuthenticated
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-slate-100 text-slate-600"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  sessionSnapshot.isAuthenticated ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
              {sessionSnapshot.isAuthenticated
                ? `Session Active (Renewals: ${sessionSnapshot.renewalCount || 1})`
                : "No Session Token (Login Required)"}
            </span>

            <button
              type="button"
              onClick={handleManualRenewSession}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              renewSession()
            </button>

            <button
              type="button"
              onClick={handleClearSession}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Clear Session
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Minimal 3-Input Form (processId, method, data) */}
        <section className="space-y-5 lg:col-span-5">
          <form
            onSubmit={handleRunPipeline}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Call Central Handler
                </h2>
                <p className="text-xs text-slate-500">
                  Caller passes only <code>processId</code>, <code>method</code>, and{" "}
                  <code>data</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProcessId(createUuid())}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
              >
                + New ID
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Process ID
              </label>
              <input
                type="text"
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                placeholder="Enter or generate processId"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-indigo-500 focus:outline-none"
              >
                <option value="POST">POST</option>
                <option value="GET">GET</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Data (JSON)
              </label>
              <textarea
                rows={7}
                value={dataText}
                onChange={(e) => setDataText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
                placeholder='{ "username": "sangram", "password": "123" }'
              />
              {dataError && (
                <p className="mt-1 text-xs font-medium text-rose-600">{dataError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isRunning}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRunning
                ? "Running Central Handler..."
                : "Send (processId, method, data)"}
            </button>

            <div className="rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-indigo-200">
              <div className="mb-1 text-slate-400">Integration Call:</div>
              <code>CallApi(processId, method, data)</code>
            </div>
          </form>

          {/* Shared sessionStorage Snapshot */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Shared sessionStorage (renewSession State)
              </h3>
              <button
                type="button"
                onClick={() => setSessionSnapshot(getSessionData())}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Refresh
              </button>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
              {JSON.stringify(sessionSnapshot, null, 2)}
            </pre>
          </div>
        </section>

        {/* Right Column: Live Step-by-Step Results */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Step-by-Step Pipeline Execution Results
              </h2>
              <p className="text-xs text-slate-500">
                All steps run automatically and render on the UI as each step completes.
              </p>
            </div>

            {finalOutcome && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  finalOutcome.ok
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-rose-100 text-rose-800"
                }`}
              >
                {finalOutcome.ok ? "Pipeline Succeeded" : "Pipeline Failed"}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {steps.map((item) => {
              const isExpanded = expandedSteps[item.step];
              return (
                <div
                  key={item.step}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleStepExpand(item.step)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          item.status === "completed"
                            ? "bg-emerald-600 text-white"
                            : item.status === "error"
                            ? "bg-rose-600 text-white"
                            : item.status === "running"
                            ? "bg-amber-500 text-white"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {item.step}
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-500">{item.description}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      {item.durationMs !== null && (
                        <span className="font-mono text-xs text-slate-500">
                          {item.durationMs}ms
                        </span>
                      )}
                      <StatusBadge status={item.status} />
                      <span className="text-xs text-slate-400">
                        {isExpanded ? "▲" : "▼"}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                      {item.result ? (
                        <>
                          {item.completedAt && (
                            <div className="mb-2 font-mono text-[11px] text-slate-500">
                              Completed at: {item.completedAt}
                            </div>
                          )}
                          <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-emerald-300">
                            {JSON.stringify(item.result, null, 2)}
                          </pre>
                        </>
                      ) : (
                        <p className="text-xs italic text-slate-400">
                          {item.status === "running"
                            ? "Executing step..."
                            : "Waiting for pipeline execution..."}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
