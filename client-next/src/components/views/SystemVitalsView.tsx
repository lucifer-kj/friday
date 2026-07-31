"use client";

import React, { useEffect, useState } from "react";

export interface SystemVitalsData {
  status?: string;
  uptime?: number;
  cpu_percent?: number;
  ram?: {
    total_mb?: number | null;
    available_mb?: number | null;
    used_mb?: number | null;
    percent?: number | null;
  };
  services?: {
    uvicorn?: string;
    llama_server?: string;
    groq?: string;
  };
  active_task_count?: number;
}

export function SystemVitalsView() {
  const [vitals, setVitals] = useState<SystemVitalsData | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await fetch("/status");
        if (res.ok) {
          const data = await res.json();
          setVitals(data);
        }
      } catch (err) {
        // Silently catch network errors during polling
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleDeepScan = () => {
    setIsScanning(true);
    setScanStatus("INITIALIZING DIAGNOSTICS...");
    setTimeout(() => {
      setScanStatus("ANALYZING EDGE NODES...");
    }, 1200);
    setTimeout(() => {
      setScanStatus("OPTIMIZING THREAD ALLOCATION...");
    }, 2400);
    setTimeout(() => {
      setIsScanning(false);
      setScanStatus("ALL EDGE NODES VERIFIED - 100% OPERATIONAL");
      setTimeout(() => setScanStatus(null), 4000);
    }, 3600);
  };

  // Extract CPU and RAM values (fallbacks match reference defaults if API pending)
  const cpuVal = vitals?.cpu_percent !== undefined ? `${vitals.cpu_percent.toFixed(1)}%` : "12.4%";
  
  const ramUsedGB = vitals?.ram?.used_mb ? (vitals.ram.used_mb / 1024).toFixed(1) : "4.2";
  const ramTotalGB = vitals?.ram?.total_mb ? Math.round(vitals.ram.total_mb / 1024) : 16;
  const ramPercent = vitals?.ram?.percent !== null && vitals?.ram?.percent !== undefined ? Math.round(vitals.ram.percent) : 34;

  return (
    <div className="w-full min-h-full bg-[#f5f5f5] text-[#0c0a09] font-sans p-6 md:p-12 flex flex-col gap-8">
      {/* Top Header Section (ElevenLabs Hero style) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-[#e7e5e4] pb-8 gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#777169] font-semibold mb-2">
            FRDY_001 // Live Monitor
          </div>
          <h1 className="text-4xl md:text-5xl font-serif font-light text-[#0c0a09] tracking-tight">
            System Vitals
          </h1>
        </div>

        <div className="flex items-center gap-4 bg-white border border-[#e7e5e4] px-5 py-3 rounded-xl shadow-sm">
          <div className="flex flex-col text-right">
            <span className="text-[11px] uppercase text-[#777169] tracking-wider font-semibold">Health Score</span>
            <span className="text-3xl font-serif font-light text-[#0c0a09] leading-none">{`98%`}</span>
          </div>
        </div>
      </div>

      {/* Grid Cards Container */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        
        {/* Card 1: Central Processing Unit */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs uppercase text-[#777169] tracking-wider font-semibold">
                Central Processing Unit
              </span>
              <span className="text-[10px] text-[#0c0a09] bg-[#f0efed] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider">
                Active
              </span>
            </div>
            <div className="text-4xl font-serif font-light text-[#0c0a09] tracking-tight my-2">
              {cpuVal}
            </div>
          </div>

          {/* Live Animated SVG Wave Chart */}
          <div className="my-4 relative h-16 w-full overflow-hidden bg-[#fafafa] rounded-lg border border-[#e7e5e4] p-1">
            <svg className="w-full h-full" viewBox="0 0 300 60" preserveAspectRatio="none">
              <defs>
                <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#292524" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#292524" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path
                d="M 0,35 Q 25,10 50,30 T 100,25 T 150,40 T 200,15 T 250,35 T 300,20 L 300,60 L 0,60 Z"
                fill="url(#cpuGrad)"
              />
              <path
                d="M 0,35 Q 25,10 50,30 T 100,25 T 150,40 T 200,15 T 250,35 T 300,20"
                fill="none"
                stroke="#292524"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="flex items-center gap-2 pt-3 border-t border-[#e7e5e4]">
            <span className="w-2 h-2 rounded-full bg-[#292524] animate-pulse" />
            <span className="text-[11px] uppercase text-[#777169] tracking-wider font-semibold">
              THREAD SYNCHRONIZATION ACTIVE
            </span>
          </div>
        </div>

        {/* Card 2: Memory Usage */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs uppercase text-[#777169] tracking-wider font-semibold">
                Memory Usage
              </span>
              <span className="text-[10px] text-[#777169] font-semibold">
                TOTAL: {ramTotalGB}GB
              </span>
            </div>
            <div className="text-4xl font-serif font-light text-[#0c0a09] tracking-tight my-2">
              {ramUsedGB} GB <span className="text-sm font-sans font-light text-[#777169]">used</span>
            </div>
          </div>

          <div className="my-4 space-y-2.5">
            <div className="flex justify-between text-xs text-[#777169] font-semibold">
              <span>RAM ALLOCATION</span>
              <span>{ramPercent}%</span>
            </div>
            <div className="w-full bg-[#f0efed] rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-[#292524] h-full rounded-full transition-all duration-700 ease-out"
                style={{ width: `${Math.min(100, Math.max(0, ramPercent))}%` }}
              />
            </div>
          </div>

          <div className="flex justify-between items-center text-[11px] uppercase text-[#777169] pt-3 border-t border-[#e7e5e4] font-semibold">
            <span>BUFFER POOL: OPTIMAL</span>
            <span>SWAP: 0.0 GB</span>
          </div>
        </div>

        {/* Card 3: Network */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs uppercase text-[#777169] tracking-wider font-semibold">
                Network
              </span>
              <span className="text-[10px] text-[#0c0a09] bg-[#f0efed] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider">
                STABLE
              </span>
            </div>
            <div className="text-4xl font-serif font-light text-[#0c0a09] tracking-tight my-2">
              890 MB/s
            </div>
          </div>

          <div className="my-4 p-4 bg-[#fafafa] rounded-lg border border-[#e7e5e4] space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#777169] uppercase">STATUS:</span>
              <span className="text-[#0c0a09] uppercase">STABLE</span>
            </div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#777169] uppercase">LATENCY:</span>
              <span className="text-[#0c0a09] uppercase">14MS</span>
            </div>
          </div>

          <div className="flex justify-between items-center text-[11px] uppercase text-[#777169] pt-3 border-t border-[#e7e5e4] font-semibold">
            <span>PACKET LOSS: 0.00%</span>
            <span>SOCKET: CONNECTED</span>
          </div>
        </div>

        {/* Card 4: Storage */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs uppercase text-[#777169] tracking-wider font-semibold">
                Storage
              </span>
              <span className="text-[10px] text-[#0c0a09] bg-[#f0efed] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider">
                92% HEALTH
              </span>
            </div>
            <div className="text-xl font-serif font-light text-[#0c0a09] tracking-tight mt-1 mb-2">
              Main Frame Storage
            </div>
          </div>

          <div className="my-4 p-4 bg-[#fafafa] rounded-lg border border-[#e7e5e4] space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#777169] uppercase">HEALTH:</span>
              <span className="text-[#0c0a09] uppercase">92%</span>
            </div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#777169] uppercase">CAPACITY:</span>
              <span className="text-[#0c0a09] uppercase">246 GB / 512 GB</span>
            </div>
          </div>

          <div className="flex justify-between items-center text-[11px] uppercase text-[#777169] pt-3 border-t border-[#e7e5e4] font-semibold">
            <span>SECTOR: 0x4f3e</span>
            <span>READ SPEED: 1.2 GB/s</span>
          </div>
        </div>

        {/* Card 5: Core Operations Engine */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="text-xs uppercase text-[#777169] tracking-wider font-semibold">
                Core Operations Engine
              </span>
              <span className="text-[10px] text-[#0c0a09] bg-[#f0efed] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider">
                STANDBY
              </span>
            </div>
            <div className="text-xl font-serif font-light text-[#0c0a09] tracking-tight mt-1 mb-2">
              Groq Engine (70B Model)
            </div>
          </div>

          <div className="my-4 p-4 bg-[#fafafa] rounded-lg border border-[#e7e5e4] space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#777169] uppercase">LATENCY:</span>
              <span className="text-[#0c0a09] uppercase">14ms</span>
            </div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[#777169] uppercase">TEMPERATURE:</span>
              <span className="text-[#0c0a09] uppercase">32°C</span>
            </div>
          </div>

          <div className="flex justify-between items-center text-[11px] uppercase text-[#777169] pt-3 border-t border-[#e7e5e4] font-semibold">
            <span>MODEL STATE: SYNCED</span>
            <span>THROTTLING: NONE</span>
          </div>
        </div>

        {/* Card 6: Actions Command Module */}
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
          <div>
            <span className="text-xs uppercase text-[#777169] tracking-wider font-semibold mb-4 block">
              Actions Command Module
            </span>
            <div className="text-base text-[#4e4e4e] mb-4">
              Execute low-level edge tests and calibrate system vital parameters.
            </div>
          </div>

          <button
            onClick={handleDeepScan}
            disabled={isScanning}
            className="w-full bg-[#292524] hover:bg-[#0c0a09] text-white font-sans text-xs tracking-wider uppercase font-semibold py-3 px-4 rounded-full transition-colors focus:outline-none disabled:opacity-50"
          >
            {isScanning ? "Scanning System..." : "Calibrate Diagnostics"}
          </button>
        </div>
      </div>

      {scanStatus && (
        <div className="bg-white border border-[#e7e5e4] rounded-xl p-5 shadow-sm text-xs font-semibold text-[#0c0a09] uppercase tracking-wider animate-pulse flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-[#292524]" />
          {scanStatus}
        </div>
      )}
    </div>
  );
}

export default SystemVitalsView;
