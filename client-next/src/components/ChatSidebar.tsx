"use client";

import React from "react";
import { X, Bot, User } from "lucide-react";
import { TableCard } from "@/components/TableCard";
import { DocumentCard } from "@/components/DocumentCard";
import { parseResponseCards, CardContent } from "@/utils/cardParser";

export interface ChatSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  messages: { id: string; sender: "user" | "friday"; text: string; timestamp: string }[];
}

export function ChatSidebar({ isOpen, onClose, messages }: ChatSidebarProps) {
  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] transition-opacity duration-300" 
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <div 
        className={`fixed top-0 right-0 bottom-0 w-full max-w-md bg-[#09090b]/95 border-l border-zinc-800/80 shadow-2xl z-[70] transform transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] flex flex-col ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-zinc-800/80 bg-zinc-950/40">
          <h2 className="text-sm font-semibold font-mono tracking-wide text-zinc-100 flex items-center gap-2">
            <Bot className="w-4 h-4 text-cyan-400" />
            Communication Log
          </h2>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-zinc-500 font-mono text-sm space-y-2 opacity-60">
              <Bot className="w-8 h-8 text-zinc-600 mb-2" />
              <p>No communications yet.</p>
              <p className="text-xs text-zinc-600">Use the Solar System widget or PTT to begin.</p>
            </div>
          ) : (
            messages.map((msg) => {
              const parsed: CardContent =
                msg.sender === "friday"
                  ? parseResponseCards(msg.text)
                  : { type: "text", text: msg.text };

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-[95%] ${
                    msg.sender === "user" ? "ml-auto flex-row-reverse" : "mr-auto"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-1 ${
                      msg.sender === "user"
                        ? "bg-amber-500/20 border border-amber-500/40 text-amber-300"
                        : "bg-cyan-500/20 border border-cyan-500/40 text-cyan-300"
                    }`}
                  >
                    {msg.sender === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>

                  <div className="flex flex-col space-y-1.5 w-full">
                    {/* Card Type Rendering */}
                    {parsed.type === "table" ? (
                      <TableCard
                        title={parsed.data.title}
                        headers={parsed.data.headers}
                        rows={parsed.data.rows}
                      />
                    ) : parsed.type === "document" ? (
                      <DocumentCard
                        title={parsed.data.title}
                        content={parsed.data.content}
                        language={parsed.data.language}
                      />
                    ) : (
                      <div
                        className={`p-3.5 rounded-2xl text-sm leading-relaxed ${
                          msg.sender === "user"
                            ? "bg-zinc-800/90 border border-zinc-700/70 text-zinc-100 rounded-tr-none"
                            : "bg-zinc-900/90 border border-zinc-800 text-zinc-200 rounded-tl-none"
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{msg.text}</div>
                      </div>
                    )}

                    <span
                      className={`text-[10px] font-mono text-zinc-500 ${
                        msg.sender === "user" ? "text-right" : "text-left"
                      }`}
                    >
                      {msg.timestamp}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
