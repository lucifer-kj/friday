"use client";

import React from "react";
import { Orb, AgentState } from "@/components/ui/orb";
import { ShieldAlert, Check, X } from "lucide-react";

export type OrbState = "idle" | "listening" | "processing" | "talking" | "awaiting_confirmation";

export interface CheckpointInfo {
  actionType: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface OrbVisualizerProps {
  state: OrbState;
  audioLevel?: number;
  checkpointInfo?: CheckpointInfo | null;
  onOrbClick?: () => void;
}

export function OrbVisualizer({ state, audioLevel = 0, checkpointInfo, onOrbClick }: OrbVisualizerProps) {
  // Map 5-state orb to authentic ElevenLabs AgentState
  const agentState: AgentState =
    state === "idle"
      ? null
      : state === "listening"
      ? "listening"
      : state === "talking"
      ? "talking"
      : "thinking"; // processing & awaiting_confirmation

  // State-specific color palettes for Three.js WebGL shader
  const colors: [string, string] =
    state === "idle"
      ? ["#3b82f6", "#1d4ed8"]
      : state === "listening"
      ? ["#06b6d4", "#0e7490"]
      : state === "processing"
      ? ["#f59e0b", "#b45309"]
      : state === "talking"
      ? ["#10b981", "#047857"]
      : ["#ef4444", "#b91c1c"];

  return (
    <div className="relative w-full max-w-sm h-64 mx-auto flex flex-col items-center justify-center my-4">
      {/* Authentic ElevenLabs Three.js WebGL Amplitude/Noise Shader Orb */}
      <div className="w-48 h-48 relative cursor-pointer" onClick={onOrbClick}>
        <Orb
          agentState={agentState}
          colors={colors}
          manualOutput={audioLevel}
          className="w-full h-full"
        />
      </div>

      {/* Checkpoint Approval Gate Card (Overlay when awaiting confirmation) */}
      {state === "awaiting_confirmation" && checkpointInfo && (
        <div className="absolute inset-x-0 bottom-0 z-20 p-4 bg-red-950/90 border border-red-500/60 rounded-2xl backdrop-blur-xl shadow-2xl animate-in zoom-in-95 duration-200">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1 text-left flex-1">
              <span className="text-xs font-bold font-mono text-red-300 uppercase tracking-wider">
                Checkpoint Gate &bull; Confirmation Required
              </span>
              <p className="text-xs text-red-100 leading-relaxed font-sans">
                {checkpointInfo.description}
              </p>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={checkpointInfo.onConfirm}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold font-mono transition-colors shadow-md"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve Action</span>
                </button>
                <button
                  type="button"
                  onClick={checkpointInfo.onCancel}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold font-mono transition-colors border border-zinc-700"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Veto / Cancel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
