"use client";

import React, { useEffect, useState } from "react";
import { X, Activity, Server, Cpu, HardDrive, Zap } from "lucide-react";

export interface SystemVitalsData {
  status: string;
  uptime: number;
  cpu_percent: number;
  ram: {
    total_mb: number | null;
    available_mb: number | null;
    used_mb: number | null;
    percent: number | null;
  };
  services: {
    uvicorn: string;
    llama_server: string;
    groq: string;
  };
  active_task_count: number;
}

export interface SystemVitalsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SystemVitalsPanel({ isOpen, onClose }: SystemVitalsPanelProps) {
  const [vitals, setVitals] = useState<SystemVitalsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const fetchVitals = async () => {
      try {
        const res = await fetch("/status");
        if (res.ok) {
          const data = await res.json();
          setVitals(data);
          setError(null);
        } else {
          setError("Failed to fetch server vitals.");
        }
      } catch (err) {
        setError("Network error fetching status.");
      }
    };

    fetchVitals();
    const interval = setInterval(fetchVitals, 5000);
    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] transition-opacity" 
        onClick={onClose} 
      />

      {/* Modal / Sliding Panel */}
      <div className="fixed top-16 right-6 w-80 bg-[#09090b]/95 border border-zinc-800/90 rounded-2xl shadow-2xl z-[70] p-4 text-zinc-100 font-sans space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-mono font-bold tracking-wider uppercase text-zinc-200">System Vitals</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error ? (
          <div className="text-xs font-mono text-red-400 p-2 bg-red-950/30 rounded-lg border border-red-900/50">
            {error}
          </div>
        ) : !vitals ? (
          <div className="text-xs font-mono text-zinc-500 animate-pulse p-4 text-center">
            Querying server health endpoint...
          </div>
        ) : (
          <div className="space-y-4 text-xs font-mono">
            {/* RAM Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-cyan-400" /> RAM Usage
                </span>
                <span className="text-zinc-200">
                  {vitals.ram.used_mb ? (vitals.ram.used_mb / 1024).toFixed(1) : 0} GB /{" "}
                  {vitals.ram.total_mb ? (vitals.ram.total_mb / 1024).toFixed(1) : 0} GB ({vitals.ram.percent || 0}%)
                </span>
              </div>
              <div className="w-full bg-zinc-900 rounded-full h-2 overflow-hidden border border-zinc-800">
                <div 
                  className="bg-cyan-500 h-full transition-all duration-500" 
                  style={{ width: `${vitals.ram.percent || 0}%` }}
                />
              </div>
            </div>

            {/* CPU Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-amber-400" /> CPU Load
                </span>
                <span className="text-zinc-200">{vitals.cpu_percent.toFixed(1)}%</span>
              </div>
              <div className="w-full bg-zinc-900 rounded-full h-2 overflow-hidden border border-zinc-800">
                <div 
                  className="bg-amber-500 h-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, vitals.cpu_percent)}%` }}
                />
              </div>
            </div>

            {/* Services Status */}
            <div className="space-y-2 pt-2 border-t border-zinc-800/80">
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider">Services Status</div>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2 bg-zinc-900/80 rounded-xl border border-zinc-800 flex flex-col items-center">
                  <span className="text-[10px] text-zinc-400">uvicorn</span>
                  <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> UP
                  </span>
                </div>

                <div className="p-2 bg-zinc-900/80 rounded-xl border border-zinc-800 flex flex-col items-center">
                  <span className="text-[10px] text-zinc-400">qwen 1.5b</span>
                  <span className={`text-[11px] font-bold flex items-center gap-1 mt-0.5 ${
                    vitals.services.llama_server === "up" ? "text-emerald-400" : "text-amber-400"
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      vitals.services.llama_server === "up" ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                    }`} />
                    {vitals.services.llama_server.toUpperCase()}
                  </span>
                </div>

                <div className="p-2 bg-zinc-900/80 rounded-xl border border-zinc-800 flex flex-col items-center">
                  <span className="text-[10px] text-zinc-400">groq 70b</span>
                  <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> UP
                  </span>
                </div>
              </div>
            </div>

            {/* Active Tasks & Uptime Footer */}
            <div className="flex justify-between items-center text-[10px] text-zinc-500 pt-2 border-t border-zinc-800/80">
              <span className="flex items-center gap-1 text-zinc-400">
                <Zap className="w-3 h-3 text-amber-400" /> Active Tasks: {vitals.active_task_count}
              </span>
              <span>Uptime: {Math.floor(vitals.uptime / 3600)}h {Math.floor((vitals.uptime % 3600) / 60)}m</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
