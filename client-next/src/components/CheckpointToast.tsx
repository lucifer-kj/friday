"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert, Check, X, AlertTriangle } from "lucide-react";

export interface CheckpointInfo {
  actionType: string;
  description: string;
  taskId?: number | string;
  onConfirm: () => void;
  onCancel: () => void;
}

interface CheckpointToastProps {
  checkpointInfo: CheckpointInfo | null;
}

export function CheckpointToast({ checkpointInfo }: CheckpointToastProps) {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (checkpointInfo) {
      setVisible(true);
      setExiting(false);
      setCountdown(30);
    } else {
      setExiting(true);
      const timer = setTimeout(() => {
        setVisible(false);
        setExiting(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [checkpointInfo]);

  useEffect(() => {
    if (!visible || countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [visible, countdown]);

  if (!visible && !exiting) return null;

  const opacity = exiting ? "opacity-0" : "opacity-100";
  const translateY = exiting ? "-translate-y-full" : "translate-y-0";

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-[100] flex justify-center pointer-events-none transition-all duration-300 ${opacity} ${translateY}`}
    >
      <div className="pointer-events-auto mt-3 mx-4 max-w-xl w-full">
        <div className="bg-black/70 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden">
          <div className="flex items-start justify-between gap-3 p-4 border-b border-white/5">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400">
                <ShieldAlert className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <div className="text-[10px] font-mono tracking-widest text-red-400 uppercase font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3" />
                  Approval Required // Safety Gate
                </div>
                <h3 className="text-sm font-semibold text-white mt-0.5">
                  {checkpointInfo?.actionType === "external_irreversible"
                    ? "Irreversible Action Checkpoint"
                    : "Action Execution Approval"}
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {checkpointInfo?.taskId && (
                <span className="text-[10px] font-mono px-2 py-0.5 bg-white/5 border border-white/10 rounded-full text-zinc-400">
                  #{checkpointInfo.taskId}
                </span>
              )}
              <span className="text-[10px] font-mono text-zinc-500">{countdown}s</span>
            </div>
          </div>

          <div className="px-4 py-3 bg-white/[0.02]">
            <p className="text-xs text-zinc-300 leading-relaxed font-sans">
              {checkpointInfo?.description}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 p-3 pt-0">
            <button
              onClick={() => {
                checkpointInfo?.onCancel();
                setVisible(false);
              }}
              className="px-4 py-2 bg-white/5 hover:bg-red-500/20 hover:text-red-400 border border-white/10 hover:border-red-500/40 text-zinc-300 text-xs font-semibold uppercase tracking-wider rounded-full transition-all flex items-center gap-2"
            >
              <X className="w-3.5 h-3.5" />
              Reject / Cancel
            </button>
            <button
              onClick={() => {
                checkpointInfo?.onConfirm();
                setVisible(false);
              }}
              className="px-5 py-2 bg-white text-zinc-950 hover:bg-zinc-200 border border-white text-xs font-semibold uppercase tracking-wider rounded-full transition-all shadow-lg active:scale-95 flex items-center gap-2"
            >
              <Check className="w-3.5 h-3.5" />
              Approve & Execute
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CheckpointToast;