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

// Pure Circular Ring Percentage Gauge Component (Icon Centered Inside, NO Text Numerics, NO Labels)
function IconOnlyProgressRing({ value, icon: Icon, size = 42, strokeWidth = 3.5, color = "text-cyan-400" }: { value: number; icon: React.ComponentType<{ className?: string }>; size?: number; strokeWidth?: number; color?: string }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg className="w-full h-full transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-zinc-800/80"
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
      <Icon className={`absolute w-4 h-4 ${color}`} />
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

  // Mark interacted when messages exist
  useEffect(() => {
    if (messages.length > 0 || liveTranscript || orbState !== "idle") {
      setHasInteracted(true);
    }
  }, [messages, liveTranscript, orbState]);

  // Dynamic status text calculation
  useEffect(() => {
    if (orbState === "idle") setStatusText("IDLE");
    else if (orbState === "listening") setStatusText("LISTENING...");
    else if (orbState === "processing") setStatusText("THINKING...");
    else if (orbState === "talking") setStatusText("SPEAKING...");
    else if (orbState === "awaiting_confirmation") setStatusText("AWAITING CHECKPOINT APPROVAL...");
  }, [orbState]);

  // Robust interaction handler (unblocks stuck talking/checkpoint states)
  const triggerOrbAction = () => {
    setHasInteracted(true);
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
    setHasInteracted(true);
    if (onSendMessage) {
      onSendMessage(inputValue);
    }
    setInputValue("");
  };

  // Push to talk touch handlers for mobile
  const handleTouchStart = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    triggerOrbAction();
  };

  const displaySubtitle = liveTranscript || (messages.length > 0 ? messages[messages.length - 1].text : transcript);

  return (
    <div className="relative h-full w-full bg-[#09090b] text-zinc-100 font-mono flex flex-col justify-between p-4 sm:p-6 overflow-hidden select-none">
      {/* Background Ambient Radial Cyan Aura */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[600px] sm:h-[800px] bg-cyan-950/20 rounded-full blur-[150px] pointer-events-none z-0" />

      {/* Top Header Row: Pure Icon-Only Floating Circular Ring Gauges (NO Numerics, NO Labels, NO Secure Connection Badge) */}
      <div className="relative z-10 flex items-center justify-end w-full shrink-0">
        <div className="flex items-center gap-3.5 px-3 py-1.5 rounded-full bg-zinc-900/40 border border-zinc-800/50 backdrop-blur-md shadow-md">
          {/* RAM Icon Ring Gauge (No Text, No Label) */}
          <IconOnlyProgressRing value={memoryUsage} icon={HardDrive} color="text-cyan-400" />
          
          <span className="w-[1px] h-4 bg-zinc-800/80" />

          {/* CPU Icon Ring Gauge (No Text, No Label) */}
          <IconOnlyProgressRing value={cpuLoad} icon={Cpu} color="text-emerald-400" />
        </div>
      </div>

      {/* Main Center Canvas Section */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto py-1 text-center max-w-4xl mx-auto w-full">
        {/* Bigger Centered Orb Container */}
        <div 
          className="relative flex items-center justify-center mb-2 cursor-pointer touch-none active:scale-95 transition-transform"
          onClick={triggerOrbAction}
          onTouchStart={handleTouchStart}
          title="Click or Hold Spacebar to Speak"
        >
          <div className="absolute w-72 sm:w-[380px] md:w-[440px] h-72 sm:h-[380px] md:h-[440px] rounded-full bg-cyan-500/15 blur-3xl pointer-events-none animate-pulse" />
          <OrbVisualizer
            state={orbState}
            audioLevel={audioLevel}
            checkpointInfo={checkpointInfo}
            onOrbClick={triggerOrbAction}
          />
        </div>

        {/* Dynamic Status Indicator */}
        <div className="mb-2 h-5 flex items-center justify-center">
          <span 
            key={statusText}
            className="text-[11px] font-mono tracking-widest text-cyan-400 uppercase font-bold animate-in fade-in duration-300"
          >
            {statusText}
          </span>
        </div>

        {/* Dynamic Headline vs Expanded Real-Time Live Subtitles & Audio Streaming Area */}
        {!hasInteracted && orbState === "idle" && messages.length === 0 ? (
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-2 font-sans animate-in fade-in duration-300">
            FRIDAY is ready.
          </h1>
        ) : null}

        {/* Real-Time Live Transcript & Streaming System Response Area */}
        <div className="min-h-[60px] max-h-[140px] overflow-y-auto flex items-center justify-center w-full max-w-2xl px-6 py-3 rounded-2xl bg-zinc-900/30 border border-zinc-800/40 backdrop-blur-md mb-2 shadow-inner">
          {orbState === "listening" ? (
            <p className="text-sm sm:text-base font-sans font-medium text-cyan-300 leading-relaxed text-balance animate-in fade-in duration-200">
              {liveTranscript || "Listening... Speak now"}
            </p>
          ) : displaySubtitle ? (
            <p className="text-sm sm:text-base font-sans font-medium text-zinc-100 leading-relaxed text-balance animate-in fade-in duration-200">
              {displaySubtitle}
            </p>
          ) : (
            <p className="text-xs font-mono text-zinc-500 uppercase tracking-wider">
              AWAITING VOICE INPUT OR QUERY...
            </p>
          )}
        </div>

        {/* Telemetry Row */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-[10px] font-mono tracking-widest text-zinc-400 uppercase bg-zinc-900/40 border border-zinc-800/50 px-4 py-1 rounded-full backdrop-blur-sm">
          <span>LATENCY: {latencyMs}MS</span>
          <span className="text-zinc-600">|</span>
          <span>NEURAL REASON: {neuralReasonState}</span>
          <span className="text-zinc-600">|</span>
          <span>CENT TEMP: {centTemp}°C</span>
        </div>
      </div>

      {/* Sleek Capsule Command Bar */}
      <div className="relative z-40 max-w-xl w-full mx-auto shrink-0 pb-1">
        <form onSubmit={handleSend} className="relative flex items-center w-full">
          <div className="w-full bg-[#0d121f]/95 border border-zinc-800/90 rounded-full pl-4 pr-20 py-2.5 flex items-center shadow-2xl backdrop-blur-md">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a command or query..."
              className="w-full bg-transparent text-xs sm:text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none font-sans"
            />
          </div>

          <div className="absolute right-1.5 flex items-center gap-1.5">
            {/* Mic Button */}
            <button
              type="button"
              onClick={triggerOrbAction}
              onTouchStart={handleTouchStart}
              className={`w-8 h-8 rounded-full text-xs font-mono font-bold transition-all flex items-center justify-center ${
                orbState === "listening"
                  ? "bg-red-500/20 text-red-400 border border-red-500/50 animate-pulse"
                  : "bg-zinc-800/90 text-cyan-300 hover:bg-zinc-700 border border-zinc-700/50"
              }`}
              title="Click or Hold Spacebar to Speak"
            >
              <Mic className="w-3.5 h-3.5" />
            </button>

            {/* Send Arrow Button */}
            <button
              type="submit"
              disabled={!inputValue.trim()}
              className="w-8 h-8 rounded-full bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-bold text-sm flex items-center justify-center transition-all shadow-md active:scale-95 disabled:opacity-30 disabled:hover:bg-cyan-400"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default DashboardView;
