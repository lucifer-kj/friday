"use client";

import React, { useState } from "react";
import { Table, Search, Download, Check, Copy } from "lucide-react";

export interface TableCardData {
  title?: string;
  headers: string[];
  rows: (string | number)[][];
}

export function TableCard({ title = "Structured Data Table", headers, rows }: TableCardData) {
  const [filterText, setFilterText] = useState("");
  const [copied, setCopied] = useState(false);

  const filteredRows = rows.filter((row) =>
    row.some((cell) => String(cell).toLowerCase().includes(filterText.toLowerCase()))
  );

  const handleCopyCSV = () => {
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    navigator.clipboard.writeText(csvContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full my-3.5 rounded-2xl bg-[#0d1322]/90 border border-zinc-800 shadow-xl overflow-hidden backdrop-blur-md">
      {/* Table Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800/80 bg-zinc-950/60">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-100">
          <Table className="w-4 h-4 text-cyan-400" />
          <span className="uppercase tracking-wider">{title}</span>
          <span className="text-[11px] text-zinc-500 font-normal">({rows.length} entries)</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Search */}
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 absolute left-2.5 text-zinc-500 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter table..."
              className="pl-8 pr-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-700 w-36 sm:w-48"
            />
          </div>

          {/* Copy CSV Action */}
          <button
            type="button"
            onClick={handleCopyCSV}
            title="Copy as CSV"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300 hover:text-zinc-100 hover:border-zinc-700 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
            <span>{copied ? "Copied CSV" : "Export"}</span>
          </button>
        </div>
      </div>

      {/* Grid Container */}
      <div className="overflow-x-auto max-h-80">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-zinc-950/80 text-zinc-400 uppercase tracking-wider border-b border-zinc-800/60 sticky top-0 backdrop-blur-md">
            <tr>
              {headers.map((h, idx) => (
                <th key={idx} className="px-4 py-2.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/40 text-zinc-200">
            {filteredRows.length > 0 ? (
              filteredRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-zinc-900/50 transition-colors">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 whitespace-nowrap">
                      {String(cell).toLowerCase() === "completed" || String(cell).toLowerCase() === "online" || String(cell).toLowerCase() === "enabled" ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                          {cell}
                        </span>
                      ) : String(cell).toLowerCase() === "in_progress" || String(cell).toLowerCase() === "running" ? (
                        <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/30">
                          {cell}
                        </span>
                      ) : String(cell).toLowerCase() === "failed" || String(cell).toLowerCase() === "disabled" ? (
                        <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 font-semibold border border-red-500/30">
                          {cell}
                        </span>
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={headers.length} className="px-4 py-6 text-center text-zinc-500">
                  No matching rows found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
