"use client";

import React, { useState, useEffect } from "react";
import { StagedFile, OrbInputWidget } from "@/components/OrbInputWidget";
import { OrbVisualizer } from "@/components/OrbVisualizer";
import { TaskChecklistPanel } from "@/components/TaskChecklistPanel";
import { TaskNotificationBanner } from "@/components/TaskNotificationBanner";
import { TaskRecapModal } from "@/components/TaskRecapModal";
import { audioTones } from "@/utils/audioTones";
import { useFridaySocket } from "@/hooks/useFridaySocket";
import { Mic, MicOff, Clock, MessageSquareText } from "lucide-react";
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
  } = useFridaySocket();

  const [isMuted, setIsMuted] = useState(false);
  const [isRecapOpen, setIsRecapOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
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
      {/* Clean Executive Header Bar */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md z-40 relative">
        <div className="flex items-center gap-3">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              isConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
            }`}
          />
          <span className="font-mono text-base font-bold tracking-wider text-zinc-100">FRIDAY</span>
        </div>

        {/* Action Badges */}
        <div className="flex items-center gap-3 text-xs font-mono">
          {activeTask && (
            <button
              type="button"
              onClick={() => setIsRecapOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all animate-pulse"
            >
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Task Active ({activeTask.elapsedSeconds}s)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsMuted((prev) => {
                const next = !prev;
                audioTones.setMuted(next);
                return next;
              });
            }}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border transition-all ${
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
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white transition-all"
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
              onOpenRecap={() => setIsRecapOpen(true)}
            />
          </div>
        )}
      </div>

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
        <div className="flex flex-col items-center justify-center -mt-16">
          <OrbVisualizer
            state={orbState}
            audioLevel={audioLevel}
            checkpointInfo={checkpointInfo}
            onOrbClick={() => {
              if (orbState === "idle") setOrbState("listening");
              else setOrbState("idle");
            }}
          />
          
          {/* Dynamic Status Text */}
          <div className="mt-8 h-8 flex items-center justify-center">
            <span 
              key={statusText}
              className="text-sm font-mono tracking-widest text-zinc-500 animate-in fade-in slide-in-from-bottom-2 duration-500"
            >
              {statusText}
            </span>
          </div>
        </div>

        {/* Floating Task Progress Panel if active (absolutely positioned off to right) */}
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
