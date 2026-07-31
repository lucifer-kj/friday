"use client";

import React from "react";

export interface TabItem {
  id: string;
  label: string;
  shortLabel: string;
}

export const NAV_TABS: TabItem[] = [
  { id: "DASHBOARD", label: "DASHBOARD", shortLabel: "DASH" },
  { id: "VOICE LAB", label: "VOICE LAB", shortLabel: "VOICE" },
  { id: "TASKS", label: "TASKS", shortLabel: "TASKS" },
  { id: "SYSTEM VITALS", label: "SYSTEM VITALS", shortLabel: "VITALS" },
  { id: "SETTINGS", label: "SETTINGS", shortLabel: "SETT" },
  { id: "SUPPORT", label: "SUPPORT", shortLabel: "SUPP" },
  { id: "LOGS", label: "LOGS", shortLabel: "LOGS" },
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
      className={`h-full flex flex-col bg-zinc-950 text-zinc-300 font-mono select-none transition-all duration-200 ease-in-out ${
        isCollapsed ? "w-20" : "w-56"
      }`}
    >
      {/* Header / Brand & Toggle */}
      <div className="flex items-center justify-between p-4 border-b border-zinc-800/40">
        {!isCollapsed && (
          <span className="font-mono text-xs font-semibold tracking-widest text-zinc-400 uppercase truncate">
            SYS // NAV
          </span>
        )}
        <button
          onClick={onToggleCollapse}
          className="font-mono text-xs tracking-wider text-zinc-400 hover:text-zinc-100 p-1 transition-colors uppercase focus:outline-none"
          title={isCollapsed ? "EXPAND SIDEBAR" : "COLLAPSE SIDEBAR"}
          aria-label={isCollapsed ? "EXPAND SIDEBAR" : "COLLAPSE SIDEBAR"}
        >
          {isCollapsed ? "[>>]" : "[<<]"}
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
        {NAV_TABS.map((tab) => {
          const active = isTabActive(tab);
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`w-full text-left font-mono text-xs tracking-wider uppercase py-3 px-4 transition-colors block truncate ${
                active
                  ? "border-l-2 border-cyan-400 text-cyan-300 bg-cyan-950/20"
                  : "border-l-2 border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40"
              }`}
              title={tab.label}
            >
              {isCollapsed ? tab.shortLabel : tab.label}
            </button>
          );
        })}
      </nav>

      {/* Bottom Toggle Footer */}
      <div className="p-3 border-t border-zinc-800/40">
        <button
          onClick={onToggleCollapse}
          className="w-full font-mono text-xs tracking-wider text-zinc-400 hover:text-zinc-200 py-2 px-3 transition-colors uppercase text-left flex items-center justify-between rounded-none focus:outline-none"
        >
          <span>{isCollapsed ? "[>>]" : "[<<]"}</span>
          {!isCollapsed && (
            <span className="text-[10px] text-zinc-500 tracking-widest">
              COLLAPSE
            </span>
          )}
        </button>
      </div>
    </aside>
  );
}

export default SidebarNav;
