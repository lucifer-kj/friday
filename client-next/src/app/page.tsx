"use client";

import React, { useState, useEffect } from "react";
import { StagedFile, OrbInputWidget } from "@/components/OrbInputWidget";
import { OrbVisualizer } from "@/components/OrbVisualizer";
import { TaskChecklistPanel } from "@/components/TaskChecklistPanel";
import { TaskNotificationBanner } from "@/components/TaskNotificationBanner";
import { TaskRecapModal } from "@/components/TaskRecapModal";
import { SystemVitalsPanel } from "@/components/SystemVitalsPanel";
import { TaskCronVisibilityPanel } from "@/components/TaskCronVisibilityPanel";
import { audioTones } from "@/utils/audioTones";
import { useFridaySocket } from "@/hooks/useFridaySocket";
import { Mic, MicOff, Clock, MessageSquareText, Activity, Calendar } from "lucide-react";
import { ChatSidebar } from "@/components/ChatSidebar";

export default function Home() {
  const {
    orbState,
    setOrbState,
    isConnected,
    messages,
    activeTask,
    checkpointInfo,
    sendTurn,
    audioLevel,
    liveTranscript,
    toggleListening,
  } = useFridaySocket();

  const [isMuted, setIsMuted] = useState(false);
  const [isRecapOpen, setIsRecapOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isVitalsOpen, setIsVitalsOpen] = useState(false);
  const [isTaskCronOpen, setIsTaskCronOpen] = useState(false);
  const [statusText, setStatusText] = useState("Idle");

  // Dynamic rotating status text effect
  useEffect(() => {
    if (orbState === "idle") setStatusText("Idle");
    else if (orbState === "listening") setStatusText("Listening...");
    else if (orbState === "processing") setStatusText("Thinking...");
    else if (orbState === "talking") setStatusText("Speaking...");
    else if (orbState === "awaiting_confirmation") setStatusText("Awaiting Checkpoint Approval...");
  }, [orbState]);

  const handleSendMessage = (payload: {
    text: string;
    attachments: StagedFile[];
    isLongContent: boolean;
    combinedPrompt: string;
  }) => {
    sendTurn(payload.combinedPrompt);
  };

  return (
    <div className="flex flex-col flex-1 h-screen bg-[#09090b] text-zinc-100 font-sans selection:bg-amber-500/20 selection:text-amber-400 overflow-hidden relative">
      {/* Executive Header Bar */}
      <header className="flex items-center justify-between px-6 py-3.5 border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-md z-40 relative">
        <div className="flex items-center gap-3">
          <div
            className={`w-3 h-3 rounded-full ${
              isConnected ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)] animate-pulse" : "bg-amber-500"
            }`}
          />
          <span className="font-mono text-xl font-extrabold tracking-widest text-[#fafafa] drop-shadow-sm">
            FRIDAY
          </span>
        </div>

        {/* Action Badges */}
        <div className="flex items-center gap-2.5 text-xs font-mono">
          {activeTask && (
            <button
              type="button"
              onClick={() => setIsTaskCronOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all animate-pulse"
            >
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Task Active ({activeTask.elapsedSeconds}s)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsVitalsOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white transition-all"
          >
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>System Vitals</span>
          </button>

          <button
            type="button"
            onClick={() => setIsTaskCronOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white transition-all"
          >
            <Calendar className="w-3.5 h-3.5 text-amber-400" />
            <span>Tasks & Cron</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsMuted((prev) => {
                const next = !prev;
                audioTones.setMuted(next);
                return next;
              });
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all ${
              isMuted
                ? "bg-red-950/60 border-red-500/50 text-red-400"
                : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700"
            }`}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5 text-red-400" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
            <span>{isMuted ? "Voice Muted" : "Voice Active"}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white transition-all"
          >
            <MessageSquareText className="w-3.5 h-3.5 text-cyan-400" />
            <span>Chat Log</span>
          </button>
        </div>
      </header>

      {/* Top Banner Overlays */}
      <div className="absolute top-16 left-0 right-0 z-30 pointer-events-none flex flex-col items-center gap-2">
        {activeTask && (
          <div className="pointer-events-auto">
            <TaskNotificationBanner
              taskTitle={activeTask.title}
              elapsedSeconds={activeTask.elapsedSeconds}
              isOverrun={activeTask.isOverrun}
              onOpenRecap={() => setIsTaskCronOpen(true)}
            />
          </div>
        )}
      </div>

      {/* System Vitals Panel Modal */}
      <SystemVitalsPanel
        isOpen={isVitalsOpen}
        onClose={() => setIsVitalsOpen(false)}
      />

      {/* Task & Cron Visibility Panel Modal */}
      <TaskCronVisibilityPanel
        isOpen={isTaskCronOpen}
        onClose={() => setIsTaskCronOpen(false)}
        activeTask={activeTask}
      />

      {/* Click-to-Recap Task State Modal */}
      {activeTask && (
        <TaskRecapModal
          isOpen={isRecapOpen}
          onClose={() => setIsRecapOpen(false)}
          taskId={activeTask.taskId}
          taskTitle={activeTask.title}
          elapsedSeconds={activeTask.elapsedSeconds}
          steps={activeTask.steps}
        />
      )}

      {/* Main Voice UI Centered Canvas */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 overflow-hidden relative">
        <div className="flex flex-col items-center justify-center -mt-12 max-w-2xl w-full text-center px-4">
          <OrbVisualizer
            state={orbState}
            audioLevel={audioLevel}
            checkpointInfo={checkpointInfo}
            onOrbClick={toggleListening}
          />
          
          {/* Dynamic Status Text */}
          <div className="mt-6 h-6 flex items-center justify-center">
            <span 
              key={statusText}
              className="text-xs font-mono tracking-widest text-zinc-500 uppercase animate-in fade-in slide-in-from-bottom-2 duration-300 select-none"
            >
              {statusText}
            </span>
          </div>

          {/* Subtitles / Live Captions directly beneath Orb */}
          <div className="mt-4 min-h-[70px] max-h-[120px] overflow-y-auto flex items-center justify-center w-full px-4">
            {orbState === "listening" ? (
              <p className="text-base font-sans font-medium text-cyan-300 leading-relaxed max-w-xl text-balance animate-in fade-in duration-300">
                {liveTranscript || "Listening... Speak now"}
              </p>
            ) : messages.length > 0 ? (
              <p className="text-base font-sans font-medium text-zinc-200 leading-relaxed max-w-xl text-balance animate-in fade-in duration-300">
                {messages[messages.length - 1].text}
              </p>
            ) : null}
          </div>
        </div>

        {/* Floating Task Progress Panel if active */}
        {activeTask && (
          <div className="absolute right-8 top-1/2 -translate-y-1/2 max-w-sm w-full animate-in slide-in-from-right fade-in duration-500 hidden lg:block">
            <TaskChecklistPanel
              taskId={activeTask.taskId}
              taskTitle={activeTask.title}
              steps={activeTask.steps}
            />
          </div>
        )}
      </main>

      {/* Slide-out Sidebar for Chat History */}
      <ChatSidebar 
        isOpen={isSidebarOpen} 
        onClose={() => setIsSidebarOpen(false)} 
        messages={messages} 
      />

      {/* Bottom Left Solar System Widget */}
      <OrbInputWidget onSendMessage={handleSendMessage} disabled={orbState === "processing"} />
    </div>
  );
}
