"use client";

import React from "react";
import { Clock, AlertTriangle, Eye, X, Sparkles } from "lucide-react";

export interface TaskNotificationBannerProps {
  taskTitle: string;
  elapsedSeconds: number;
  isOverrun: boolean;
  onOpenRecap: () => void;
  onDismiss?: () => void;
}

export function TaskNotificationBanner({
  taskTitle,
  elapsedSeconds,
  isOverrun,
  onOpenRecap,
  onDismiss,
}: TaskNotificationBannerProps) {
  return (
    <div
      className={`w-full max-w-4xl mx-auto my-2 px-4 py-2.5 rounded-xl border backdrop-blur-xl shadow-xl flex items-center justify-between gap-3 text-xs font-mono transition-all duration-300 animate-in slide-in-from-top-2 ${
        isOverrun
          ? "bg-amber-950/80 border-amber-500/60 text-amber-200 shadow-amber-500/10"
          : "bg-cyan-950/80 border-cyan-500/50 text-cyan-200 shadow-cyan-500/10"
      }`}
    >
      <div className="flex items-center gap-2.5 truncate">
        {isOverrun ? (
          <AlertTriangle className="w-4 h-4 text-amber-400 animate-pulse flex-shrink-0" />
        ) : (
          <Clock className="w-4 h-4 text-cyan-400 animate-spin flex-shrink-0" />
        )}

        <div className="flex items-center gap-2 truncate">
          <span className="font-bold uppercase tracking-wider">
            {isOverrun ? "Task Overrun (>10s)" : "Background Task Active"}
          </span>
          <span className="text-zinc-400 font-normal truncate">&bull; &quot;{taskTitle}&quot;</span>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-shrink-0">
        <span className="px-2 py-0.5 rounded bg-zinc-900/90 text-zinc-300 font-semibold border border-zinc-700/60">
          {elapsedSeconds}s elapsed
        </span>

        <button
          type="button"
          onClick={onOpenRecap}
          className="flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-colors font-semibold"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>View Recap</span>
        </button>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
