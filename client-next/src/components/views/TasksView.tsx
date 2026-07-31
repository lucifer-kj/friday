"use client";

import { useState, useEffect, useCallback } from "react";

export interface TaskStep {
  step_id?: number | string;
  id?: number | string;
  title: string;
  status: "completed" | "in_progress" | "pending" | "failed" | string;
}

export interface TaskData {
  id: number | string;
  title: string;
  status: "pending" | "in_progress" | "completed" | "cancelled" | "failed" | string;
  priority: number;
  due_date?: string;
  created_at: string;
  plan_json?: string;
  checklist_json?: string;
  steps?: TaskStep[];
}

export function TasksView() {
  const [tasks, setTasks] = useState<TaskData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New Task Form State
  const [newTitle, setNewTitle] = useState<string>("");
  const [newPriority, setNewPriority] = useState<number>(2);
  const [newStepsText, setNewStepsText] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Filter State
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Fetch Tasks List from GET /tasks
  const fetchTasks = useCallback(async () => {
    try {
      setErrorMsg(null);
      const res = await fetch("/tasks");
      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}`);
      }
      const data = await res.json();
      if (Array.isArray(data)) {
        setTasks(data);
      } else if (data && Array.isArray(data.tasks)) {
        setTasks(data.tasks);
      } else {
        setTasks([]);
      }
    } catch (err: any) {
      console.error("Error fetching tasks:", err);
      setErrorMsg(err.message || "Failed to load tasks from server");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
    const timer = setInterval(fetchTasks, 5000);
    return () => clearInterval(timer);
  }, [fetchTasks]);

  // Handle Task Creation (POST /tasks)
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setIsSubmitting(true);
    setActionNotice(null);

    try {
      const stepsArray: TaskStep[] = newStepsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title, idx) => ({
          step_id: idx + 1,
          title,
          status: "pending",
        }));

      const payload: Record<string, any> = {
        title: newTitle.trim(),
        priority: newPriority,
      };

      if (stepsArray.length > 0) {
        payload.checklist_json = JSON.stringify(stepsArray);
      }

      const res = await fetch("/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Failed to create task (${res.status})`);
      }

      setNewTitle("");
      setNewStepsText("");
      setNewPriority(2);
      setActionNotice("TASK CREATED SUCCESSFULLY");
      await fetchTasks();
    } catch (err: any) {
      console.error("Create task error:", err);
      setActionNotice(`ERROR: ${err.message || "Failed to create task"}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Task Cancellation (POST /tasks/{id}/cancel)
  const handleCancelTask = async (taskId: number | string) => {
    setActionNotice(null);
    try {
      const res = await fetch(`/tasks/${taskId}/cancel`, { method: "POST" });
      if (!res.ok) {
        throw new Error(`Cancellation failed (${res.status})`);
      }
      setActionNotice(`TASK #${taskId} CANCELLED`);
      await fetchTasks();
    } catch (err: any) {
      console.error("Cancel task error:", err);
      setActionNotice(`ERROR: ${err.message || "Failed to cancel task"}`);
    }
  };

  // Handle Task Log Clearing (DELETE /tasks)
  const handleClearAllTasks = async () => {
    if (!confirm("Are you sure you want to clear all tasks and logs?")) return;

    setActionNotice(null);
    try {
      const res = await fetch("/tasks", { method: "DELETE" });
      if (!res.ok) {
        throw new Error(`Clear operation failed (${res.status})`);
      }
      setActionNotice("ALL TASKS AND LOGS CLEARED");
      await fetchTasks();
    } catch (err: any) {
      console.error("Clear tasks error:", err);
      setActionNotice(`ERROR: ${err.message || "Failed to clear tasks"}`);
    }
  };

  // Helper to parse steps from task object
  const getTaskSteps = (task: TaskData): TaskStep[] => {
    if (task.steps && Array.isArray(task.steps)) return task.steps;
    const jsonStr = task.checklist_json || task.plan_json;
    if (jsonStr) {
      try {
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && Array.isArray(parsed.steps)) return parsed.steps;
      } catch (e) {
        // parsing fallback
      }
    }
    return [];
  };

  // Statistics calculation
  const totalCount = tasks.length;
  const inProgressCount = tasks.filter((t) => t.status === "in_progress" || t.status === "running").length;
  const completedCount = tasks.filter((t) => t.status === "completed" || t.status === "done").length;
  const pendingCount = tasks.filter((t) => t.status === "pending").length;

  // Filter tasks based on selected status tab
  const filteredTasks = tasks.filter((t) => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "ACTIVE") return t.status === "in_progress" || t.status === "running" || t.status === "pending";
    if (statusFilter === "COMPLETED") return t.status === "completed" || t.status === "done";
    if (statusFilter === "CANCELLED") return t.status === "cancelled" || t.status === "failed";
    return true;
  });

  return (
    <div className="w-full max-w-5xl mx-auto p-6 font-mono bg-black text-zinc-100 border border-zinc-800 space-y-8">
      {/* Header Section */}
      <div className="border-b border-zinc-800 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight uppercase">
              TASK MANAGER // DISPATCH & EXECUTION ENGINE
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              FULL PAGE EXECUTIVE TASK SCHEDULER & STEP CHECKLIST AUDITOR
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchTasks}
              className="text-xs px-3 py-1.5 bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-zinc-200 uppercase transition-colors"
            >
              [REFRESH LIST]
            </button>
            <button
              onClick={handleClearAllTasks}
              className="text-xs px-3 py-1.5 bg-zinc-900 border border-zinc-700 hover:bg-white hover:text-black text-zinc-300 uppercase transition-colors"
            >
              [CLEAR LOGS]
            </button>
          </div>
        </div>

        {/* Status Action Banner Notice */}
        {actionNotice && (
          <div className="mt-3 p-2 bg-zinc-900 border border-zinc-700 text-xs text-white uppercase flex justify-between items-center">
            <span>{actionNotice}</span>
            <button onClick={() => setActionNotice(null)} className="text-zinc-400 hover:text-white">
              [X]
            </button>
          </div>
        )}
      </div>

      {/* Summary Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-3 bg-zinc-950 border border-zinc-800">
          <div className="text-[10px] text-zinc-500 uppercase">TOTAL TASKS</div>
          <div className="text-xl font-bold text-white mt-1">{totalCount}</div>
        </div>
        <div className="p-3 bg-zinc-950 border border-zinc-800">
          <div className="text-[10px] text-zinc-500 uppercase">IN PROGRESS</div>
          <div className="text-xl font-bold text-white mt-1">{inProgressCount}</div>
        </div>
        <div className="p-3 bg-zinc-950 border border-zinc-800">
          <div className="text-[10px] text-zinc-500 uppercase">PENDING</div>
          <div className="text-xl font-bold text-white mt-1">{pendingCount}</div>
        </div>
        <div className="p-3 bg-zinc-950 border border-zinc-800">
          <div className="text-[10px] text-zinc-500 uppercase">COMPLETED</div>
          <div className="text-xl font-bold text-white mt-1">{completedCount}</div>
        </div>
      </div>

      {/* Section: Task Creation Form */}
      <div className="p-4 bg-zinc-950 border border-zinc-800 space-y-4">
        <div className="border-b border-zinc-800 pb-2">
          <span className="text-sm font-bold text-white uppercase">[ CREATE NEW TASK (POST /tasks) ]</span>
        </div>

        <form onSubmit={handleCreateTask} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs text-zinc-400 uppercase block">TASK TITLE *</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Run database indexing and cache refresh"
                className="w-full text-xs bg-zinc-900 border border-zinc-800 text-zinc-100 p-2 focus:outline-none focus:border-zinc-500 font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400 uppercase block">PRIORITY</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(Number(e.target.value))}
                className="w-full text-xs bg-zinc-900 border border-zinc-800 text-zinc-100 p-2 focus:outline-none focus:border-zinc-500"
              >
                <option value={1}>P1 - LOW</option>
                <option value={2}>P2 - NORMAL</option>
                <option value={3}>P3 - HIGH</option>
                <option value={4}>P4 - CRITICAL</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-zinc-400 uppercase block">
              CHECKLIST STEPS (OPTIONAL - ONE PER LINE)
            </label>
            <textarea
              rows={3}
              value={newStepsText}
              onChange={(e) => setNewStepsText(e.target.value)}
              placeholder={"Step 1: Validate payload schema\nStep 2: Execute transformation pipeline\nStep 3: Verify output integrity"}
              className="w-full text-xs bg-zinc-900 border border-zinc-800 text-zinc-100 p-2 focus:outline-none focus:border-zinc-500 font-mono resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting || !newTitle.trim()}
              className="px-4 py-2 bg-white text-black text-xs font-bold uppercase hover:bg-zinc-200 transition-colors disabled:opacity-40"
            >
              {isSubmitting ? "[ CREATING... ]" : "[ SUBMIT TASK ]"}
            </button>
          </div>
        </form>
      </div>

      {/* Section: Task List & Step-by-Step Checklist */}
      <div className="p-4 bg-zinc-950 border border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-3">
          <span className="text-sm font-bold text-white uppercase">[ TASK EXECUTION QUEUE ]</span>

          {/* Filter tabs */}
          <div className="flex items-center gap-1 text-xs">
            {["ALL", "ACTIVE", "COMPLETED", "CANCELLED"].map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`px-2.5 py-1 uppercase ${
                  statusFilter === f
                    ? "bg-white text-black font-bold"
                    : "bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Loading / Error States */}
        {loading && tasks.length === 0 && (
          <div className="p-6 text-center text-xs text-zinc-500 uppercase">
            FETCHING TASK DATA FROM ENGINE...
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 uppercase">
            SYSTEM ERROR: {errorMsg}
          </div>
        )}

        {!loading && filteredTasks.length === 0 && (
          <div className="p-8 text-center border border-dashed border-zinc-800 text-xs text-zinc-500 uppercase">
            NO TASKS FOUND MATCHING FILTER [{statusFilter}]
          </div>
        )}

        {/* Task Cards List */}
        <div className="space-y-4">
          {filteredTasks.map((task) => {
            const steps = getTaskSteps(task);
            const completedSteps = steps.filter((s) => s.status === "completed" || s.status === "done").length;
            const progressPercent = steps.length > 0 ? Math.round((completedSteps / steps.length) * 100) : 0;
            const isFinished = task.status === "completed" || task.status === "cancelled" || task.status === "failed";

            return (
              <div
                key={task.id}
                className="p-4 bg-black border border-zinc-800 space-y-3 hover:border-zinc-700 transition-colors"
              >
                {/* Task Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs px-1.5 py-0.5 bg-zinc-900 border border-zinc-700 text-white font-bold">
                      #{task.id}
                    </span>
                    <span className="text-xs px-1.5 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-400">
                      P{task.priority || 2}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {task.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs uppercase px-2 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-300">
                      [{task.status}]
                    </span>

                    {!isFinished && (
                      <button
                        onClick={() => handleCancelTask(task.id)}
                        className="text-xs px-2 py-1 bg-zinc-900 border border-zinc-700 text-zinc-300 hover:bg-white hover:text-black uppercase transition-colors"
                      >
                        [CANCEL TASK]
                      </button>
                    )}
                  </div>
                </div>

                {/* Metadata Row */}
                <div className="text-[10px] text-zinc-500 flex justify-between border-t border-zinc-900 pt-2">
                  <span>CREATED: {task.created_at ? new Date(task.created_at).toLocaleString() : "N/A"}</span>
                  {steps.length > 0 && (
                    <span>
                      PROGRESS: {completedSteps}/{steps.length} STEPS ({progressPercent}%)
                    </span>
                  )}
                </div>

                {/* Step Checklist Progress Bar & Items */}
                {steps.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-zinc-900">
                    {/* ASCII Progress Bar */}
                    <div className="w-full bg-zinc-900 h-2 border border-zinc-800">
                      <div
                        className="h-full bg-zinc-200 transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>

                    {/* Step List */}
                    <div className="space-y-1 pt-1">
                      {steps.map((step, idx) => {
                        const stepDone = step.status === "completed" || step.status === "done";
                        const stepActive = step.status === "in_progress" || step.status === "running";
                        const stepFailed = step.status === "failed";

                        let symbol = "[ ]";
                        if (stepDone) symbol = "[X]";
                        if (stepActive) symbol = "[>]";
                        if (stepFailed) symbol = "[!]";

                        return (
                          <div
                            key={step.step_id || idx}
                            className={`text-xs p-1.5 flex items-center justify-between border ${
                              stepDone
                                ? "bg-zinc-950 border-zinc-900 text-zinc-500 line-through"
                                : stepActive
                                ? "bg-zinc-900 border-zinc-700 text-white font-bold"
                                : stepFailed
                                ? "bg-zinc-900 border-zinc-700 text-zinc-300"
                                : "bg-black border-zinc-900 text-zinc-400"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold">{symbol}</span>
                              <span>{step.title}</span>
                            </div>
                            <span className="text-[10px] uppercase font-mono text-zinc-500">
                              {step.status}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default TasksView;
