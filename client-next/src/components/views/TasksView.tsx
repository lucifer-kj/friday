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
    <div className="w-full max-w-5xl mx-auto p-6 md:p-12 font-sans bg-[#f5f5f5] text-[#0c0a09] space-y-8">
      {/* Header Section */}
      <div className="border-b border-[#e7e5e4] pb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-[#777169] font-semibold mb-2">
              Task Scheduler // Background Processes
            </div>
            <h1 className="text-4xl font-serif font-light text-[#0c0a09] tracking-tight">
              Task Execution Engine
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchTasks}
              className="text-xs px-4 py-2 bg-[#f0efed] hover:bg-[#e7e5e4] border border-[#e7e5e4] text-[#0c0a09] rounded-full uppercase tracking-wider font-semibold transition-all"
            >
              Refresh List
            </button>
            <button
              onClick={handleClearAllTasks}
              className="text-xs px-4 py-2 bg-[#292524] hover:bg-[#0c0a09] text-white rounded-full uppercase tracking-wider font-semibold transition-all"
            >
              Clear Logs
            </button>
          </div>
        </div>

        {/* Status Action Banner Notice */}
        {actionNotice && (
          <div className="mt-4 p-3 bg-white border border-[#e7e5e4] text-xs text-[#0c0a09] uppercase tracking-wider font-semibold flex justify-between items-center rounded-xl">
            <span>{actionNotice}</span>
            <button onClick={() => setActionNotice(null)} className="text-[#777169] hover:text-[#0c0a09] font-bold">
              [X]
            </button>
          </div>
        )}
      </div>

      {/* Summary Metrics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-[#e7e5e4] rounded-xl shadow-sm">
          <div className="text-[10px] text-[#777169] uppercase font-semibold">TOTAL TASKS</div>
          <div className="text-2xl font-serif font-light text-[#0c0a09] mt-1">{totalCount}</div>
        </div>
        <div className="p-4 bg-white border border-[#e7e5e4] rounded-xl shadow-sm">
          <div className="text-[10px] text-[#777169] uppercase font-semibold">IN PROGRESS</div>
          <div className="text-2xl font-serif font-light text-[#0c0a09] mt-1">{inProgressCount}</div>
        </div>
        <div className="p-4 bg-white border border-[#e7e5e4] rounded-xl shadow-sm">
          <div className="text-[10px] text-[#777169] uppercase font-semibold">PENDING</div>
          <div className="text-2xl font-serif font-light text-[#0c0a09] mt-1">{pendingCount}</div>
        </div>
        <div className="p-4 bg-white border border-[#e7e5e4] rounded-xl shadow-sm">
          <div className="text-[10px] text-[#777169] uppercase font-semibold">COMPLETED</div>
          <div className="text-2xl font-serif font-light text-[#0c0a09] mt-1">{completedCount}</div>
        </div>
      </div>

      {/* Section: Task Creation Form */}
      <div className="p-6 bg-white border border-[#e7e5e4] rounded-xl space-y-4 shadow-sm">
        <div className="border-b border-[#e7e5e4] pb-3">
          <span className="text-xs font-semibold text-[#0c0a09] uppercase tracking-wider">[ Create New Task ]</span>
        </div>

        <form onSubmit={handleCreateTask} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-2">
              <label className="text-xs text-[#777169] uppercase font-semibold block">Task Title *</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Run database indexing and cache refresh"
                className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3 focus:outline-none focus:border-[#292524] transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs text-[#777169] uppercase font-semibold block">Priority</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(Number(e.target.value))}
                className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3 focus:outline-none focus:border-[#292524] transition-all"
              >
                <option value={1}>P1 - Low</option>
                <option value={2}>P2 - Normal</option>
                <option value={3}>P3 - High</option>
                <option value={4}>P4 - Critical</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-[#777169] uppercase font-semibold block">
              Checklist Steps (Optional - One Per Line)
            </label>
            <textarea
              rows={3}
              value={newStepsText}
              onChange={(e) => setNewStepsText(e.target.value)}
              placeholder={"Step 1: Validate payload schema\nStep 2: Execute transformation pipeline\nStep 3: Verify output integrity"}
              className="w-full text-sm bg-[#fafafa] border border-[#e7e5e4] rounded-lg text-[#0c0a09] p-3 focus:outline-none focus:border-[#292524] resize-none transition-all"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting || !newTitle.trim()}
              className="px-6 py-2.5 bg-[#292524] hover:bg-[#0c0a09] text-white text-xs font-semibold uppercase tracking-wider rounded-full transition-colors disabled:opacity-40"
            >
              {isSubmitting ? "Creating..." : "Submit Task"}
            </button>
          </div>
        </form>
      </div>

      {/* Section: Task List & Step-by-Step Checklist */}
      <div className="p-6 bg-white border border-[#e7e5e4] rounded-xl space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e7e5e4] pb-3">
          <span className="text-xs font-semibold text-[#0c0a09] uppercase tracking-wider">[ Task Execution Queue ]</span>

          {/* Filter tabs */}
          <div className="flex items-center gap-1.5 text-xs">
            {["ALL", "ACTIVE", "COMPLETED", "CANCELLED"].map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`px-3 py-1.5 uppercase font-semibold rounded-full border transition-all ${
                  statusFilter === f
                    ? "bg-[#292524] text-white border-transparent shadow-sm"
                    : "bg-[#f0efed] text-[#4e4e4e] border-transparent hover:bg-[#e7e5e4]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Loading / Error States */}
        {loading && tasks.length === 0 && (
          <div className="p-6 text-center text-xs text-[#777169] uppercase font-semibold">
            Fetching task data from engine...
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-600 rounded-lg font-semibold uppercase">
            System Error: {errorMsg}
          </div>
        )}

        {!loading && filteredTasks.length === 0 && (
          <div className="p-8 text-center border border-dashed border-[#e7e5e4] rounded-xl text-xs text-[#777169] uppercase font-semibold">
            No tasks found matching filter [{statusFilter}]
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
                className="p-5 bg-[#fafafa] border border-[#e7e5e4] rounded-xl space-y-4 hover:shadow-sm transition-all"
              >
                {/* Task Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs px-2.5 py-0.5 bg-[#f0efed] text-[#0c0a09] font-bold rounded-full border border-[#e7e5e4]">
                      #{task.id}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 bg-white border border-[#e7e5e4] text-[#777169] rounded-full font-semibold">
                      P{task.priority || 2}
                    </span>
                    <span className="text-base font-semibold text-[#0c0a09]">
                      {task.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs uppercase px-2.5 py-0.5 bg-[#f0efed] border border-[#e7e5e4] rounded-full text-[#4e4e4e] font-semibold">
                      {task.status}
                    </span>

                    {!isFinished && (
                      <button
                        onClick={() => handleCancelTask(task.id)}
                        className="text-xs px-3 py-1 bg-white border border-[#e7e5e4] text-[#4e4e4e] hover:bg-[#292524] hover:text-white rounded-full uppercase tracking-wider font-semibold transition-all"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {/* Metadata Row */}
                <div className="text-[10px] text-[#777169] font-semibold flex justify-between border-t border-[#e7e5e4] pt-2">
                  <span>CREATED: {task.created_at ? new Date(task.created_at).toLocaleString() : "N/A"}</span>
                  {steps.length > 0 && (
                    <span>
                      PROGRESS: {completedSteps}/{steps.length} STEPS ({progressPercent}%)
                    </span>
                  )}
                </div>

                {/* Step Checklist Progress Bar & Items */}
                {steps.length > 0 && (
                  <div className="space-y-3 pt-3 border-t border-[#e7e5e4]">
                    {/* Progress Bar */}
                    <div className="w-full bg-[#f0efed] h-2 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#292524] transition-all duration-300 rounded-full"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>

                    {/* Step List */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {steps.map((step, idx) => {
                        const stepDone = step.status === "completed" || step.status === "done";
                        const stepActive = step.status === "in_progress" || step.status === "running";
                        const stepFailed = step.status === "failed";

                        let symbol = "○";
                        if (stepDone) symbol = "✓";
                        if (stepActive) symbol = "▶";
                        if (stepFailed) symbol = "✗";

                        return (
                          <div
                            key={step.step_id || idx}
                            className={`text-xs p-2.5 rounded-lg border flex items-center justify-between transition-all ${
                              stepDone
                                ? "bg-white border-[#e7e5e4] text-[#a8a29e] line-through"
                                : stepActive
                                ? "bg-[#f0efed] border-[#292524] text-[#0c0a09] font-semibold"
                                : stepFailed
                                ? "bg-red-50 border-red-200 text-red-600"
                                : "bg-white border-[#e7e5e4] text-[#4e4e4e]"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold">{symbol}</span>
                              <span>{step.title}</span>
                            </div>
                            <span className="text-[9px] uppercase font-mono text-[#777169]">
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
