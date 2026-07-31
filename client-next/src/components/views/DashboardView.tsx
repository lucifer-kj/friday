"use client";

import React, { useState, useEffect, useRef } from "react";
import { OrbVisualizer, OrbState, CheckpointInfo } from "../OrbVisualizer";
import { Mic, ArrowRight, Cpu, HardDrive } from "lucide-react";

export interface DashboardViewProps {
  orbState?: OrbState;
  audioLevel?: number;
  checkpointInfo?: CheckpointInfo | null;
  onOrbClick?: () => void;
  transcript?: string;
  liveTranscript?: string;
  messages?: { id: string; sender: "user" | "friday"; text: string; timestamp: string }[];
  onSendMessage?: (message: string) => void;
  onOptimizeResources?: () => void;
  memoryUsage?: number;
  cpuLoad?: number;
  latencyMs?: number;
  neuralReasonState?: string;
  centTemp?: number;
  isMicActive?: boolean;
  onToggleMic?: () => void;
  activeTask?: any;
  isConnected?: boolean;
}

// Pure Circular Ring with Icon Centered Inside — no numerics, no labels, no container
function IconOnlyProgressRing({
  value,
  icon: Icon,
  size = 38,
  strokeWidth = 3,
  color = "text-cyan-400",
}: {
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  size?: number;
  strokeWidth?: number;
  color?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg className="w-full h-full transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-zinc-800/60"
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${color} transition-all duration-500 ease-out`}
          fill="transparent"
        />
      </svg>
      <Icon className={`absolute w-3.5 h-3.5 ${color}`} />
    </div>
  );
}

export function DashboardView({
  orbState = "idle",
  audioLevel = 0,
  checkpointInfo = null,
  onOrbClick,
  transcript,
  liveTranscript,
  messages = [],
  onSendMessage,
  onOptimizeResources,
  memoryUsage = 28,
  cpuLoad = 14,
  latencyMs = 14,
  neuralReasonState = "ACTIVE",
  centTemp = 32,
  isMicActive = false,
  onToggleMic,
  activeTask,
  isConnected = true,
}: DashboardViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [statusText, setStatusText] = useState("IDLE");
  const [hasInteracted, setHasInteracted] = useState(false);
  const spacePressed = useRef(false);

  // Determine if we are in "home" (pre-interaction) or "active" state
  const isHomeState = !hasInteracted && orbState === "idle" && messages.length === 0;

  // Mark interacted when any turn begins
  useEffect(() => {
    if (messages.length > 0 || (liveTranscript && liveTranscript.length > 0) || (orbState !== "idle")) {
      setHasInteracted(true);
    }
  }, [messages, liveTranscript, orbState]);

  // Dynamic status text using ElevenLabs style names
  useEffect(() => {
    if (orbState === "idle") setStatusText("IDLE");
    else if (orbState === "listening") setStatusText("LISTENING");
    else if (orbState === "processing") setStatusText("THINKING");
    else if (orbState === "talking") setStatusText("SPEAKING");
    else if (orbState === "awaiting_confirmation") setStatusText("AWAITING CONFIRMATION");
  }, [orbState]);

  const triggerOrbAction = () => {
    setHasInteracted(true);
    if (onOrbClick) onOrbClick();
  };

  // Spacebar hold-to-speak
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        !e.repeat &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        if (!spacePressed.current) {
          spacePressed.current = true;
          triggerOrbAction();
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && spacePressed.current) {
        e.preventDefault();
        spacePressed.current = false;
        if (orbState === "listening") triggerOrbAction();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [orbState, onOrbClick]);

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue.trim()) return;
    setHasInteracted(true);
    if (onSendMessage) onSendMessage(inputValue);
    setInputValue("");
  };

  const handleTouchStart = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    triggerOrbAction();
  };

  // Get the last FRIDAY message (streaming token-by-token)
  const lastFridayMsg = [...messages].reverse().find((m) => m.sender === "friday");
  // Get the last user message
  const lastUserMsg = [...messages].reverse().find((m) => m.sender === "user");

  return (
    <div className="relative h-full w-full bg-[#09090b] text-[#fafafa] font-sans flex flex-col overflow-hidden select-none">
      {/* Background Ambient Radial Cyan Aura */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[600px] sm:h-[800px] bg-cyan-950/15 rounded-full blur-[150px] pointer-events-none z-0" />

      {/* ═══ TOP ROW: bare vitals rings ═══ */}
      <div className="relative z-10 flex items-center justify-end px-6 pt-5 pb-2 shrink-0">
        <div className="flex items-center gap-3">
          <IconOnlyProgressRing value={memoryUsage} icon={HardDrive} color="text-cyan-400" />
          <IconOnlyProgressRing value={cpuLoad} icon={Cpu} color="text-[#a7e5d3]" />
        </div>
      </div>

      {/* ═══ CENTER CANVAS: Orb + Status + Transcript ═══ */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 min-h-0">
        {/* Orb */}
        <div
          className={`relative flex items-center justify-center cursor-pointer touch-none active:scale-[0.97] transition-all duration-350 ${
            isHomeState ? "mb-8" : "mb-6"
          }`}
          onClick={triggerOrbAction}
          onTouchStart={handleTouchStart}
          title="Click or Hold Spacebar to Speak"
        >
          <div
            className={`absolute rounded-full bg-cyan-500/10 blur-3xl pointer-events-none animate-pulse transition-all duration-350 ${
              isHomeState
                ? "w-72 sm:w-[380px] md:w-[440px] h-72 sm:h-[380px] md:h-[440px]"
                : "w-56 sm:w-64 md:w-72 h-56 sm:h-64 md:h-72"
            }`}
          />
          <OrbVisualizer
            state={orbState}
            audioLevel={audioLevel}
            checkpointInfo={checkpointInfo}
            onOrbClick={triggerOrbAction}
          />
        </div>

        {/* Status Indicator (Waldenburg Caption style: Inter tracking-widest uppercase font-semibold) */}
        <div className="mb-4 flex items-center justify-center">
          <span
            key={statusText}
            className="text-[11px] font-sans tracking-widest text-[#a8c8e8] uppercase font-semibold"
          >
            {statusText}
          </span>
        </div>

        {/* HOME STATE: "Friday is ready." headline (Waldenburg display-xl serif light style) */}
        {isHomeState && (
          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-light tracking-tight text-white mb-6">
            Friday is ready.
          </h1>
        )}

        {/* ACTIVE STATE: Beautifully Centered Transcription Flow */}
        {!isHomeState && (
          <div className="w-full max-w-xl flex flex-col items-center justify-center text-center px-4 mb-6">
            {/* User message serving as muted query context */}
            {lastUserMsg && (
              <div className="text-[11px] font-sans text-zinc-500 uppercase tracking-widest mb-3 max-w-lg truncate">
                Query // "{lastUserMsg.text}"
              </div>
            )}

            {/* Main Streaming Transcription area (Editorial display-sm serif style) */}
            <div className="min-h-[48px] flex items-center justify-center w-full">
              {orbState === "listening" ? (
                <p className="text-lg sm:text-xl font-serif font-light text-[#a8c8e8] leading-relaxed text-balance">
                  {liveTranscript || "Listening... Speak now"}
                </p>
              ) : lastFridayMsg ? (
                <p className="text-xl sm:text-2xl font-serif font-light text-zinc-100 leading-relaxed text-balance italic">
                  "{lastFridayMsg.text}"
                  {orbState === "talking" && (
                    <span className="inline-block w-1.5 h-4 bg-cyan-400 ml-1.5 animate-pulse rounded-sm align-middle" />
                  )}
                </p>
              ) : orbState === "processing" ? (
                <div className="flex items-center gap-1.5 py-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* Telemetry Row */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-[10px] font-sans tracking-widest text-zinc-500 uppercase mb-4 shrink-0 font-medium">
          <span>LATENCY: {latencyMs}MS</span>
          <span className="text-zinc-700">·</span>
          <span>NEURAL REASON: {neuralReasonState}</span>
          <span className="text-zinc-700">·</span>
          <span>CENT TEMP: {centTemp}°C</span>
        </div>
      </div>

      {/* ═══ BOTTOM: Sleek Capsule Command Bar (Clean light design system look) ═══ */}
      <div className="relative z-40 max-w-xl w-full mx-auto shrink-0 px-6 pb-6 pt-2">
        <form onSubmit={handleSend} className="relative flex items-center w-full">
          <div className="w-full bg-white/95 border border-[#e7e5e4] rounded-full pl-5 pr-20 py-3 flex items-center shadow-lg backdrop-blur-md">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a command or query..."
              className="w-full bg-transparent text-sm text-[#0c0a09] placeholder-[#777169] focus:outline-none font-sans"
            />
          </div>

          <div className="absolute right-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={triggerOrbAction}
              onTouchStart={handleTouchStart}
              className={`w-9 h-9 rounded-full transition-all flex items-center justify-center ${
                orbState === "listening"
                  ? "bg-red-500/20 text-red-600 border border-red-500/50 animate-pulse"
                  : "bg-[#f0efed] text-[#0c0a09] hover:bg-[#e7e5e4]"
              }`}
              title="Click or Hold Spacebar to Speak"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={!inputValue.trim()}
              className="w-9 h-9 rounded-full bg-[#292524] hover:bg-[#0c0a09] text-white flex items-center justify-center transition-all shadow-md active:scale-95 disabled:opacity-30 disabled:hover:bg-[#292524]"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default DashboardView;
