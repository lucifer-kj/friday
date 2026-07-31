"use client";

import React from "react";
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

  return (
    <aside
      className={`h-full flex flex-col bg-zinc-950 text-zinc-300 font-mono select-none transition-all duration-200 ease-in-out border-r border-zinc-800/40 z-30 ${
        isCollapsed ? "w-16" : "w-56"
      }`}
    >
      {/* Header / Brand & Toggle */}
      <div className="flex items-center justify-between p-4 border-b border-zinc-800/40">
        {!isCollapsed && (
          <span className="font-mono text-[11px] font-bold tracking-widest text-zinc-400 uppercase truncate">
            SYS // NAV
          </span>
        )}
        <button
          onClick={onToggleCollapse}
          className="font-mono text-xs tracking-wider text-zinc-400 hover:text-zinc-100 p-1.5 rounded-lg hover:bg-zinc-900 transition-colors uppercase focus:outline-none ml-auto"
          title={isCollapsed ? "EXPAND SIDEBAR" : "COLLAPSE SIDEBAR"}
          aria-label={isCollapsed ? "EXPAND SIDEBAR" : "COLLAPSE SIDEBAR"}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4 text-cyan-400" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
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
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            {!isCollapsed && <span>COLLAPSE</span>}
          </span>
        </button>
      </div>
    </aside>
  );
}

export default SidebarNav;
