"use client";

import React from "react";
import { ShieldAlert, Check, X, AlertTriangle } from "lucide-react";

export interface CheckpointInfo {
  actionType: string;
  description: string;
  taskId?: number | string;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface ApprovalGateWidgetProps {
  checkpointInfo: CheckpointInfo | null;
  className?: string;
}

export function ApprovalGateWidget({ checkpointInfo, className = "" }: ApprovalGateWidgetProps) {
  if (!checkpointInfo) return null;

  return (
    <div
      className={`w-full max-w-xl mx-auto p-5 bg-[#141419]/90 border border-amber-500/40 rounded-2xl shadow-2xl backdrop-blur-xl space-y-4 animate-in fade-in slide-in-from-top-4 duration-300 ${className}`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-amber-500/20 pb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400">
            <ShieldAlert className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="text-[10px] font-mono tracking-widest text-amber-400 uppercase font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3" />
              Approval Required // Safety Gate
            </div>
            <h3 className="text-base font-semibold text-white mt-0.5">
              {checkpointInfo.actionType === "external_irreversible"
                ? "Irreversible Action Checkpoint"
                : "Action Execution Approval"}
            </h3>
          </div>
        </div>
        {checkpointInfo.taskId && (
          <span className="text-[10px] font-mono px-2.5 py-1 bg-white/5 border border-white/10 rounded-full text-zinc-400">
            Task #{checkpointInfo.taskId}
          </span>
        )}
      </div>

      <div className="text-xs text-zinc-300 leading-relaxed font-sans bg-black/40 p-3.5 rounded-xl border border-white/5">
        {checkpointInfo.description}
      </div>

      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          onClick={checkpointInfo.onCancel}
          className="px-4 py-2 bg-white/5 hover:bg-red-500/20 hover:text-red-400 border border-white/10 hover:border-red-500/40 text-zinc-300 text-xs font-semibold uppercase tracking-wider rounded-full transition-all flex items-center gap-2"
        >
          <X className="w-3.5 h-3.5" />
          Reject / Cancel
        </button>
        <button
          onClick={checkpointInfo.onConfirm}
          className="px-5 py-2 bg-white text-zinc-950 hover:bg-zinc-200 border border-white text-xs font-semibold uppercase tracking-wider rounded-full transition-all shadow-lg active:scale-95 flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5" />
          Approve & Execute
        </button>
      </div>
    </div>
  );
}

export default ApprovalGateWidget;
