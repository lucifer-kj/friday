"use client";

import React, { useState } from "react";
import { FileText, Copy, Check, Download, AlignLeft } from "lucide-react";

export interface DocumentCardData {
  title?: string;
  content: string;
  language?: string;
}

export function DocumentCard({
  title = "Generated Document Preview",
  content,
  language = "markdown",
}: DocumentCardData) {
  const [copied, setCopied] = useState(false);
  const [showLineNumbers, setShowLineNumbers] = useState(true);

  const lines = content.split("\n");

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/\s+/g, "_")}.${language === "python" ? "py" : language === "json" ? "json" : "md"}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full my-3.5 rounded-2xl bg-[#0c101c]/95 border border-zinc-800 shadow-2xl overflow-hidden backdrop-blur-md">
      {/* Header Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/80 bg-zinc-950/70 font-mono text-xs">
        <div className="flex items-center gap-2 font-bold text-zinc-100">
          <FileText className="w-4 h-4 text-amber-400" />
          <span className="uppercase tracking-wider truncate">{title}</span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
            {lines.length} lines
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Toggle Line Numbers */}
          <button
            type="button"
            onClick={() => setShowLineNumbers((prev) => !prev)}
            title="Toggle line numbers"
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-colors ${
              showLineNumbers
                ? "bg-zinc-800 border-zinc-700 text-zinc-200"
                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <AlignLeft className="w-3.5 h-3.5" />
            <span>Lines</span>
          </button>

          {/* Copy Button */}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-zinc-100 hover:border-zinc-700 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          {/* Download Export */}
          <button
            type="button"
            onClick={handleDownload}
            title="Export File"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Document Body */}
      <div className="p-4 overflow-x-auto max-h-96 font-mono text-xs leading-relaxed text-zinc-200 bg-zinc-950/40">
        {showLineNumbers ? (
          <table className="w-full text-left border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-zinc-900/40">
                  <td className="w-10 pr-3 py-0.5 text-right text-zinc-600 select-none border-r border-zinc-800/60 font-sans text-[11px]">
                    {idx + 1}
                  </td>
                  <td className="pl-3 py-0.5 whitespace-pre-wrap">{line}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <pre className="whitespace-pre-wrap font-mono">{content}</pre>
        )}
      </div>
    </div>
  );
}
