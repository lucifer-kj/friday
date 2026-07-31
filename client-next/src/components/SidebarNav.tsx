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
  { id: "DASHBOARD", label: "Dashboard", shortLabel: "DASH", icon: LayoutDashboard },
  { id: "VOICE LAB", label: "Voice Lab", shortLabel: "VOICE", icon: Mic },
  { id: "TASKS", label: "Tasks", shortLabel: "TASKS", icon: CheckSquare },
  { id: "SYSTEM VITALS", label: "System Vitals", shortLabel: "VITALS", icon: Activity },
  { id: "SETTINGS", label: "Settings", shortLabel: "SETT", icon: Settings },
  { id: "SUPPORT", label: "Support", shortLabel: "SUPP", icon: HelpCircle },
  { id: "LOGS", label: "Logs", shortLabel: "LOGS", icon: FileText },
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
      <div className="md:hidden flex items-center justify-between px-4 py-3 bg-[#fafafa] border-b border-[#e7e5e4] w-full z-40 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#292524]" />
          <span className="font-serif text-xl font-light tracking-wide text-[#0c0a09]">
            Friday
          </span>
        </div>
        <button
          onClick={() => setMobileOpen((prev) => !prev)}
          className="p-2 rounded-full bg-white text-[#4e4e4e] hover:text-[#0c0a09] border border-[#e7e5e4] active:scale-95"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Fullscreen Slide-over Backdrop */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-[#0c0a09]/30 backdrop-blur-sm z-50 flex flex-col font-sans"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-4/5 max-w-xs h-full bg-[#fafafa] border-r border-[#e7e5e4] p-5 flex flex-col justify-between shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#e7e5e4]">
                <span className="font-serif text-2xl font-light text-[#0c0a09] tracking-wide">
                  Friday
                </span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1 rounded-full text-[#777169] hover:text-[#0c0a09]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="py-6 space-y-1.5">
                {NAV_TABS.map((tab) => {
                  const active = isTabActive(tab);
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => handleSelectTab(tab.id)}
                      className={`w-full text-left font-sans text-sm tracking-wide py-2.5 px-4 rounded-full transition-all flex items-center gap-3 ${
                        active
                          ? "bg-[#292524] text-white font-medium shadow-sm"
                          : "text-[#4e4e4e] hover:text-[#0c0a09] hover:bg-[#f0efed]"
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${active ? "text-white" : "text-[#777169]"}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-[#e7e5e4] text-[11px] text-[#a8a29e] uppercase tracking-widest font-mono">
              FRIDAY 2.0 // ElevenLabs Theme
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar (visible >= md) */}
      <aside
        className={`hidden md:flex h-full flex-col bg-[#fafafa] text-[#4e4e4e] font-sans select-none transition-all duration-200 ease-in-out border-r border-[#e7e5e4] z-30 shrink-0 ${
          isCollapsed ? "w-16" : "w-56"
        }`}
      >
        {/* Header / Smart Title & Toggle */}
        <div className="flex items-center justify-between p-4 border-b border-[#e7e5e4]">
          {!isCollapsed ? (
            <span className="font-serif text-2xl font-light tracking-wide text-[#0c0a09] truncate">
              Friday
            </span>
          ) : (
            <span className="font-serif text-2xl font-light tracking-wide text-[#0c0a09] mx-auto" title="Friday">
              F
            </span>
          )}
          {!isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="text-[#777169] hover:text-[#0c0a09] p-1.5 rounded-full hover:bg-[#f0efed] transition-colors focus:outline-none ml-auto"
              title="Collapse"
              aria-label="Collapse"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 py-4 space-y-1 px-2.5">
          {NAV_TABS.map((tab) => {
            const active = isTabActive(tab);
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`w-full text-left font-sans text-sm py-2 px-3 transition-all flex items-center gap-3 rounded-full ${
                  active
                    ? "bg-[#292524] text-white font-medium shadow-sm"
                    : "text-[#4e4e4e] hover:text-[#0c0a09] hover:bg-[#f0efed]"
                }`}
                title={tab.label}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-[#777169]"}`} />
                {!isCollapsed && <span className="truncate">{tab.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Toggle Footer */}
        <div className="p-3 border-t border-[#e7e5e4] px-4">
          <button
            onClick={onToggleCollapse}
            className="w-full font-mono text-[10px] tracking-widest text-[#777169] hover:text-[#0c0a09] py-2 transition-colors uppercase flex items-center justify-between focus:outline-none"
          >
            <span className="flex items-center gap-2">
              {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              {!isCollapsed && <span className="font-sans font-medium">Collapse</span>}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default SidebarNav;
