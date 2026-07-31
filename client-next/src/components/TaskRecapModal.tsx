"use client";

import React, { useState } from "react";
import { X, Clock, CheckCircle2, AlertCircle, Circle, Activity, Ban } from "lucide-react";
import { TaskStep } from "@/components/TaskChecklistPanel";

export interface TaskRecapModalProps {
  isOpen: boolean;
  onClose: () => void;
  taskId: number | string;
  taskTitle: string;
  elapsedSeconds: number;
  steps: TaskStep[];
  currentStepMessage?: string;
}

export function TaskRecapModal({
  isOpen,
  onClose,
  taskId,
  taskTitle,
  elapsedSeconds,
  steps,
  currentStepMessage = "Executing multi-step engine operations...",
}: TaskRecapModalProps) {
  const [cancelling, setCancelling] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);

  if (!isOpen) return null;

  const completedSteps = steps.filter((s) => s.status === "completed").length;
  const percent = Math.round((completedSteps / (steps.length || 1)) * 100);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      const res = await fetch(`/tasks/${taskId}/cancel`, { method: "POST" });
      if (res.ok) {
        setIsCancelled(true);
      }
    } catch (e) {
      console.error("Failed to cancel task:", e);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-[#0d121f] border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden font-mono">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800 bg-zinc-950/80">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
            <span className="font-bold text-xs uppercase tracking-wider">
              Background Task Recap #{taskId}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100 font-sans">{taskTitle}</h3>
            <p className="text-xs text-zinc-400 mt-1">
              {isCancelled ? "Task has been cancelled." : currentStepMessage}
            </p>
          </div>

          {/* Metrics Overview Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-1">
              <span className="text-[10px] text-zinc-500 uppercase">Elapsed Time</span>
              <div className="flex items-center gap-1.5 text-amber-400 font-bold text-sm">
                <Clock className="w-4 h-4" />
                <span>{elapsedSeconds}s</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 flex flex-col gap-1">
              <span className="text-[10px] text-zinc-500 uppercase">Progress</span>
              <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{percent}% ({completedSteps}/{steps.length})</span>
              </div>
            </div>
          </div>

          {/* Steps Breakdown */}
          <div className="space-y-2 pt-1">
            <span className="text-[10px] uppercase text-zinc-500 font-bold">Execution Plan Checklist</span>
            {steps.map((step) => (
              <div
                key={step.step_id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-950/60 border border-zinc-800/80 text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  {step.status === "completed" && <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                  {step.status === "in_progress" && <Clock className="w-4 h-4 text-cyan-400 animate-spin flex-shrink-0" />}
                  {step.status === "failed" && <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />}
                  {step.status === "pending" && <Circle className="w-4 h-4 text-zinc-600 flex-shrink-0" />}
                  <span className="truncate text-zinc-200 font-sans font-medium">{step.title}</span>
                </div>
                <span className="text-[10px] text-zinc-400 font-bold uppercase">{step.status}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex justify-between items-center px-5 py-3 border-t border-zinc-800 bg-zinc-950/60">
          {!isCancelled ? (
            <button
              type="button"
              onClick={handleCancel}
              disabled={cancelling}
              className="px-3 py-1.5 rounded-lg bg-red-950/80 border border-red-500/50 text-red-400 hover:bg-red-900 text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{cancelling ? "Cancelling..." : "Cancel Task"}</span>
            </button>
          ) : (
            <span className="text-xs font-mono text-red-400 font-bold">Task Cancelled</span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 hover:border-zinc-700 text-xs transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
