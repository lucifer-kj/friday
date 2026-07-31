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
} from "lucide-react";

export interface TabItem {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_TABS: TabItem[] = [
  { id: "DASHBOARD", label: "DASHBOARD", shortLabel: "DASH", icon: LayoutDashboard },
  { id: "VOICE LAB", label: "VOICE LAB", shortLabel: "VOICE", icon: Mic },
  { id: "TASKS", label: "TASKS", shortLabel: "TASKS", icon: CheckSquare },
  { id: "SYSTEM VITALS", label: "SYSTEM VITALS", shortLabel: "VITALS", icon: Activity },
  { id: "SETTINGS", label: "SETTINGS", shortLabel: "SETT", icon: Settings },
  { id: "SUPPORT", label: "SUPPORT", shortLabel: "SUPP", icon: HelpCircle },
  { id: "LOGS", label: "LOGS", shortLabel: "LOGS", icon: FileText },
];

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
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-zinc-950 border-b border-zinc-800/80 w-full z-40 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
          <span className="font-sans text-lg font-black tracking-wider text-white uppercase">
            FRIDAY
          </span>
        </div>
        <button
          onClick={() => setMobileOpen((prev) => !prev)}
          className="p-2 rounded-lg bg-zinc-900 text-zinc-200 hover:text-white border border-zinc-800 active:scale-95"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5 text-cyan-400" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Fullscreen Slide-over Backdrop */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex flex-col font-mono"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-4/5 max-w-xs h-full bg-zinc-950 border-r border-zinc-800 p-5 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
                <span className="font-sans text-xl font-black text-cyan-400 tracking-wider uppercase">
                  FRIDAY
                </span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1 rounded-md text-zinc-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="py-4 space-y-2">
                {NAV_TABS.map((tab) => {
                  const active = isTabActive(tab);
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleSelectTab(tab.id)}
                      className={`w-full text-left font-mono text-xs tracking-wider uppercase py-3.5 px-4 rounded-xl transition-all flex items-center gap-3.5 ${
                        active
                          ? "bg-cyan-950/40 text-cyan-300 border border-cyan-500/40 font-bold shadow-md"
                          : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/60"
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${active ? "text-cyan-400" : "text-zinc-400"}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-zinc-800 text-[11px] text-zinc-500 uppercase tracking-widest">
              BUILD: FRIDAY 2.0-EXEC
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar (visible >= md) */}
      <aside
        className={`hidden md:flex h-full flex-col bg-zinc-950 text-zinc-300 font-mono select-none transition-all duration-200 ease-in-out border-r border-zinc-800/40 z-30 shrink-0 ${
          isCollapsed ? "w-16" : "w-56"
        }`}
      >
        {/* Header / Smart FRIDAY Title & Toggle */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-800/40">
          {!isCollapsed ? (
            <span className="font-sans text-xl font-black tracking-wider text-white uppercase truncate">
              FRIDAY
            </span>
          ) : (
            <span className="font-sans text-xl font-black tracking-wider text-cyan-400 uppercase mx-auto" title="FRIDAY">
              F
            </span>
          )}
          {!isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="font-mono text-xs tracking-wider text-zinc-400 hover:text-zinc-100 p-1.5 rounded-lg hover:bg-zinc-900 transition-colors uppercase focus:outline-none ml-auto"
              title="COLLAPSE SIDEBAR"
              aria-label="COLLAPSE SIDEBAR"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 py-3 space-y-1 overflow-y-auto">
          {NAV_TABS.map((tab) => {
            const active = isTabActive(tab);
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`w-full text-left font-mono text-xs tracking-wider uppercase py-3 px-3.5 transition-all flex items-center gap-3 truncate ${
                  active
                    ? "border-l-2 border-cyan-400 text-cyan-300 bg-cyan-950/20 font-bold"
                    : "border-l-2 border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40"
                }`}
                title={tab.label}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-cyan-400" : "text-zinc-400"}`} />
                {!isCollapsed && <span className="truncate">{tab.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Toggle Footer */}
        <div className="p-3 border-t border-zinc-800/40">
          <button
            onClick={onToggleCollapse}
            className="w-full font-mono text-[11px] tracking-wider text-zinc-400 hover:text-zinc-200 py-2 px-2.5 transition-colors uppercase flex items-center justify-between rounded-lg hover:bg-zinc-900 focus:outline-none"
          >
            <span className="flex items-center gap-2">
              {isCollapsed ? <ChevronRight className="w-4 h-4 text-cyan-400" /> : <ChevronLeft className="w-4 h-4" />}
              {!isCollapsed && <span>COLLAPSE</span>}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default SidebarNav;
