"use client";

import React from "react";
import { CheckCircle2, Circle, Clock, ListTodo, AlertCircle } from "lucide-react";

export interface TaskStep {
  step_id: number;
  title: string;
  status: "completed" | "in_progress" | "pending" | "failed";
}

export interface TaskChecklistPanelProps {
  taskId?: number | string | null;
  taskTitle?: string;
  steps: TaskStep[];
  onClose?: () => void;
}

export function TaskChecklistPanel({
  taskId,
  taskTitle = "Active Executive Plan",
  steps,
  onClose,
}: TaskChecklistPanelProps) {
  if (!steps || steps.length === 0) return null;

  const completedCount = steps.filter((s) => s.status === "completed").length;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  return (
    <div className="w-full max-w-xl mx-auto my-3 p-4 rounded-2xl bg-[#0e1320]/95 border border-zinc-800 shadow-2xl backdrop-blur-xl animate-in fade-in duration-200">
      {/* Panel Header */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800/80">
        <div className="flex items-center gap-2">
          <ListTodo className="w-4 h-4 text-cyan-400" />
          <span className="font-mono text-xs font-bold text-zinc-100 uppercase tracking-wider">
            {taskTitle} {taskId && `#${taskId}`}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
          <span>{completedCount}/{steps.length} Steps</span>
          <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold">
            {progressPercent}%
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden mb-3.5">
        <div
          style={{ width: `${progressPercent}%` }}
          className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
        />
      </div>

      {/* Steps List */}
      <div className="space-y-2">
        {steps.map((step) => (
          <div
            key={step.step_id}
            className={`flex items-center justify-between p-2.5 rounded-xl text-xs font-mono transition-all border ${
              step.status === "completed"
                ? "bg-zinc-900/60 border-zinc-800/60 text-zinc-400 line-through"
                : step.status === "in_progress"
                ? "bg-cyan-950/40 border-cyan-500/40 text-cyan-200 shadow-sm shadow-cyan-500/10"
                : step.status === "failed"
                ? "bg-red-950/40 border-red-500/40 text-red-300"
                : "bg-zinc-950/40 border-zinc-900 text-zinc-500"
            }`}
          >
            <div className="flex items-center gap-2.5 truncate">
              {step.status === "completed" && <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
              {step.status === "in_progress" && <Clock className="w-4 h-4 text-cyan-400 animate-spin flex-shrink-0" />}
              {step.status === "failed" && <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />}
              {step.status === "pending" && <Circle className="w-4 h-4 text-zinc-600 flex-shrink-0" />}
              
              <span className="truncate font-sans font-medium">{step.title}</span>
            </div>

            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
              {step.status.replace("_", " ")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
