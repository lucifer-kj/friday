"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  Play,
  Trash2,
  Plus,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Zap,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";

export interface CronJob {
  id: number;
  created_at?: string;
  name: string;
  schedule: string;
  tool_name: string;
  input_json?: any;
  enabled: boolean | number;
  last_run?: string;
  next_run?: string;
  run_count?: number;
  consecutive_failures?: number;
}

export function CronCalendarView() {
  const [jobs, setJobs] = useState<CronJob[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Calendar State
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());

  // Modal / Creation Form State
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>("");
  const [newSchedule, setNewSchedule] = useState<string>("0 9 * * *");
  const [newToolName, setNewToolName] = useState<string>("system_vitals");
  const [newInputJson, setNewInputJson] = useState<string>("{}");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Fetch Cron Jobs from GET /cron & Tasks from GET /tasks
  const fetchCronJobs = useCallback(async () => {
    try {
      setErrorMsg(null);
      const [cronRes, taskRes] = await Promise.all([
        fetch("/cron").catch(() => null),
        fetch("/tasks").catch(() => null)
      ]);

      let cronList: CronJob[] = [];
      if (cronRes && cronRes.ok) {
        const data = await cronRes.json();
        cronList = Array.isArray(data) ? data : Array.isArray(data.jobs) ? data.jobs : [];
      }

      // Fetch tasks separately for the reminder panel (not merged into calendar)
      let taskList: any[] = [];
      if (taskRes && taskRes.ok) {
        const tData = await taskRes.json();
        taskList = Array.isArray(tData) ? tData : Array.isArray(tData.tasks) ? tData.tasks : [];
      }

      setJobs(cronList);
      setTasks(taskList);
    } catch (err: any) {
      console.error("Error fetching cron jobs:", err);
      setErrorMsg(err.message || "Failed to load cron jobs from server");
    } finally {
      setLoading(false);
    }
  }, []);

  const [tasks, setTasks] = useState<any[]>([]);

  useEffect(() => {
    fetchCronJobs();
    const timer = setInterval(fetchCronJobs, 10000);
    return () => clearInterval(timer);
  }, [fetchCronJobs]);

  // Handle Cron Creation (POST /cron)
  const handleCreateCron = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newSchedule.trim() || !newToolName.trim()) return;

    setIsSubmitting(true);
    setActionNotice(null);

    try {
      let parsedJson: any = null;
      if (newInputJson.trim()) {
        try {
          parsedJson = JSON.parse(newInputJson.trim());
        } catch {
          throw new Error("Input JSON format is invalid");
        }
      }

      const res = await fetch("/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          schedule: newSchedule.trim(),
          tool_name: newToolName.trim(),
          input_json: parsedJson,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || errData.error || `Failed to create cron job (${res.status})`);
      }

      setNewName("");
      setNewSchedule("0 9 * * *");
      setNewToolName("system_vitals");
      setNewInputJson("{}");
      setShowCreateModal(false);
      setActionNotice("CRON JOB SCHEDULED SUCCESSFULLY");
      await fetchCronJobs();
    } catch (err: any) {
      console.error("Create cron error:", err);
      setActionNotice(`ERROR: ${err.message || "Failed to create cron job"}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Cron Deletion (DELETE /cron/{id})
  const handleDeleteCron = async (id: number) => {
    if (!confirm(`Are you sure you want to remove Cron Job #${id}?`)) return;
    setActionNotice(null);

    try {
      const res = await fetch(`/cron/${id}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error(`Deletion failed (${res.status})`);
      }
      setActionNotice(`CRON JOB #${id} REMOVED`);
      await fetchCronJobs();
    } catch (err: any) {
      console.error("Delete cron error:", err);
      setActionNotice(`ERROR: ${err.message || "Failed to delete cron job"}`);
    }
  };

  // Human readable schedule preset helper
  const applyPreset = (expr: string) => {
    setNewSchedule(expr);
  };

  const getHumanSchedule = (expr: string) => {
    if (expr === "*/5 * * * *") return "Every 5 minutes";
    if (expr === "0 * * * *") return "Every hour";
    if (expr === "0 0 * * *") return "Every day at midnight";
    if (expr === "0 9 * * *") return "Every day at 09:00 AM";
    if (expr === "0 0 * * 1") return "Every Monday at midnight";
    return expr;
  };

  // Month navigation
  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };
  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  // Calendar Math
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthName = currentDate.toLocaleString("default", { month: "long" });
  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

  const daysArray = Array.from({ length: totalDaysInMonth }, (_, i) => i + 1);

  // Check jobs scheduled for selected day
  const getJobsForDate = (dayNum: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    const cronMatches = jobs.filter((j) => {
      if (j.next_run && j.next_run.startsWith(dateStr)) return true;
      if (j.last_run && j.last_run.startsWith(dateStr)) return true;
      return false;
    });
    const taskMatches = tasks.filter((t) => {
      if (t.due_date && t.due_date.startsWith(dateStr)) return true;
      if (t.created_at && t.created_at.startsWith(dateStr)) return true;
      return false;
    });
    return [...cronMatches, ...taskMatches];
  };

  const selectedDateJobs = selectedDate ? getJobsForDate(selectedDate.getDate()) : [];

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-8 font-sans bg-[#09090b] text-[#fafafa] space-y-8 select-none">
      {/* Ambient Radial Aura */}
      <div className="absolute top-10 right-1/4 w-[600px] h-[600px] bg-cyan-950/15 rounded-full blur-[140px] pointer-events-none z-0" />

      {/* Header Section */}
      <div className="relative z-10 border-b border-white/5 pb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-[#a8c8e8] font-semibold mb-2 flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-cyan-400" />
              Cron Engine // Schedule Calendar
            </div>
            <h1 className="text-3xl sm:text-4xl font-serif font-light text-white tracking-tight">
              Automated Cron Calendar
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchCronJobs}
              className="text-xs px-4 py-2 bg-white/5 border border-white/10 hover:bg-white hover:text-black text-white rounded-full uppercase tracking-wider font-semibold transition-all flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="text-xs px-4 py-2 bg-cyan-500/20 hover:bg-cyan-400 hover:text-black border border-cyan-500/40 text-cyan-300 rounded-full uppercase tracking-wider font-semibold transition-all flex items-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" />
              New Cron Job
            </button>
          </div>
        </div>

        {actionNotice && (
          <div className="mt-4 p-3 bg-white/5 border border-white/5 text-xs text-white uppercase tracking-wider font-semibold flex justify-between items-center rounded-xl backdrop-blur-md">
            <span>{actionNotice}</span>
            <button onClick={() => setActionNotice(null)} className="text-[#a7e5d3] hover:text-cyan-300 font-bold">
              [X]
            </button>
          </div>
        )}
      </div>

      {/* Top Metrics Cards */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white/5 border border-white/5 rounded-xl shadow-lg backdrop-blur-md">
          <div className="text-[10px] text-zinc-400 uppercase font-semibold">ACTIVE CRONS</div>
          <div className="text-2xl font-serif font-light text-white mt-1">
            {jobs.filter((j) => Boolean(j.enabled)).length}
          </div>
        </div>
        <div className="p-4 bg-white/5 border border-white/5 rounded-xl shadow-lg backdrop-blur-md">
          <div className="text-[10px] text-zinc-400 uppercase font-semibold">TOTAL EXECUTIONS</div>
          <div className="text-2xl font-serif font-light text-white mt-1">
            {jobs.reduce((acc, j) => acc + (j.run_count || 0), 0)}
          </div>
        </div>
        <div className="p-4 bg-white/5 border border-white/5 rounded-xl shadow-lg backdrop-blur-md">
          <div className="text-[10px] text-zinc-400 uppercase font-semibold">PENDING TASKS</div>
          <div className="text-2xl font-serif font-light text-amber-400 mt-1">
            {tasks.filter((t) => t.status === "pending" || t.status === "in_progress").length}
          </div>
        </div>
        <div className="p-4 bg-white/5 border border-white/5 rounded-xl shadow-lg backdrop-blur-md">
          <div className="text-[10px] text-zinc-400 uppercase font-semibold">NEXT RUN</div>
          <div className="text-sm font-mono text-cyan-300 mt-2 truncate">
            {jobs.find((j) => j.next_run)?.next_run || "Scheduled"}
          </div>
        </div>
      </div>

      {/* Main Grid: Month Calendar + Timeline Schedule */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Month Calendar Grid (7 cols) */}
        <div className="lg:col-span-7 p-6 bg-white/5 border border-white/5 rounded-2xl shadow-xl backdrop-blur-md space-y-6">
          <div className="flex items-center justify-between border-b border-white/5 pb-4">
            <h2 className="text-lg font-serif font-light text-white flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-cyan-400" />
              {monthName} {year}
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={prevMonth}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={nextMonth}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-all"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Days of Week Header */}
          <div className="grid grid-cols-7 text-center text-[11px] font-mono text-zinc-500 uppercase tracking-wider font-semibold">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-2">
            {/* Blank leading slots */}
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div key={`blank-${i}`} className="h-14 rounded-xl bg-transparent" />
            ))}

            {/* Calendar Days */}
            {daysArray.map((dayNum) => {
              const dateJobs = getJobsForDate(dayNum);
              const isToday =
                new Date().getDate() === dayNum &&
                new Date().getMonth() === month &&
                new Date().getFullYear() === year;
              const isSelected =
                selectedDate &&
                selectedDate.getDate() === dayNum &&
                selectedDate.getMonth() === month &&
                selectedDate.getFullYear() === year;

              return (
                <button
                  key={`day-${dayNum}`}
                  onClick={() => setSelectedDate(new Date(year, month, dayNum))}
                  className={`h-14 rounded-xl p-2 text-left flex flex-col justify-between transition-all border relative overflow-hidden ${
                    isSelected
                      ? "bg-cyan-500/20 border-cyan-400/60 shadow-lg text-white"
                      : isToday
                      ? "bg-white/10 border-white/20 text-white font-bold"
                      : "bg-black/30 border-white/5 hover:border-white/20 text-zinc-300"
                  }`}
                >
                  <span className="text-xs font-mono font-medium">{dayNum}</span>
                  {dateJobs.length > 0 && (
                    <div className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                      <span className="text-[9px] font-mono text-cyan-300">{dateJobs.length} job(s)</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Cron Jobs Schedule & Selected Day Inspector (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Selected Date Inspector */}
          <div className="p-6 bg-white/5 border border-white/5 rounded-2xl shadow-xl backdrop-blur-md space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <span className="text-xs font-semibold uppercase text-zinc-400 tracking-wider">
                Date Inspector // {selectedDate ? selectedDate.toLocaleDateString() : "Select a Date"}
              </span>
            </div>

            {selectedDateJobs.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-500 font-mono">
                No cron executions recorded for this date.
              </div>
            ) : (
              <div className="space-y-3">
                {selectedDateJobs.map((job) => (
                  <div
                    key={`inspect-${job.id}`}
                    className="p-3 bg-black/40 border border-white/10 rounded-xl space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-white">
                      <span>{job.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                        #{job.id}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono">
                      Schedule: {getHumanSchedule(job.schedule)} ({job.schedule})
                    </div>
                    <div className="text-[10px] text-zinc-500 font-mono">
                      Tool: {job.tool_name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Cron Jobs & Pending Tasks */}
          <div className="p-6 bg-white/5 border border-white/5 rounded-2xl shadow-xl backdrop-blur-md space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <span className="text-xs font-semibold uppercase text-white tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                Schedules & Reminders ({jobs.length} crons, {tasks.length} tasks)
              </span>
            </div>

            {loading && jobs.length === 0 && tasks.length === 0 && (
              <div className="py-6 text-center text-xs text-zinc-400 font-mono">
                Loading cron engine state...
              </div>
            )}

            {errorMsg && (
              <div className="p-3 bg-red-950/40 border border-red-800/40 rounded-xl text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            {!loading && jobs.length === 0 && tasks.length === 0 && (
              <div className="py-8 text-center border border-dashed border-white/10 rounded-xl text-xs text-zinc-500">
                No active cron jobs or pending tasks found. Click "New Cron Job" above to schedule automated tasks.
              </div>
            )}

            {/* Cron Jobs Section */}
            {jobs.length > 0 && (
              <div className="space-y-3">
                <div className="text-[10px] uppercase font-mono text-zinc-500 tracking-wider">Cron Jobs</div>
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-4 bg-black/40 border border-white/5 rounded-xl space-y-3 hover:border-white/15 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span className="text-sm font-semibold text-white">{job.name}</span>
                      </div>
                      <button
                        onClick={() => handleDeleteCron(job.id)}
                        className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-950/30 rounded-lg transition-colors"
                        title="Remove Cron Job"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-zinc-400 bg-white/5 p-2.5 rounded-lg border border-white/5">
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Schedule</span>
                        <span className="text-cyan-300 font-semibold">{getHumanSchedule(job.schedule)}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Expression</span>
                        <span className="text-zinc-300">{job.schedule}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Tool</span>
                        <span className="text-zinc-300">{job.tool_name}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Runs</span>
                        <span className="text-zinc-300">{job.run_count || 0} times</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pending Tasks Section */}
            {tasks.length > 0 && (
              <div className="space-y-3">
                <div className="text-[10px] uppercase font-mono text-zinc-500 tracking-wider">Pending Tasks</div>
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-4 bg-black/40 border border-white/5 rounded-xl space-y-3 hover:border-white/15 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                        <span className="text-sm font-semibold text-white">{task.title}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-zinc-400 font-mono">
                        #{task.id}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-zinc-400 bg-white/5 p-2.5 rounded-lg border border-white/5">
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Status</span>
                        <span className="text-amber-300 font-semibold">{task.status}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Due Date</span>
                        <span className="text-zinc-300">{task.due_date || "N/A"}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Priority</span>
                        <span className="text-zinc-300">P{task.priority || 2}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[9px] uppercase">Created</span>
                        <span className="text-zinc-300">{task.created_at ? new Date(task.created_at).toLocaleDateString() : "N/A"}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Cron Job Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-2 text-white font-serif text-xl font-light">
                <Zap className="w-5 h-5 text-cyan-400" />
                Schedule New Cron Job
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-zinc-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCron} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-zinc-400 uppercase font-semibold">Job Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Daily System Maintenance & Memory Clean"
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg p-3 text-white focus:outline-none focus:border-cyan-500 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-zinc-400 uppercase font-semibold">Cron Schedule Expression *</label>
                <input
                  type="text"
                  required
                  value={newSchedule}
                  onChange={(e) => setNewSchedule(e.target.value)}
                  placeholder="e.g. 0 9 * * *"
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg p-3 text-cyan-300 font-mono focus:outline-none focus:border-cyan-500 text-sm"
                />
                {/* Schedule Presets */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => applyPreset("*/5 * * * *")}
                    className="px-2.5 py-1 bg-zinc-900 border border-zinc-800 rounded-md text-[10px] text-zinc-300 hover:text-white hover:border-zinc-700"
                  >
                    Every 5m
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("0 * * * *")}
                    className="px-2.5 py-1 bg-zinc-900 border border-zinc-800 rounded-md text-[10px] text-zinc-300 hover:text-white hover:border-zinc-700"
                  >
                    Hourly
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("0 9 * * *")}
                    className="px-2.5 py-1 bg-zinc-900 border border-zinc-800 rounded-md text-[10px] text-zinc-300 hover:text-white hover:border-zinc-700"
                  >
                    Daily 09:00 AM
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("0 0 * * 1")}
                    className="px-2.5 py-1 bg-zinc-900 border border-zinc-800 rounded-md text-[10px] text-zinc-300 hover:text-white hover:border-zinc-700"
                  >
                    Weekly Mon
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-zinc-400 uppercase font-semibold">Target Tool / Task *</label>
                <input
                  type="text"
                  required
                  value={newToolName}
                  onChange={(e) => setNewToolName(e.target.value)}
                  placeholder="e.g. system_vitals"
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg p-3 text-white focus:outline-none focus:border-cyan-500 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-zinc-400 uppercase font-semibold">Input Arguments (JSON)</label>
                <textarea
                  rows={2}
                  value={newInputJson}
                  onChange={(e) => setNewInputJson(e.target.value)}
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 font-mono focus:outline-none focus:border-cyan-500 text-xs resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-zinc-900 text-zinc-400 hover:text-white rounded-full text-xs font-semibold uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newName.trim() || !newSchedule.trim()}
                  className="px-6 py-2 bg-cyan-500 text-black hover:bg-cyan-400 rounded-full text-xs font-semibold uppercase tracking-wider disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : "Save Cron Job"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default CronCalendarView;
