"use client";

import React, { useState, useEffect, useRef } from "react";
import { Mic, ArrowRight, HardDrive, Cpu, Square, Pause, Repeat } from "lucide-react";
import { OrbVisualizer, OrbState } from "@/components/OrbVisualizer";
import { LumaSpin } from "@/components/ui/luma-spin";
import ProactiveBriefingBanner from "@/components/ProactiveBriefingBanner";
import type { CheckpointInfo } from "@/components/CheckpointToast";

export interface DashboardViewProps {
   orbState?: OrbState;
   audioLevel?: number;
   checkpointInfo?: CheckpointInfo | null;
   smartApproval?: {
     taskId: number | string;
     title: string;
     steps: string[];
     summary: string;
     onConfirm: () => void;
     onCancel: () => void;
   } | null;
   onOrbClick?: () => void;
   onCancelStream?: () => void;
   onDismissSmartApproval?: () => void;
   transcript?: string;
   liveTranscript?: string;
   messages?: Array<{ id: string; sender: "user" | "friday"; text: string; timestamp: string }>;
   onSendMessage?: (text: string) => void;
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
   isContinuousMode?: boolean;
   onToggleContinuousMode?: () => void;
   proactiveBriefing?: { id: string; headline: string; topic?: string } | null;
   onDismissBriefing?: () => void;
 }

interface IconOnlyProgressRingProps {
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

function IconOnlyProgressRing({ value, icon: Icon, color }: IconOnlyProgressRingProps) {
  const size = 32;
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center w-8 h-8" title={`System metric: ${value}%`}>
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
   smartApproval = null,
   onOrbClick,
   onCancelStream,
   onDismissSmartApproval,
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
   isContinuousMode = false,
   onToggleContinuousMode,
   proactiveBriefing = null,
   onDismissBriefing,
 }: DashboardViewProps) {
  const [inputValue, setInputValue] = useState("");
  const [statusText, setStatusText] = useState("IDLE");
  const [hasInteracted, setHasInteracted] = useState(false);
  const [thinkingText, setThinkingText] = useState("Thinking...");
  const spacePressed = useRef(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const thinkingOptions = [
    "Thinking...",
    "Searching the web...",
    "Strategizing a plan...",
    "Analyzing...",
    "Working on it...",
  ];

  useEffect(() => {
    if (orbState !== "processing") return;
    let idx = 0;
    setThinkingText(thinkingOptions[0]);
    const interval = setInterval(() => {
      idx = (idx + 1) % thinkingOptions.length;
      setThinkingText(thinkingOptions[idx]);
    }, 2500);
    return () => clearInterval(interval);
  }, [orbState]);

  // Incremental word-by-word reveal states
  const [displayedText, setDisplayedText] = useState("");
  const targetTextRef = useRef("");
  const revealIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

  const handleTouchStart = (e: React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
    triggerOrbAction();
  };

  // Get the last FRIDAY message (streaming token-by-token)
  const lastFridayMsg = [...messages].reverse().find((m) => m.sender === "friday");
  // Get the last user message
  const lastUserMsg = [...messages].reverse().find((m) => m.sender === "user");

  // Sync displayedText with incremental reveal when speaking
  useEffect(() => {
    const targetText = lastFridayMsg?.text || "";
    targetTextRef.current = targetText;

    if (orbState !== "talking") {
      // If not talking (idle, thinking, listening), reveal in full immediately
      if (revealIntervalRef.current) {
        clearInterval(revealIntervalRef.current);
        revealIntervalRef.current = null;
      }
      setDisplayedText(targetText);
      return;
    }

    // Split words
    const targetWords = targetText.split(" ");
    const currentWords = displayedText.split(" ");

    // If target text is new or shorter than what we display, reset to first word
    if (!targetText.startsWith(displayedText) || displayedText === "") {
      setDisplayedText(targetWords[0] || "");
    }

    if (revealIntervalRef.current) {
      clearInterval(revealIntervalRef.current);
    }

    revealIntervalRef.current = setInterval(() => {
      setDisplayedText((prev) => {
        const prevWords = prev ? prev.split(" ") : [];
        const wordsList = targetTextRef.current.split(" ");

        if (prevWords.length >= wordsList.length) {
          if (revealIntervalRef.current) {
            clearInterval(revealIntervalRef.current);
            revealIntervalRef.current = null;
          }
          return targetTextRef.current;
        }

        // Reveal the next word
        const nextWords = wordsList.slice(0, prevWords.length + 1);
        return nextWords.join(" ");
      });
    }, 220); // speaking reveal rate matching voice streaming WPM

    return () => {
      if (revealIntervalRef.current) {
        clearInterval(revealIntervalRef.current);
      }
    };
  }, [lastFridayMsg?.text, orbState]);

  // Auto-scroll long response containers to the bottom as text reveal progresses
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [displayedText]);

  const isResponseLarge = displayedText && (displayedText.length > 120 || displayedText.includes("\n"));

  return (
    <div className="relative h-full w-full bg-[#09090b] text-[#fafafa] font-sans flex flex-col overflow-hidden select-none">
      {/* Background Ambient Radial Cyan Aura */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[600px] sm:h-[800px] bg-cyan-950/15 rounded-full blur-[150px] pointer-events-none z-0" />

      {/* ═══ TOP ROW: bare vitals rings ═══ */}
      <div className="relative z-10 flex items-center justify-end px-8 pt-6 pb-2 shrink-0">
        <div className="flex items-center gap-3">
          <IconOnlyProgressRing value={memoryUsage} icon={HardDrive} color="text-cyan-400" />
          <IconOnlyProgressRing value={cpuLoad} icon={Cpu} color="text-[#a7e5d3]" />
        </div>
      </div>

      {/* ═══ CENTER CANVAS: Orb + Status + Transcript ═══ */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 min-h-0">
        {/* Orb */}
        <div
          className={`relative flex items-center justify-center cursor-pointer active:scale-[0.97] transition-all duration-300 ${
            isHomeState ? "mb-8 w-72 sm:w-96 h-72 sm:h-96" : "mb-2 w-40 sm:w-48 h-40 sm:h-48"
          }`}
          onClick={triggerOrbAction}
          title="Click or Hold Spacebar to Speak"
        >
          <div
            className={`absolute rounded-full bg-cyan-500/10 blur-3xl pointer-events-none animate-pulse transition-all duration-300 ${
              isHomeState
                ? "w-72 sm:w-[380px] md:w-[440px] h-72 sm:h-[380px] md:h-[440px]"
                : "w-32 sm:w-40 h-32 sm:h-40"
            }`}
          />
<OrbVisualizer
             state={orbState}
             audioLevel={audioLevel}
             onOrbClick={triggerOrbAction}
           />
        </div>

        {/* Status Indicator */}
        <div className="mb-3 flex items-center justify-center">
          <span
            key={statusText}
            className="text-[11px] font-sans tracking-widest text-[#a8c8e8] uppercase font-semibold"
          >
            {statusText}
          </span>
        </div>

        {/* HOME STATE: "Friday is ready." headline */}
        {isHomeState && (
          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-light tracking-tight text-white mb-6">
            Friday is ready.
          </h1>
        )}

        {/* ACTIVE STATE: Beautifully Centered Transcription Flow */}
        {!isHomeState && (
          <div className="w-full max-w-xl flex flex-col items-center justify-center text-center px-4 mb-4 min-h-0">
            {/* User query context wrapping cleanly without middle truncation */}
            {lastUserMsg && (
              <div className="text-[11px] font-sans text-zinc-500 tracking-wider mb-2 w-full max-w-md sm:max-w-xl text-center px-6 leading-relaxed break-words whitespace-normal select-text">
                "{lastUserMsg.text}"
              </div>
            )}

            {/* Main Streaming Transcription area */}
            <div className="min-h-[48px] flex items-center justify-center w-full min-h-0">
              {orbState === "processing" ? (
                <div className="flex flex-col items-center gap-3 py-3">
                  <LumaSpin size={65} />
                  <span className="text-sm font-serif font-light text-[#a8c8e8] tracking-wide">
                    {thinkingText}
                  </span>
                </div>
              ) : orbState === "listening" ? (
                <p className="text-lg sm:text-xl font-serif font-light text-[#a8c8e8] leading-relaxed text-balance">
                  {liveTranscript || "Listening... Speak now"}
                </p>
              ) : displayedText ? (
                isResponseLarge ? (
                  /* Contained, smaller-font frosted glass box for large text outputs to prevent overlay */
                  <div
                    ref={scrollContainerRef}
                    className="w-full max-h-[140px] overflow-y-auto px-4 py-3 bg-white/5 border border-white/5 backdrop-blur-md rounded-xl text-left select-text scrollbar-thin scrollbar-thumb-zinc-800 text-xs sm:text-sm text-zinc-200 leading-relaxed italic"
                  >
                    {displayedText}
                  </div>
                ) : (
                  <p className="text-xl sm:text-2xl font-serif font-light text-zinc-100 leading-relaxed text-balance italic">
                    "{displayedText}"
                  </p>
                )
              ) : null}
            </div>
          </div>
        )}

        {/* Telemetry Row - Wrapped in subtle pill badges for scannability */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mb-4 shrink-0 font-mono text-[10px] tracking-wider text-zinc-400">
          <div className="px-3 py-1 bg-white/5 border border-white/10 rounded-full backdrop-blur-md flex items-center gap-1.5 shadow-sm">
            <span className="text-zinc-500 uppercase font-semibold">LATENCY</span>
            <span className="text-zinc-200 font-bold">{latencyMs}MS</span>
          </div>
          <div className="px-3 py-1 bg-white/5 border border-white/10 rounded-full backdrop-blur-md flex items-center gap-1.5 shadow-sm">
            <span className="text-zinc-500 uppercase font-semibold">NEURAL REASON</span>
            <span className="text-zinc-200 font-bold">{neuralReasonState}</span>
          </div>
          <div className="px-3 py-1 bg-white/5 border border-white/10 rounded-full backdrop-blur-md flex items-center gap-1.5 shadow-sm">
            <span className="text-zinc-500 uppercase font-semibold">CENT TEMP</span>
            <span className="text-zinc-200 font-bold">{centTemp}°C</span>
          </div>
        </div>
      </div>

      {/* Interactive Approval Gate & Proactive Briefing Overlay */}
      <div className="relative z-50 max-w-xl w-full mx-auto px-6 mb-2 space-y-2 shrink-0">
        {proactiveBriefing && (
          <ProactiveBriefingBanner
            briefing={proactiveBriefing}
            onAskDetails={(topic) => {
              if (onSendMessage) onSendMessage(`Can you give me the details on ${topic || "this update"}?`);
              if (onDismissBriefing) onDismissBriefing();
            }}
            onDismiss={() => onDismissBriefing && onDismissBriefing()}
          />
)}

         {/* Smart Approval Banner for complex multi-step tasks */}
         {smartApproval && (
           <div className="w-full max-w-xl mx-auto p-4 bg-zinc-900/90 border border-cyan-500/30 rounded-2xl shadow-xl backdrop-blur-xl animate-in fade-in slide-in-from-top-3 duration-300 space-y-3">
             <div className="flex items-center gap-3">
               <LumaSpin size={40} />
               <div className="min-w-0">
                 <div className="text-[10px] font-mono tracking-widest text-cyan-400 uppercase font-semibold">
                   Approval Required
                 </div>
                 <p className="text-xs text-white font-medium truncate mt-0.5">
                   {smartApproval.title}
                 </p>
               </div>
             </div>
             <p className="text-[11px] text-zinc-400 leading-relaxed font-sans px-1">
               {smartApproval.summary}
             </p>
             <div className="flex items-center justify-between">
               <span className="text-[10px] font-mono text-zinc-500 animate-pulse">
                 Listening for approval...
               </span>
               <div className="flex gap-2">
                 <button
                   onClick={() => {
                     if (smartApproval.onCancel) smartApproval.onCancel();
                     if (onDismissSmartApproval) onDismissSmartApproval();
                   }}
                   className="px-3 py-1.5 bg-white/5 hover:bg-red-500/20 hover:text-red-400 border border-white/10 hover:border-red-500/40 text-zinc-300 text-[10px] font-semibold uppercase tracking-wider rounded-full transition-all"
                 >
                   Deny
                 </button>
                 <button
                   onClick={() => {
                     if (smartApproval.onConfirm) smartApproval.onConfirm();
                     if (onDismissSmartApproval) onDismissSmartApproval();
                   }}
                   className="px-3 py-1.5 bg-white text-zinc-950 hover:bg-zinc-200 text-[10px] font-semibold uppercase tracking-wider rounded-full transition-all"
                 >
                   Approve
                 </button>
               </div>
             </div>
           </div>
         )}
       </div>

      {/* ═══ BOTTOM: Sleek Capsule Command Bar (Dark glassmorphism style) ═══ */}
      <div className="relative z-40 max-w-xl w-full mx-auto shrink-0 px-6 pb-6 pt-2">
        <form onSubmit={handleSend} className="relative flex items-center w-full">
          <div className="w-full bg-[#121217]/80 border border-white/15 rounded-full pl-5 pr-28 py-3 flex items-center shadow-2xl backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a command or query..."
              className="w-full bg-transparent text-sm text-zinc-100 placeholder-[#777169] focus:outline-none font-sans"
            />
          </div>

          <div className="absolute right-2 flex items-center gap-1.5">
            {onToggleContinuousMode && (
              <button
                type="button"
                onClick={onToggleContinuousMode}
                className={`w-9 h-9 rounded-full transition-all flex items-center justify-center ${
                  isContinuousMode
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm"
                    : "bg-white/5 text-zinc-400 hover:bg-white/10"
                }`}
                title={isContinuousMode ? "Continuous Hands-Free Mode ON" : "Turn ON Continuous Hands-Free Mode"}
              >
                <Repeat className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={triggerOrbAction}
              className={`w-9 h-9 rounded-full transition-all flex items-center justify-center ${
                orbState === "listening"
                  ? "bg-red-500/20 text-red-400 border border-red-500/50 animate-pulse"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
              title="Click or Hold Spacebar to Speak"
            >
              <Mic className="w-4 h-4" />
            </button>

            {orbState === "processing" || orbState === "talking" ? (
              <button
                type="button"
                onClick={onCancelStream}
                className="w-9 h-9 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-all shadow-md active:scale-95 animate-pulse"
                title="Cancel Streaming"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : orbState === "listening" ? (
              <button
                type="button"
                onClick={triggerOrbAction}
                className="w-9 h-9 rounded-full bg-red-500/20 text-red-400 border border-red-500/50 animate-pulse flex items-center justify-center transition-all"
                title="Stop Listening"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputValue.trim()}
                className="w-9 h-9 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 flex items-center justify-center transition-all shadow-md active:scale-95 disabled:opacity-30 disabled:hover:bg-white"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default DashboardView;
