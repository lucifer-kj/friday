"use client";

import React from "react";
import { Sparkles, ChevronRight, X } from "lucide-react";

export interface BriefingInfo {
  id: string;
  headline: string;
  topic?: string;
  timestamp?: string;
}

export interface ProactiveBriefingBannerProps {
  briefing: BriefingInfo | null;
  onAskDetails: (topic?: string) => void;
  onDismiss: () => void;
  className?: string;
}

export function ProactiveBriefingBanner({
  briefing,
  onAskDetails,
  onDismiss,
  className = "",
}: ProactiveBriefingBannerProps) {
  if (!briefing) return null;

  return (
    <div
      className={`w-full max-w-xl mx-auto p-4 bg-zinc-900/90 border border-cyan-500/30 rounded-2xl shadow-xl backdrop-blur-xl flex items-center justify-between gap-4 animate-in fade-in slide-in-from-top-3 duration-300 ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="p-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400 shrink-0">
          <Sparkles className="w-4 h-4 animate-spin-slow" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-mono tracking-widest text-cyan-400 uppercase font-semibold">
            Proactive Update Briefing
          </div>
          <p className="text-xs text-white font-medium truncate mt-0.5">
            {briefing.headline}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => onAskDetails(briefing.topic || briefing.headline)}
          className="px-3.5 py-1.5 bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold uppercase tracking-wider rounded-full transition-all flex items-center gap-1 shadow-sm active:scale-95"
        >
          <span>Ask Details</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onDismiss}
          className="p-1.5 text-zinc-500 hover:text-white rounded-full hover:bg-white/10 transition-colors"
          title="Dismiss Briefing"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default ProactiveBriefingBanner;
