"use client";

import React, { useEffect, useState } from "react";
import { X, Calendar, CheckSquare, Clock, ShieldAlert, Trash2, Ban, RefreshCw } from "lucide-react";

export interface CronJobData {
  id: number;
  name: string;
  schedule: string;
  tool_name: string;
  enabled: boolean;
  last_run: string | null;
  next_run: string | null;
  run_count: number;
}

export interface TaskData {
  id: number;
  title: string;
  status: string;
  priority: number;
  due_date?: string;
  created_at: string;
  plan_json?: string;
  checklist_json?: string;
}

export interface TaskCronVisibilityPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeTask?: any;
}

export function TaskCronVisibilityPanel({ isOpen, onClose, activeTask }: TaskCronVisibilityPanelProps) {
  const [tasks, setTasks] = useState<TaskData[]>([]);
  const [cronJobs, setCronJobs] = useState<CronJobData[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [tasksRes, cronRes] = await Promise.all([
        fetch("/tasks"),
        fetch("/cron")
      ]);

      if (tasksRes.ok) {
        const data = await tasksRes.json();
        setTasks(data.tasks || []);
      }

      if (cronRes.ok) {
        const cronData = await cronRes.json();
        setCronJobs(cronData || []);
      }
    } catch (err) {
      console.warn("Failed to fetch task/cron data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchData();
    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, [isOpen]);

  const handleCancelTask = async (taskId: number) => {
    try {
      const res = await fetch(`/tasks/${taskId}/cancel`, { method: "POST" });
      if (res.ok) {
        setActionMessage(`Task #${taskId} cancelled.`);
        fetchData();
      }
    } catch (err) {
      console.error("Failed to cancel task:", err);
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    try {
      const res = await fetch(`/tasks/${taskId}`, { method: "DELETE" });
      if (res.ok) {
        setActionMessage(`Task #${taskId} deleted.`);
        fetchData();
      }
    } catch (err) {
      console.error("Failed to delete task:", err);
    }
  };

  const handleClearAllLogs = async () => {
    try {
      const res = await fetch("/tasks", { method: "DELETE" });
      if (res.ok) {
        const data = await res.json();
        setActionMessage(`Cleared ${data.count} task logs.`);
        fetchData();
      }
    } catch (err) {
      console.error("Failed to clear tasks:", err);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] transition-opacity" 
        onClick={onClose} 
      />

      {/* Slide-out Panel */}
      <div className="fixed top-0 right-0 bottom-0 w-full max-w-lg bg-[#09090b]/95 border-l border-zinc-800/90 shadow-2xl z-[70] flex flex-col font-sans text-zinc-100 animate-in fade-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-800/80 bg-zinc-950/40">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-mono font-bold tracking-wide text-zinc-100">Tasks & Cron Schedule</h2>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {actionMessage && (
            <div className="p-2.5 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-xs font-mono rounded-xl flex items-center justify-between">
              <span>{actionMessage}</span>
              <button onClick={() => setActionMessage(null)} className="text-emerald-400 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Live Task Banner if present */}
          {activeTask && (
            <div className="p-4 bg-amber-950/30 border border-amber-500/40 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 animate-spin" /> Live Ongoing Task #{activeTask.taskId}
                </span>
                <button
                  onClick={() => handleCancelTask(activeTask.taskId)}
                  className="px-2.5 py-1 rounded-lg bg-red-950/80 border border-red-500/60 text-red-400 hover:bg-red-900 text-xs font-mono font-semibold transition-all flex items-center gap-1"
                >
                  <Ban className="w-3 h-3" /> Cancel Ongoing Task
                </button>
              </div>
              <p className="text-sm font-semibold text-zinc-200">{activeTask.title}</p>
              <div className="space-y-1 pt-1">
                {activeTask.steps?.map((step: any) => (
                  <div key={step.step_id} className="flex items-center justify-between text-xs font-mono text-zinc-400">
                    <span>• Step {step.step_id}: {step.title}</span>
                    <span className={`text-[10px] ${
                      step.status === "completed" ? "text-emerald-400" :
                      step.status === "in_progress" ? "text-amber-400" : "text-zinc-500"
                    }`}>{step.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Tasks List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <CheckSquare className="w-3.5 h-3.5 text-cyan-400" /> Tasks Database ({tasks.length})
              </h3>
              {tasks.length > 0 && (
                <button
                  onClick={handleClearAllLogs}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 hover:border-red-900 text-xs font-mono transition-all flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3 text-red-400" /> Clear Task Logs
                </button>
              )}
            </div>

            {tasks.length === 0 ? (
              <div className="p-4 rounded-xl bg-zinc-900/50 border border-zinc-800 text-xs font-mono text-zinc-500 text-center">
                No pending or background tasks in SQLite database.
              </div>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="p-3.5 bg-zinc-900/80 border border-zinc-800 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-zinc-200">#{task.id} — {task.title}</span>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                        task.status === "completed" ? "bg-emerald-950/60 text-emerald-400 border-emerald-800" :
                        task.status === "cancelled" ? "bg-red-950/60 text-red-400 border-red-800" :
                        "bg-zinc-800 text-zinc-300 border-zinc-700"
                      }`}>
                        {task.status}
                      </span>
                      {task.status !== "cancelled" && task.status !== "completed" ? (
                        <button
                          onClick={() => handleCancelTask(task.id)}
                          className="p-1 rounded text-red-400 hover:bg-red-950 transition-colors"
                          title="Cancel Task"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDeleteTask(task.id)}
                          className="p-1 rounded text-zinc-500 hover:text-red-400 transition-colors"
                          title="Delete Log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {task.due_date && (
                    <div className="text-[10px] font-mono text-zinc-500">
                      Due: {task.due_date} | Priority: P{task.priority}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Cron Jobs List */}
          <div className="space-y-3 pt-4 border-t border-zinc-800/80">
            <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" /> Scheduled Cron Jobs ({cronJobs.length})
            </h3>
            {cronJobs.length === 0 ? (
              <div className="p-4 rounded-xl bg-zinc-900/50 border border-zinc-800 text-xs font-mono text-zinc-500 text-center">
                No active cron schedules registered.
              </div>
            ) : (
              cronJobs.map((job) => (
                <div key={job.id} className="p-3.5 bg-zinc-900/80 border border-zinc-800 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-emerald-400">{job.name}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                      {job.schedule}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    Tool: <code className="text-cyan-300">{job.tool_name}</code> | Runs: {job.run_count}
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-zinc-500 pt-1 border-t border-zinc-800/50">
                    <span>Last: {job.last_run || "Never"}</span>
                    <span className="text-amber-400">Next: {job.next_run || "Calculating..."}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}
