"use client";

import React, { useState } from "react";
import { useFridaySocket } from "@/hooks/useFridaySocket";
import { SidebarNav } from "@/components/SidebarNav";
import DashboardView from "@/components/views/DashboardView";
import SystemVitalsView from "@/components/views/SystemVitalsView";
import VoiceLabView from "@/components/views/VoiceLabView";
import TasksView from "@/components/views/TasksView";
import CronCalendarView from "@/components/views/CronCalendarView";
import SettingsView from "@/components/views/SettingsView";
import LogsView from "@/components/views/LogsView";
import { CheckpointToast } from "@/components/CheckpointToast";

export default function Home() {
const {
     orbState,
     setOrbState,
     isConnected,
     messages,
     activeTask,
     checkpointInfo,
     smartApproval,
     sendTurn,
     cancelStream,
     dismissSmartApproval,
     audioLevel,
     liveTranscript,
     toggleListening,
     isContinuousMode,
     toggleContinuousMode,
     proactiveBriefing,
     dismissBriefing,
   } = useFridaySocket();

  const [activeTab, setActiveTab] = useState("DASHBOARD");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const handleSendMessage = (text: string) => {
    sendTurn(text);
  };

  return (
    <div className="flex flex-col md:flex-row h-dvh w-dvw bg-[#09090b] text-zinc-100 font-mono selection:bg-cyan-500/20 selection:text-cyan-400 overflow-hidden select-none">
      {/* Responsive Collapsible Left Sidebar / Mobile Drawer */}
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      {/* Main View Container (Full height flex-1) */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#09090b] relative">
        {activeTab === "DASHBOARD" && (
<DashboardView
             orbState={orbState}
             audioLevel={audioLevel}
             checkpointInfo={checkpointInfo}
             smartApproval={smartApproval}
             onOrbClick={toggleListening}
             onCancelStream={cancelStream}
             onDismissSmartApproval={dismissSmartApproval}
             liveTranscript={liveTranscript}
             messages={messages}
             onSendMessage={handleSendMessage}
             activeTask={activeTask}
             isConnected={isConnected}
             isContinuousMode={isContinuousMode}
             onToggleContinuousMode={toggleContinuousMode}
             proactiveBriefing={proactiveBriefing}
             onDismissBriefing={dismissBriefing}
           />
        )}

        {activeTab === "SYSTEM VITALS" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <SystemVitalsView />
          </div>
        )}

        {activeTab === "VOICE LAB" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <VoiceLabView />
          </div>
        )}

        {activeTab === "TASKS" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <TasksView />
          </div>
        )}

        {activeTab === "CRON CALENDAR" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <CronCalendarView />
          </div>
        )}

        {activeTab === "SETTINGS" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <SettingsView />
          </div>
        )}

        {activeTab === "LOGS" && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <LogsView messages={messages} />
          </div>
        )}

        {activeTab === "SUPPORT" && (
          <div className="flex-1 p-6 sm:p-8 font-mono text-zinc-300 space-y-6 max-w-3xl overflow-y-auto">
            <div className="border-b border-zinc-800 pb-4">
              <span className="text-xs text-zinc-500 uppercase tracking-widest">[SUPPORT & DOCUMENTATION]</span>
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-100 mt-1">FRIDAY EXECUTIVE SUPPORT</h1>
            </div>

            <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-3 text-xs">
              <div className="text-cyan-400 font-bold">SYSTEM OVERVIEW</div>
              <p className="text-zinc-400 leading-relaxed">
                FRIDAY is an autonomous voice-first AI assistant engine built for low-latency voice streaming, hybrid semantic memory, and safe step-by-step tool execution.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-2">
                <span className="text-zinc-500 uppercase font-bold">[VOICE STREAM ENGINE]</span>
                <p className="text-zinc-400">Piper TTS in-memory synthesis with chunk boundary streaming.</p>
              </div>

              <div className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl space-y-2">
                <span className="text-zinc-500 uppercase font-bold">[CRISIS SAFETY GATE]</span>
                <p className="text-zinc-400">Top-of-pipeline regex classification with immediate lifeline referral.</p>
              </div>
            </div>

            <div className="pt-4 text-xs text-zinc-500">
              BUILD: FRIDAY 2.0-EXEC | ENDPOINT: http://127.0.0.1:8000/ | TAILNET ACTIVE
            </div>
          </div>
        )}

        {/* Global Checkpoint Toast - renders above all views */}
        <CheckpointToast checkpointInfo={checkpointInfo} />
      </main>
    </div>
  );
}
