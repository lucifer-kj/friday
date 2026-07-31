"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";

export interface StepDetails {
  stepId?: string | number;
  action?: string;
  status?: "SUCCESS" | "PENDING" | "FAILED" | "SKIPPED";
  durationMs?: number;
  tokensUsed?: number;
  rawPayload?: any;
  errorStack?: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  sender: "USER" | "FRIDAY" | "SYSTEM" | "ENGINE";
  level: "INFO" | "WARN" | "ERROR" | "EXEC" | "DEBUG";
  text: string;
  stepDetails?: StepDetails;
}

export interface LogsViewProps {
  isOpen?: boolean;
  onClose?: () => void;
  messages?: Array<{ id: string; sender: "user" | "friday" | "system"; text: string; timestamp: string }>;
  logsEndpoint?: string;
  className?: string;
}

const SAMPLE_LOG_FEED: LogEntry[] = [
  {
    id: "log-1001",
    timestamp: "13:20:04.102",
    sender: "SYSTEM",
    level: "INFO",
    text: "Friday Socket Gateway initialized on ws://localhost:8000/ws",
    stepDetails: {
      action: "SOCKET_INIT",
      status: "SUCCESS",
      durationMs: 12,
      rawPayload: { endpoint: "/ws", maxPayloadMb: 16 },
    },
  },
  {
    id: "log-1002",
    timestamp: "13:20:15.480",
    sender: "USER",
    level: "INFO",
    text: "Synthesize latest system telemetry logs and check execution steps.",
  },
  {
    id: "log-1003",
    timestamp: "13:20:16.002",
    sender: "ENGINE",
    level: "EXEC",
    text: "Task pipeline spawned. Executing step 1: Query local vector memory store.",
    stepDetails: {
      stepId: 1,
      action: "QUERY_L1_MEMORY",
      status: "SUCCESS",
      durationMs: 145,
      tokensUsed: 380,
      rawPayload: { query: "telemetry logs check", cacheHitRatio: 0.94 },
    },
  },
  {
    id: "log-1004",
    timestamp: "13:20:17.210",
    sender: "ENGINE",
    level: "EXEC",
    text: "Step 2: Synthesize structured telemetry checklist data.",
    stepDetails: {
      stepId: 2,
      action: "LLM_SYNTHESIS",
      status: "SUCCESS",
      durationMs: 820,
      tokensUsed: 1240,
      rawPayload: { model: "gemini-flash-custom", temperature: 0.2 },
    },
  },
  {
    id: "log-1005",
    timestamp: "13:20:18.050",
    sender: "FRIDAY",
    level: "INFO",
    text: "System telemetry synthesis complete. All L1 memory vectors and active background worker threads are operating within nominal thresholds.",
  },
  {
    id: "log-1006",
    timestamp: "13:22:01.330",
    sender: "SYSTEM",
    level: "DEBUG",
    text: "L1 Cache garbage collector sweep executed. Purged 0 expired tokens.",
    stepDetails: {
      action: "GC_SWEEP",
      status: "SUCCESS",
      durationMs: 4,
    },
  },
];

export function LogsView({
  isOpen = true,
  onClose,
  messages,
  logsEndpoint = "/logs",
  className = "",
}: LogsViewProps) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSender, setFilterSender] = useState<string>("ALL");
  const [filterLevel, setFilterLevel] = useState<string>("ALL");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const logListEndRef = useRef<HTMLDivElement>(null);

  // Initialize and merge incoming messages into log list
  useEffect(() => {
    // If external messages provided, convert them to log entries
    const initialLogs: LogEntry[] = [...SAMPLE_LOG_FEED];

    if (messages && messages.length > 0) {
      messages.forEach((msg) => {
        const senderUpper = (msg.sender || "user").toUpperCase() as LogEntry["sender"];
        const existing = initialLogs.find((l) => l.id === msg.id);
        if (!existing) {
          initialLogs.push({
            id: msg.id,
            timestamp: msg.timestamp || new Date().toLocaleTimeString(),
            sender: senderUpper === "FRIDAY" ? "FRIDAY" : "USER",
            level: "INFO",
            text: msg.text,
          });
        }
      });
    }

    setLogs(initialLogs);
  }, [messages]);

  // Fetch GET /logs if endpoint available and autoRefresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;

    const fetchLogs = async () => {
      try {
        const res = await fetch(logsEndpoint, { method: "GET" }).catch(() => null);
        if (res && res.ok) {
          const data = await res.json();
          if (Array.isArray(data.logs)) {
            setLogs(data.logs);
          }
        }
      } catch {}
    };

    fetchLogs();
    const interval = setInterval(fetchLogs, 4000);
    return () => clearInterval(interval);
  }, [logsEndpoint, autoRefresh]);

  // Filtered Logs Calculation
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filterSender !== "ALL" && log.sender !== filterSender) return false;
      if (filterLevel !== "ALL" && log.level !== filterLevel) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const textMatch = log.text.toLowerCase().includes(q);
        const senderMatch = log.sender.toLowerCase().includes(q);
        const actionMatch = log.stepDetails?.action?.toLowerCase().includes(q);
        const stepIdMatch = log.stepDetails?.stepId?.toString().includes(q);
        return textMatch || senderMatch || actionMatch || stepIdMatch;
      }

      return true;
    });
  }, [logs, searchQuery, filterSender, filterLevel]);

  const handleClearLogs = async () => {
    setIsClearing(true);
    try {
      await fetch(logsEndpoint, { method: "DELETE" }).catch(() => null);
    } catch {}

    setLogs([]);
    setSelectedLog(null);
    setIsClearing(false);
    setShowConfirmClear(false);
  };

  const handleExportLogs = () => {
    const dataStr = JSON.stringify(logs, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `friday_logs_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isOpen === false) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 font-mono text-xs text-zinc-200 select-none ${className}`}
    >
      <div className="w-full max-w-6xl h-[92vh] flex flex-col bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden relative">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-zinc-900/90 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <span className="text-zinc-500 font-bold">&gt;&gt;</span>
            <span className="font-bold tracking-widest text-zinc-100 uppercase">
              CHAT & EXECUTION LOG HISTORY // GET /logs
            </span>
            <span className="text-zinc-500 font-mono">[{filteredLogs.length} ENTRIES]</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefresh((prev) => !prev)}
              className={`px-3 py-1 border transition-colors uppercase font-mono ${
                autoRefresh
                  ? "bg-zinc-100 text-zinc-950 font-bold border-zinc-100"
                  : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-700"
              }`}
            >
              {autoRefresh ? "[AUTO-REFRESH: ON]" : "[AUTO-REFRESH: OFF]"}
            </button>

            <button
              type="button"
              onClick={handleExportLogs}
              className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 transition-colors uppercase font-mono"
            >
              [EXPORT LOGS]
            </button>

            <button
              type="button"
              onClick={() => setShowConfirmClear(true)}
              className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 transition-colors uppercase font-mono"
            >
              [CLEAR LOGS]
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 transition-colors uppercase font-mono"
              >
                [CLOSE]
              </button>
            )}
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 px-4 py-3 bg-zinc-900/40 border-b border-zinc-800 items-center">
          <div className="sm:col-span-6 flex items-center bg-zinc-900 border border-zinc-800 px-3 py-1.5">
            <span className="text-zinc-500 font-mono mr-2">&gt;</span>
            <input
              type="text"
              placeholder="SEARCH LOG TEXT, SENDER, OR STEP ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-zinc-100 placeholder-zinc-600 focus:outline-none font-mono"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-zinc-500 hover:text-zinc-200 font-mono ml-2"
              >
                [x]
              </button>
            )}
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <label className="text-zinc-500 uppercase whitespace-nowrap">SENDER:</label>
            <select
              value={filterSender}
              onChange={(e) => setFilterSender(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 px-2 py-1 text-zinc-200 focus:outline-none font-mono uppercase"
            >
              <option value="ALL">ALL SENDERS</option>
              <option value="USER">USER</option>
              <option value="FRIDAY">FRIDAY</option>
              <option value="SYSTEM">SYSTEM</option>
              <option value="ENGINE">ENGINE</option>
            </select>
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <label className="text-zinc-500 uppercase whitespace-nowrap">LEVEL:</label>
            <select
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 px-2 py-1 text-zinc-200 focus:outline-none font-mono uppercase"
            >
              <option value="ALL">ALL LEVELS</option>
              <option value="INFO">INFO</option>
              <option value="EXEC">EXEC</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
              <option value="DEBUG">DEBUG</option>
            </select>
          </div>
        </div>

        {/* Main Content Area: Split View with Log List & Step Details Inspector */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left / Main Column: Log List */}
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-900/80">
            {filteredLogs.length === 0 ? (
              <div className="p-12 text-center text-zinc-600 font-mono">
                -- NO MATCHING LOG ENTRIES FOUND --
              </div>
            ) : (
              filteredLogs.map((log) => {
                const isSelected = selectedLog?.id === log.id;
                const hasDetails = Boolean(log.stepDetails);

                return (
                  <div
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className={`p-3 transition-colors cursor-pointer font-mono hover:bg-zinc-900/60 ${
                      isSelected ? "bg-zinc-900 border-l-2 border-zinc-100" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-zinc-500 select-none">{log.timestamp}</span>

                        {/* Sender Label */}
                        <span className="font-bold text-zinc-300 tracking-wider">
                          [{log.sender}]
                        </span>

                        {/* Level Tag */}
                        <span className="text-zinc-400 font-mono">
                          [{log.level}]
                        </span>

                        {hasDetails && (
                          <span className="text-zinc-500 font-mono">
                            [STEP #{log.stepDetails?.stepId || "EXEC"}]
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLog(log);
                        }}
                        className="text-zinc-500 hover:text-zinc-200 text-xs font-mono uppercase"
                      >
                        [DETAILS]
                      </button>
                    </div>

                    <div className="mt-1 text-zinc-200 leading-relaxed font-mono whitespace-pre-wrap break-words">
                      {log.text}
                    </div>

                    {log.stepDetails && (
                      <div className="mt-2 text-zinc-500 font-mono text-[11px] bg-zinc-900/40 p-2 border border-zinc-800/60 flex items-center justify-between">
                        <span>
                          ACTION: {log.stepDetails.action || "TASK_EXEC"} // STATUS: {log.stepDetails.status || "COMPLETED"}
                        </span>
                        <span>
                          {log.stepDetails.durationMs ? `${log.stepDetails.durationMs}ms` : ""}
                          {log.stepDetails.tokensUsed ? ` | ${log.stepDetails.tokensUsed} tokens` : ""}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={logListEndRef} />
          </div>

          {/* Right Column: Step Details Inspector Panel (if selected) */}
          {selectedLog && (
            <div className="w-96 border-l border-zinc-800 bg-zinc-950 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 bg-zinc-900/80 border-b border-zinc-800">
                <span className="font-bold text-zinc-200 uppercase">
                  STEP DETAILS INSPECTOR
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="text-zinc-400 hover:text-zinc-100 font-mono"
                >
                  [CLOSE]
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
                <div>
                  <span className="text-zinc-500 block uppercase">LOG ENTRY ID</span>
                  <span className="text-zinc-200">{selectedLog.id}</span>
                </div>

                <div>
                  <span className="text-zinc-500 block uppercase">TIMESTAMP</span>
                  <span className="text-zinc-200">{selectedLog.timestamp}</span>
                </div>

                <div>
                  <span className="text-zinc-500 block uppercase">SENDER & LEVEL</span>
                  <span className="text-zinc-200">
                    {selectedLog.sender} // {selectedLog.level}
                  </span>
                </div>

                <div>
                  <span className="text-zinc-500 block uppercase">LOG MESSAGE</span>
                  <div className="bg-zinc-900 border border-zinc-800 p-2 text-zinc-100 mt-1 whitespace-pre-wrap">
                    {selectedLog.text}
                  </div>
                </div>

                {selectedLog.stepDetails ? (
                  <div className="space-y-3 border-t border-zinc-800 pt-3">
                    <span className="text-zinc-400 font-bold block uppercase">
                      EXECUTION STEP METADATA
                    </span>

                    {selectedLog.stepDetails.stepId && (
                      <div>
                        <span className="text-zinc-500 block uppercase">STEP NUMBER</span>
                        <span className="text-zinc-200">#{selectedLog.stepDetails.stepId}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.action && (
                      <div>
                        <span className="text-zinc-500 block uppercase">ACTION IDENTIFIER</span>
                        <span className="text-zinc-200">{selectedLog.stepDetails.action}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.status && (
                      <div>
                        <span className="text-zinc-500 block uppercase">EXECUTION STATUS</span>
                        <span className="text-zinc-200">{selectedLog.stepDetails.status}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.durationMs !== undefined && (
                      <div>
                        <span className="text-zinc-500 block uppercase">DURATION</span>
                        <span className="text-zinc-200">{selectedLog.stepDetails.durationMs} ms</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.tokensUsed !== undefined && (
                      <div>
                        <span className="text-zinc-500 block uppercase">TOKENS CONSUMED</span>
                        <span className="text-zinc-200">{selectedLog.stepDetails.tokensUsed}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.rawPayload && (
                      <div>
                        <span className="text-zinc-500 block uppercase">RAW STEP PAYLOAD</span>
                        <pre className="bg-zinc-900 border border-zinc-800 p-2 text-zinc-300 mt-1 overflow-x-auto text-[11px]">
                          {JSON.stringify(selectedLog.stepDetails.rawPayload, null, 2)}
                        </pre>
                      </div>
                    )}

                    {selectedLog.stepDetails.errorStack && (
                      <div>
                        <span className="text-zinc-500 block uppercase">STACK TRACE</span>
                        <pre className="bg-zinc-900 border border-zinc-800 p-2 text-zinc-400 mt-1 overflow-x-auto text-[11px]">
                          {selectedLog.stepDetails.errorStack}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border-t border-zinc-800 pt-3 text-zinc-500">
                    -- NO STEP STEP METADATA ATTACHED TO THIS ENTRY --
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Clear Logs Confirmation Modal Overlay */}
        {showConfirmClear && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
            <div className="bg-zinc-950 border border-zinc-800 p-6 max-w-md w-full space-y-4 font-mono text-xs">
              <div className="font-bold text-zinc-100 uppercase text-sm">
                CONFIRM LOG PURGE
              </div>
              <p className="text-zinc-400 leading-relaxed">
                ARE YOU SURE YOU WANT TO CLEAR ALL LOCAL AND BACKEND LOG HISTORIES? THIS ACTION CANNOT BE UNDONE.
              </p>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmClear(false)}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 uppercase"
                >
                  [CANCEL]
                </button>
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={handleClearLogs}
                  className="px-4 py-2 bg-zinc-100 hover:bg-white text-zinc-950 font-bold border border-zinc-200 uppercase"
                >
                  {isClearing ? "[PURGING...]" : "[CONFIRM CLEAR]"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer Info Bar */}
        <div className="flex items-center justify-between px-4 py-2 bg-zinc-900/90 border-t border-zinc-800 text-[11px] text-zinc-500 font-mono">
          <span>ENDPOINT: {logsEndpoint}</span>
          <span>STATUS: {autoRefresh ? "POLLING ACTIVE (4s)" : "MANUAL REFRESH"}</span>
        </div>
      </div>
    </div>
  );
}

export default LogsView;
