"use client";

import React, { useState, useEffect, useRef } from "react";
import { OrbVisualizer, OrbState, CheckpointInfo } from "../OrbVisualizer";
import { Mic, ArrowRight, Activity, Cpu, HardDrive } from "lucide-react";

export interface DashboardViewProps {
  orbState?: OrbState;
  audioLevel?: number;
  checkpointInfo?: CheckpointInfo | null;
  onOrbClick?: () => void;
  transcript?: string;
  liveTranscript?: string;
  messages?: any[];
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

// Circular Ring Percentage Gauge Component
function CircularProgressRing({ value, size = 48, strokeWidth = 4, color = "text-cyan-400" }: { value: number; size?: number; strokeWidth?: number; color?: string }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg className="w-full h-full transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-zinc-800"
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
      <span className="absolute text-[10px] font-mono font-bold text-zinc-200">{value}%</span>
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
  const spacePressed = useRef(false);

  // Status text calculation
  useEffect(() => {
    if (orbState === "idle") setStatusText("IDLE");
    else if (orbState === "listening") setStatusText("LISTENING...");
    else if (orbState === "processing") setStatusText("THINKING...");
    else if (orbState === "talking") setStatusText("SPEAKING...");
    else if (orbState === "awaiting_confirmation") setStatusText("AWAITING CHECKPOINT APPROVAL...");
  }, [orbState]);

  // Robust interaction handler (unblocks stuck talking/checkpoint states)
  const triggerOrbAction = () => {
    if (onOrbClick) {
      onOrbClick();
    }
  };

  // Keyboard shortcut: Hold Spacebar to speak, release to finish
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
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
        if (orbState === "listening") {
          triggerOrbAction();
        }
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
    if (onSendMessage) {
      onSendMessage(inputValue);
    }
    setInputValue("");
  };

  const handleSuggestionClick = (promptText: string) => {
    setInputValue(promptText);
  };

  // Push to talk touch handlers for mobile
  const handleTouchStart = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    triggerOrbAction();
  };

  const displaySubtitle = liveTranscript || (messages.length > 0 ? messages[messages.length - 1].text : transcript);

  return (
    <div className="relative h-full w-full bg-[#09090b] text-zinc-100 font-mono flex flex-col justify-between p-4 sm:p-8 overflow-y-auto select-none">
      {/* Background Subtle Ambient Cyan Aura */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-cyan-950/20 rounded-full blur-[140px] pointer-events-none" />

      {/* Top Header Row */}
      <div className="relative z-10 flex items-start justify-between w-full">
        {/* Top Left Badge */}
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900/60 border border-zinc-800/60 backdrop-blur-md shadow-sm">
          <span className="text-cyan-400 text-xs font-mono tracking-widest uppercase flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            SECURE CONNECTION
          </span>
        </div>

        {/* Top Right Floating Card: SYSTEM VITALS with Circular Ring Gauges */}
        <div className="w-72 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-3.5 backdrop-blur-md shadow-xl space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-zinc-800/60 pb-2">
            <span className="font-bold tracking-wider uppercase text-zinc-300 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-cyan-400" />
              SYSTEM VITALS
            </span>
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
          </div>

          {/* Circular Ring Gauges Row */}
          <div className="grid grid-cols-2 gap-3 py-1">
            {/* Memory Ring */}
            <div className="flex flex-col items-center p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/50">
              <CircularProgressRing value={memoryUsage} color="text-cyan-400" />
              <span className="text-[10px] text-zinc-400 uppercase mt-1.5 font-semibold flex items-center gap-1">
                <HardDrive className="w-3 h-3 text-cyan-400" /> RAM
              </span>
            </div>

            {/* CPU Ring */}
            <div className="flex flex-col items-center p-2 rounded-xl bg-zinc-950/60 border border-zinc-800/50">
              <CircularProgressRing value={cpuLoad} color="text-emerald-400" />
              <span className="text-[10px] text-zinc-400 uppercase mt-1.5 font-semibold flex items-center gap-1">
                <Cpu className="w-3 h-3 text-emerald-400" /> CPU
              </span>
            </div>
          </div>

          {/* OPTIMIZE RESOURCES Button */}
          <button
            type="button"
            onClick={onOptimizeResources}
            className="w-full py-1.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-700/80 text-zinc-200 text-[10px] font-semibold tracking-wider uppercase transition-all border border-zinc-700/50 active:scale-[0.98]"
          >
            OPTIMIZE RESOURCES
          </button>
        </div>
      </div>

      {/* Main Center Canvas Section */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto py-2 text-center max-w-3xl mx-auto w-full">
        {/* Centered Orb Container */}
        <div 
          className="relative flex items-center justify-center mb-3 cursor-pointer touch-none active:scale-95 transition-transform"
          onClick={triggerOrbAction}
          onTouchStart={handleTouchStart}
          title="Click or Hold Spacebar to Speak"
        >
          <div className="absolute w-80 h-80 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none animate-pulse" />
          <OrbVisualizer
            state={orbState}
            audioLevel={audioLevel}
            checkpointInfo={checkpointInfo}
            onOrbClick={triggerOrbAction}
          />
        </div>

        {/* Dynamic Status Text */}
        <div className="mb-2 h-6 flex items-center justify-center">
          <span 
            key={statusText}
            className="text-xs font-mono tracking-widest text-cyan-400 uppercase font-bold animate-in fade-in duration-300"
          >
            {statusText}
          </span>
        </div>

        {/* Subtitles & Spoken Text directly beneath Orb */}
        <div className="min-h-[48px] max-h-[90px] overflow-y-auto flex items-center justify-center w-full px-4 mb-3">
          {orbState === "listening" ? (
            <p className="text-sm sm:text-base font-sans font-medium text-cyan-300 leading-relaxed max-w-xl text-balance animate-in fade-in duration-300">
              {liveTranscript || "Listening... Speak now"}
            </p>
          ) : displaySubtitle ? (
            <p className="text-sm sm:text-base font-sans font-medium text-zinc-200 leading-relaxed max-w-xl text-balance animate-in fade-in duration-300">
              {displaySubtitle}
            </p>
          ) : null}
        </div>

        {/* Headline */}
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white mb-1 font-sans">
          FRIDAY is ready.
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 font-light mb-4">
          How can I assist you today?
        </p>

        {/* Telemetry Row */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-[11px] font-mono tracking-widest text-zinc-400 uppercase bg-zinc-900/40 border border-zinc-800/50 px-4 py-1.5 rounded-full backdrop-blur-sm">
          <span>LATENCY: {latencyMs}MS</span>
          <span className="text-zinc-600">|</span>
          <span>NEURAL REASON: {neuralReasonState}</span>
          <span className="text-zinc-600">|</span>
          <span>CENT TEMP: {centTemp}°C</span>
        </div>
      </div>

      {/* Bottom Command Bar - ALWAYS Visible Sticky at Bottom */}
      <div className="relative z-40 max-w-xl w-full mx-auto space-y-2 mt-auto pt-2">
        {/* Minimal Rounded Capsule Text Input Field */}
        <form onSubmit={handleSend} className="relative flex items-center w-full">
          <div className="w-full bg-[#0d121f]/95 border border-zinc-800/90 rounded-full pl-5 pr-24 py-3 flex items-center shadow-2xl backdrop-blur-md">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a command or query..."
              className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none font-sans"
            />
          </div>

          <div className="absolute right-2 flex items-center gap-1.5">
            {/* Push to Talk Mic Button */}
            <button
              type="button"
              onClick={triggerOrbAction}
              onTouchStart={handleTouchStart}
              className={`p-2 rounded-full text-xs font-mono font-bold transition-all ${
                orbState === "listening"
                  ? "bg-red-500/20 text-red-400 border border-red-500/50 animate-pulse"
                  : "bg-zinc-800/90 text-cyan-300 hover:bg-zinc-700 border border-zinc-700/50"
              }`}
              title="Click or Hold to Speak"
            >
              <Mic className="w-4 h-4" />
            </button>

            {/* Circular Send Arrow Button */}
            <button
              type="submit"
              disabled={!inputValue.trim()}
              className="w-8 h-8 rounded-full bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-bold text-sm flex items-center justify-center transition-all shadow-md active:scale-95 disabled:opacity-30 disabled:hover:bg-cyan-400"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Prompt Suggestion Pill */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => handleSuggestionClick("SUMMARIZE MY ACTIVE TASKS FOR THE WEEK")}
            className="text-[10px] font-mono tracking-wider text-zinc-400 hover:text-cyan-300 bg-zinc-900/60 hover:bg-zinc-800/60 border border-zinc-800/80 px-3.5 py-1 rounded-full transition-all duration-200 active:scale-[0.98]"
          >
            TRY: &quot;SUMMARIZE MY ACTIVE TASKS FOR THE WEEK&quot;
          </button>
        </div>
      </div>
    </div>
  );
}

export default DashboardView;
