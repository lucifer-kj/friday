"use client";

import React, { useState } from "react";
import {
  LayoutDashboard,
  Mic,
  CheckSquare,
  Activity,
  Settings,
  HelpCircle,
  FileText,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Calendar,
} from "lucide-react";

export interface TabItem {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const MAIN_NAV_TABS: TabItem[] = [
  { id: "DASHBOARD", label: "Dashboard", shortLabel: "DASH", icon: LayoutDashboard },
  { id: "VOICE LAB", label: "Voice Lab", shortLabel: "VOICE", icon: Mic },
  { id: "TASKS", label: "Tasks", shortLabel: "TASKS", icon: CheckSquare },
  { id: "CRON CALENDAR", label: "Cron Calendar", shortLabel: "CRON", icon: Calendar },
  { id: "SYSTEM VITALS", label: "System Vitals", shortLabel: "VITALS", icon: Activity },
  { id: "SETTINGS", label: "Settings", shortLabel: "SETT", icon: Settings },
];

export const BOTTOM_NAV_TABS: TabItem[] = [
  { id: "SUPPORT", label: "Support", shortLabel: "SUPP", icon: HelpCircle },
  { id: "LOGS", label: "Logs", shortLabel: "LOGS", icon: FileText },
];

export const NAV_TABS: TabItem[] = [...MAIN_NAV_TABS, ...BOTTOM_NAV_TABS];

export interface SidebarNavProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export function SidebarNav({
  activeTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
}: SidebarNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isTabActive = (tab: TabItem) => {
    if (!activeTab) return false;
    const normActive = activeTab.trim().toUpperCase();
    const normId = tab.id.toUpperCase();
    const normShort = tab.shortLabel.toUpperCase();
    const normLabel = tab.label.toUpperCase();

    return (
      normActive === normId ||
      normActive === normShort ||
      normActive === normLabel ||
      normActive === normId.replace(/\s+/g, "_") ||
      normActive === normId.replace(/\s+/g, "-")
    );
  };

  const handleSelectTab = (tabId: string) => {
    onSelectTab(tabId);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Top App Bar (visible < md) */}
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-zinc-950/70 border-b border-zinc-900/60 w-full z-40 shrink-0 select-none backdrop-blur-md">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="FRIDAY Logo" className="w-8 h-8 object-contain shrink-0 drop-shadow-md" />
          <span className="font-serif text-xl font-light tracking-wide text-white">
            FRIDAY
          </span>
        </div>
        <button
          onClick={() => setMobileOpen((prev) => !prev)}
          className="p-2 rounded-lg bg-zinc-900/80 text-zinc-300 hover:text-white border border-zinc-800/60 active:scale-95 transition-all"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5 text-white" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Fullscreen Slide-over Backdrop */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex flex-col font-sans"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-4/5 max-w-xs h-full bg-zinc-950/90 border-r border-zinc-900/85 p-5 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-zinc-900">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo.png" alt="FRIDAY Logo" className="w-9 h-9 object-contain shrink-0 drop-shadow-md" />
                  <span className="font-serif text-2xl font-light text-white tracking-wide">
                    FRIDAY
                  </span>
                </div>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1 rounded-full text-zinc-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="py-6 space-y-2 px-1">
                {NAV_TABS.map((tab) => {
                  const active = isTabActive(tab);
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleSelectTab(tab.id)}
                      className={`w-full text-left font-sans py-3 px-4 rounded-xl transition-all duration-200 flex items-center gap-3.5 ${
                        active
                          ? "bg-zinc-800/40 text-[#fafafa] font-semibold text-[14.5px] shadow-sm"
                          : "text-zinc-400 hover:text-white hover:bg-white/5 text-xs"
                      }`}
                    >
                      <Icon className={`w-4.5 h-4.5 ${active ? "text-white" : "text-zinc-550"}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-zinc-900 text-[11px] text-zinc-600 uppercase tracking-widest font-mono">
              FRIDAY 2.0 // Glassmorphism Theme
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar (visible >= md) */}
      <aside
        className={`hidden md:flex h-full flex-col bg-zinc-950/40 text-zinc-400 font-sans select-none transition-all duration-300 ease-in-out border-r border-zinc-900/60 z-30 shrink-0 backdrop-blur-lg transform-gpu ${
          isCollapsed ? "w-16" : "w-56"
        }`}
      >
        {/* Header / Smart Title & Toggle */}
        <div className={`flex items-center justify-between border-b border-zinc-900/60 h-16 shrink-0 ${isCollapsed ? "px-2 py-3" : "p-4"}`}>
          {!isCollapsed ? (
            <div className="flex items-center gap-3 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="FRIDAY Logo" className="w-10 h-10 object-contain shrink-0 filter drop-shadow-md" />
              <span className="font-serif text-2xl font-light tracking-wide text-white truncate">
                FRIDAY
              </span>
            </div>
          ) : (
            <div className="w-full flex items-center justify-center cursor-pointer" onClick={onToggleCollapse} title="FRIDAY">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="FRIDAY Logo" className="w-10 h-10 object-contain shrink-0 filter drop-shadow-md hover:scale-105 transition-transform" />
            </div>
          )}
          {!isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="text-zinc-500 hover:text-white p-1.5 rounded-full hover:bg-white/5 transition-all focus:outline-none ml-auto"
              title="Collapse"
              aria-label="Collapse"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Main Navigation Links */}
        <nav className="flex-1 py-4 space-y-1.5 px-3 overflow-y-auto scrollbar-none">
          {MAIN_NAV_TABS.map((tab) => {
            const active = isTabActive(tab);
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`w-full text-left font-sans py-2.5 px-3.5 transition-all duration-200 flex items-center gap-3 rounded-xl ${
                  active
                    ? "bg-zinc-800/40 text-white font-semibold text-[13.5px] shadow-sm"
                    : "text-zinc-400 hover:text-white hover:bg-white/5 text-xs"
                }`}
                title={tab.label}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-zinc-400"}`} />
                {!isCollapsed && <span className="truncate tracking-wide">{tab.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Separated Bottom Nav Section (Support & Logs) */}
        <div className="py-2 px-3 border-t border-zinc-900/60 space-y-1 shrink-0">
          {BOTTOM_NAV_TABS.map((tab) => {
            const active = isTabActive(tab);
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`w-full text-left font-sans py-2 px-3 transition-all duration-200 flex items-center gap-3 rounded-lg ${
                  active
                    ? "bg-zinc-800/40 text-white font-medium text-xs shadow-sm"
                    : "text-zinc-500 hover:text-zinc-300 hover:bg-white/5 text-[11.5px]"
                }`}
                title={tab.label}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-white" : "text-zinc-500"}`} />
                {!isCollapsed && <span className="truncate font-medium">{tab.label}</span>}
              </button>
            );
          })}
        </div>

        {/* Bottom Toggle Footer */}
        <div className="p-3 border-t border-zinc-900/60 px-4 shrink-0 h-14 flex items-center">
          <button
            onClick={onToggleCollapse}
            className="w-full font-mono text-[10px] tracking-widest text-zinc-500 hover:text-white py-2 transition-colors uppercase flex items-center justify-between focus:outline-none"
          >
            <span className="flex items-center gap-2">
              {isCollapsed ? <ChevronRight className="w-4 h-4 text-white" /> : <ChevronLeft className="w-4 h-4" />}
              {!isCollapsed && <span className="font-sans font-medium lowercase first-letter:uppercase">Collapse</span>}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default SidebarNav;
