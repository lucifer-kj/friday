"use client";

import React, { useState } from "react";
import { OrbVisualizer, OrbState, CheckpointInfo } from "../OrbVisualizer";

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

export function DashboardView({
  orbState = "idle",
  audioLevel = 0,
  checkpointInfo = null,
  onOrbClick,
  transcript = "System initialized and awaiting command...",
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
  const [micActive, setMicActive] = useState(isMicActive);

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

  const toggleMicHandler = () => {
    setMicActive(!micActive);
    if (onToggleMic) {
      onToggleMic();
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#09090b] text-zinc-100 font-sans flex flex-col justify-between p-6 sm:p-10 overflow-hidden select-none">
      {/* Background Subtle Ambient Aura */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[650px] bg-cyan-950/20 rounded-full blur-[130px] pointer-events-none" />

      {/* Top Header Row */}
      <div className="relative z-10 flex items-start justify-between w-full">
        {/* Top Left Badge */}
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900/60 border border-zinc-800/60 backdrop-blur-md shadow-sm">
          <span className="text-emerald-400 text-xs font-mono tracking-widest uppercase">
            ● SECURE CONNECTION
          </span>
        </div>

        {/* Top Right Floating Card: SYSTEM VITALS */}
        <div className="w-72 bg-zinc-900/50 border border-zinc-800/70 rounded-2xl p-4 backdrop-blur-md shadow-xl space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between border-b border-zinc-800/60 pb-2">
            <span className="font-bold tracking-wider uppercase text-zinc-300">
              SYSTEM VITALS
            </span>
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
          </div>

          {/* Memory Usage Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-zinc-400">
              <span>Memory Usage</span>
              <span className="text-zinc-200">{memoryUsage}%</span>
            </div>
            <div className="w-full bg-zinc-950 rounded-full h-1.5 overflow-hidden border border-zinc-800/80">
              <div
                className="bg-cyan-500 h-full transition-all duration-500"
                style={{ width: `${memoryUsage}%` }}
              />
            </div>
          </div>

          {/* CPU Load Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-zinc-400">
              <span>CPU Load</span>
              <span className="text-zinc-200">{cpuLoad}%</span>
            </div>
            <div className="w-full bg-zinc-950 rounded-full h-1.5 overflow-hidden border border-zinc-800/80">
              <div
                className="bg-cyan-400 h-full transition-all duration-500"
                style={{ width: `${cpuLoad}%` }}
              />
            </div>
          </div>

          {/* OPTIMIZE RESOURCES Button */}
          <button
            type="button"
            onClick={onOptimizeResources}
            className="w-full py-2 mt-1 rounded-xl bg-zinc-800/80 hover:bg-zinc-700/80 text-zinc-200 text-[11px] font-semibold tracking-wider uppercase transition-all border border-zinc-700/50 active:scale-[0.98]"
          >
            OPTIMIZE RESOURCES
          </button>
        </div>
      </div>

      {/* Main Center Section */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto py-6 text-center max-w-3xl mx-auto w-full">
        {/* Centered Orb Container with ambient cyan radial glow */}
        <div className="relative flex items-center justify-center mb-4">
          <div className="absolute w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none animate-pulse" />
          <OrbVisualizer
            state={orbState}
            audioLevel={audioLevel}
            checkpointInfo={checkpointInfo}
            onOrbClick={onOrbClick}
          />
        </div>

        {/* Live Transcript or Latest Assistant Message Under the Orb */}
        {transcript && (
          <div className="mb-6 max-w-lg px-4 py-2 rounded-2xl bg-zinc-900/40 border border-zinc-800/50 backdrop-blur-md text-xs font-mono text-cyan-200/90 text-center leading-relaxed">
            {transcript}
          </div>
        )}

        {/* Headline */}
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white mb-2 font-sans">
          FRIDAY is ready.
        </h1>
        <p className="text-lg sm:text-xl text-zinc-400 font-light mb-6">
          How can I assist you today?
        </p>

        {/* Telemetry Row */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs font-mono tracking-widest text-zinc-400 uppercase bg-zinc-900/30 border border-zinc-800/40 px-5 py-2 rounded-full backdrop-blur-sm">
          <span>LATENCY: {latencyMs}MS</span>
          <span className="text-zinc-600">|</span>
          <span>NEURAL REASON: {neuralReasonState}</span>
          <span className="text-zinc-600">|</span>
          <span>CENT TEMP: {centTemp}°C</span>
        </div>
      </div>

      {/* Bottom Command Bar */}
      <div className="relative z-10 max-w-2xl w-full mx-auto space-y-3">
        {/* Prompt Suggestion Pill */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => handleSuggestionClick("SUMMARIZE MY ACTIVE TASKS FOR THE WEEK")}
            className="text-[11px] font-mono tracking-wider text-zinc-400 hover:text-cyan-300 bg-zinc-900/60 hover:bg-zinc-800/60 border border-zinc-800/80 px-4 py-1.5 rounded-full transition-all duration-200 active:scale-[0.98]"
          >
            TRY: &quot;SUMMARIZE MY ACTIVE TASKS FOR THE WEEK&quot;
          </button>
        </div>

        {/* Minimal Text Input Field with Mic & Send Buttons */}
        <form onSubmit={handleSend} className="relative flex items-center w-full">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Type a message or command..."
            className="w-full bg-zinc-900/80 border border-zinc-800/90 rounded-full pl-5 pr-28 py-3.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-600 focus:ring-1 focus:ring-zinc-600 transition-all font-sans"
          />

          <div className="absolute right-2 flex items-center gap-1.5">
            {/* Voice Microphone Toggle Button */}
            <button
              type="button"
              onClick={toggleMicHandler}
              className={`px-3 py-1.5 rounded-full text-xs font-mono font-medium transition-all ${
                micActive
                  ? "bg-red-500/20 text-red-400 border border-red-500/50"
                  : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 border border-zinc-700/50"
              }`}
            >
              {micActive ? "MIC ON" : "MIC OFF"}
            </button>

            {/* Send Button */}
            <button
              type="submit"
              disabled={!inputValue.trim()}
              className="px-3.5 py-1.5 rounded-full bg-zinc-100 hover:bg-white text-zinc-950 font-mono text-xs font-bold transition-all disabled:opacity-40 disabled:hover:bg-zinc-100"
            >
              -&gt;
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default DashboardView;
