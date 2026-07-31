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
  const [logs, setLogs] = useState<LogEntry[]>(SAMPLE_LOG_FEED);
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<string>("ALL");
  const [senderFilter, setSenderFilter] = useState<string>("ALL");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isClearing, setIsClearing] = useState(false);
  const [showConfirmClear, setShowConfirmClear] = useState(false);

  // Sync WebSocket messages as SYSTEM logs
  useEffect(() => {
    if (messages && messages.length > 0) {
      const msgLogs: LogEntry[] = messages.map((m, idx) => ({
        id: `msg-${m.id || idx}`,
        timestamp: m.timestamp || new Date().toLocaleTimeString(),
        sender: m.sender === "user" ? "USER" : "FRIDAY",
        level: "INFO",
        text: m.text,
      }));
      // Merge with sample logs
      setLogs((prev) => {
        const unique = [...SAMPLE_LOG_FEED];
        msgLogs.forEach((ml) => {
          if (!unique.some((u) => u.id === ml.id)) {
            unique.push(ml);
          }
        });
        return unique.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      });
    }
  }, [messages]);

  // Periodic Refresh simulation (matches API logs endpoints if running)
  useEffect(() => {
    if (!autoRefresh) return;
    const fetchLogs = async () => {
      try {
        const res = await fetch(logsEndpoint);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setLogs((prev) => {
              const unique = [...prev];
              data.forEach((entry) => {
                if (!unique.some((u) => u.id === entry.id)) {
                  unique.push(entry);
                }
              });
              return unique.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            });
          }
        }
      } catch {
        // Fallback silently if logs REST api offline
      }
    };

    fetchLogs();
    const interval = setInterval(fetchLogs, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, logsEndpoint]);

  const handleClearLogs = async () => {
    setIsClearing(true);
    try {
      await fetch(logsEndpoint, { method: "DELETE" }).catch(() => null);
      setLogs(SAMPLE_LOG_FEED);
      setSelectedLog(null);
      setShowConfirmClear(false);
    } finally {
      setIsClearing(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchesSearch =
        log.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.sender.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.level.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesLevel = levelFilter === "ALL" || log.level === levelFilter;
      const matchesSender = senderFilter === "ALL" || log.sender === senderFilter;

      return matchesSearch && matchesLevel && matchesSender;
    });
  }, [logs, searchQuery, levelFilter, senderFilter]);

  if (!isOpen) return null;

  return (
    <div className={`w-full min-h-full bg-[#f5f5f5] text-[#0c0a09] font-sans p-6 md:p-12 flex flex-col gap-8 ${className}`}>
      {/* Header Section */}
      <div className="border-b border-[#e7e5e4] pb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-[#777169] font-semibold mb-2">
              System Operations // Execution Logs
            </div>
            <h1 className="text-4xl font-serif font-light text-[#0c0a09] tracking-tight">
              Operational Logs
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`text-xs px-4 py-2 border rounded-full font-semibold uppercase tracking-wider transition-all ${
                autoRefresh
                  ? "bg-[#292524] text-white border-transparent"
                  : "bg-white text-[#0c0a09] border-[#e7e5e4] hover:bg-[#f0efed]"
              }`}
            >
              {autoRefresh ? "Auto Refresh" : "Paused"}
            </button>
            <button
              onClick={() => setShowConfirmClear(true)}
              className="text-xs px-4 py-2 bg-white border border-[#e7e5e4] text-[#0c0a09] rounded-full uppercase tracking-wider font-semibold hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-all"
            >
              Clear Logs
            </button>
          </div>
        </div>
      </div>

      {/* Grid: Main Table & Sidebar Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start flex-1">
        {/* Main Logs Table Box */}
        <div className="lg:col-span-2 bg-white border border-[#e7e5e4] rounded-xl shadow-sm overflow-hidden flex flex-col max-h-[70vh]">
          {/* Filtering Bar */}
          <div className="p-4 border-b border-[#e7e5e4] bg-[#fafafa] flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="Filter logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 min-w-[200px] text-xs bg-white border border-[#e7e5e4] rounded-lg p-2.5 text-[#0c0a09] placeholder-[#777169] focus:outline-none focus:border-[#292524] transition-all"
            />
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="text-xs bg-white border border-[#e7e5e4] rounded-lg p-2.5 text-[#0c0a09] focus:outline-none focus:border-[#292524] transition-all"
            >
              <option value="ALL">ALL LEVELS</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
              <option value="EXEC">EXEC</option>
              <option value="DEBUG">DEBUG</option>
            </select>
            <select
              value={senderFilter}
              onChange={(e) => setSenderFilter(e.target.value)}
              className="text-xs bg-white border border-[#e7e5e4] rounded-lg p-2.5 text-[#0c0a09] focus:outline-none focus:border-[#292524] transition-all"
            >
              <option value="ALL">ALL SENDERS</option>
              <option value="SYSTEM">SYSTEM</option>
              <option value="USER">USER</option>
              <option value="FRIDAY">FRIDAY</option>
              <option value="ENGINE">ENGINE</option>
            </select>
          </div>

          {/* Logs List Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#e7e5e4]">
            {filteredLogs.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#777169] uppercase font-semibold">
                No matching operational logs found.
              </div>
            ) : (
              filteredLogs.map((log) => {
                const isSelected = selectedLog?.id === log.id;
                let levelColor = "text-[#777169]";
                if (log.level === "ERROR") levelColor = "text-red-600";
                if (log.level === "WARN") levelColor = "text-amber-600";
                if (log.level === "EXEC") levelColor = "text-cyan-600";

                return (
                  <div
                    key={log.id}
                    onClick={() => setSelectedLog(isSelected ? null : log)}
                    className={`p-3 text-xs flex items-start gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[#fafafa] font-semibold"
                        : "hover:bg-[#f0efed]/55"
                    }`}
                  >
                    <span className="text-[#a8a29e] font-mono shrink-0 select-none">{log.timestamp}</span>
                    <span className={`font-semibold shrink-0 uppercase w-14 ${levelColor}`}>[{log.level}]</span>
                    <span className="text-[#0c0a09] flex-1 break-all line-clamp-2">{log.text}</span>
                    {log.stepDetails && (
                      <span className="text-[10px] bg-[#f0efed] px-2 py-0.5 rounded-full font-bold uppercase shrink-0">
                        Step
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sidebar Inspector Box */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl shadow-sm overflow-hidden flex flex-col max-h-[70vh]">
          {selectedLog ? (
            <div className="flex flex-col h-full divide-y divide-[#e7e5e4]">
              <div className="flex items-center justify-between px-5 py-4 bg-[#fafafa]">
                <span className="text-xs font-semibold text-[#0c0a09] uppercase tracking-wider">
                  Step Details Inspector
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="text-xs text-[#777169] hover:underline uppercase tracking-wider font-semibold"
                >
                  Close
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 font-sans text-xs">
                <div>
                  <span className="text-[#777169] block font-semibold uppercase tracking-wider">Log Entry ID</span>
                  <span className="text-[#0c0a09] font-mono">{selectedLog.id}</span>
                </div>

                <div>
                  <span className="text-[#777169] block font-semibold uppercase tracking-wider">Timestamp</span>
                  <span className="text-[#0c0a09] font-mono">{selectedLog.timestamp}</span>
                </div>

                <div>
                  <span className="text-[#777169] block font-semibold uppercase tracking-wider">Sender & Level</span>
                  <span className="text-[#0c0a09] font-mono">
                    {selectedLog.sender} // {selectedLog.level}
                  </span>
                </div>

                <div>
                  <span className="text-[#777169] block font-semibold uppercase tracking-wider">Log Message</span>
                  <div className="bg-[#fafafa] border border-[#e7e5e4] p-3 text-[#0c0a09] rounded-lg mt-1 font-mono whitespace-pre-wrap leading-relaxed">
                    {selectedLog.text}
                  </div>
                </div>

                {selectedLog.stepDetails ? (
                  <div className="space-y-4 pt-4">
                    <span className="text-[#0c0a09] font-bold block uppercase tracking-wider">
                      Execution Step Metadata
                    </span>

                    {selectedLog.stepDetails.stepId && (
                      <div>
                        <span className="text-[#777169] block font-semibold uppercase tracking-wider">Step Number</span>
                        <span className="text-[#0c0a09] font-mono">#{selectedLog.stepDetails.stepId}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.action && (
                      <div>
                        <span className="text-[#777169] block font-semibold uppercase tracking-wider">Action Identifier</span>
                        <span className="text-[#0c0a09] font-mono">{selectedLog.stepDetails.action}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.status && (
                      <div>
                        <span className="text-[#777169] block font-semibold uppercase tracking-wider">Execution Status</span>
                        <span className="text-[#0c0a09] font-mono">{selectedLog.stepDetails.status}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.durationMs !== undefined && (
                      <div>
                        <span className="text-[#777169] block font-semibold uppercase tracking-wider">Duration</span>
                        <span className="text-[#0c0a09] font-mono">{selectedLog.stepDetails.durationMs} ms</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.tokensUsed !== undefined && (
                      <div>
                        <span className="text-[#777169] block font-semibold uppercase tracking-wider">Tokens Consumed</span>
                        <span className="text-[#0c0a09] font-mono">{selectedLog.stepDetails.tokensUsed}</span>
                      </div>
                    )}

                    {selectedLog.stepDetails.rawPayload && (
                      <div>
                        <span className="text-[#777169] block font-semibold uppercase tracking-wider">Raw Step Payload</span>
                        <pre className="bg-[#fafafa] border border-[#e7e5e4] p-3 text-[#4e4e4e] rounded-lg mt-1 overflow-x-auto text-[11px] font-mono leading-relaxed">
                          {JSON.stringify(selectedLog.stepDetails.rawPayload, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[#a8a29e] font-semibold text-[10px] uppercase">
                    -- No Step Step Metadata Attached --
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-xs text-[#777169] uppercase font-semibold my-auto">
              Select a log entry to inspect full metadata.
            </div>
          )}
        </div>
      </div>

      {/* Confirm Purge Overlay */}
      {showConfirmClear && (
        <div className="absolute inset-0 bg-[#0c0a09]/30 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#e7e5e4] p-6 max-w-md w-full space-y-4 rounded-xl shadow-xl">
            <div className="font-serif text-xl font-light text-[#0c0a09]">
              Confirm Log Purge
            </div>
            <p className="text-sm text-[#4e4e4e] leading-relaxed">
              Are you sure you want to clear all local and backend log histories? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmClear(false)}
                className="px-4 py-2 bg-[#f0efed] hover:bg-[#e7e5e4] text-[#0c0a09] rounded-full text-xs font-semibold uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isClearing}
                onClick={handleClearLogs}
                className="px-5 py-2 bg-[#dc2626] hover:bg-red-700 text-white rounded-full text-xs font-semibold uppercase tracking-wider"
              >
                {isClearing ? "Purging..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LogsView;
