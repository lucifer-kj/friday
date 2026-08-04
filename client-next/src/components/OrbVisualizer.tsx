"use client";

import React from "react";
import { Orb, AgentState } from "@/components/ui/orb";

export type OrbState = "idle" | "listening" | "processing" | "talking" | "awaiting_confirmation";

export interface OrbVisualizerProps {
  state: OrbState;
  audioLevel?: number;
  onOrbClick?: () => void;
}

export function OrbVisualizer({ state, audioLevel = 0, onOrbClick }: OrbVisualizerProps) {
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
    </div>
  );
}
