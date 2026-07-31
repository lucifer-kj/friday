import { TableCardData } from "@/components/TableCard";
import { DocumentCardData } from "@/components/DocumentCard";

export type CardContent =
  | { type: "table"; data: TableCardData }
  | { type: "document"; data: DocumentCardData }
  | { type: "text"; text: string };

export function parseResponseCards(rawText: string): CardContent {
  if (!rawText) return { type: "text", text: "" };

  // 1. Check for JSON structured payload
  try {
    const json = JSON.parse(rawText);
    if (json.card_type === "table" && json.headers && json.rows) {
      return {
        type: "table",
        data: {
          title: json.title || "Engine Data Table",
          headers: json.headers,
          rows: json.rows,
        },
      };
    } else if (json.card_type === "document" && json.content) {
      return {
        type: "document",
        data: {
          title: json.title || "Document Draft",
          content: json.content,
          language: json.language || "markdown",
        },
      };
    }
  } catch {}

  // 2. Check for Markdown Table pattern: | Header 1 | Header 2 | ...
  const lines = rawText.split("\n");
  const tableLines = lines.filter((l) => l.trim().startsWith("|") && l.trim().endsWith("|"));

  if (tableLines.length >= 3) {
    try {
      const parseRow = (line: string) =>
        line
          .split("|")
          .map((cell) => cell.trim())
          .filter((cell, idx, arr) => idx > 0 && idx < arr.length - 1);

      const headers = parseRow(tableLines[0]);
      // Skip delimiter row (e.g. |---|---|)
      const dataRows = tableLines.slice(2).map(parseRow);

      if (headers.length > 0 && dataRows.length > 0) {
        return {
          type: "table",
          data: {
            title: "Structured Query Results",
            headers,
            rows: dataRows,
          },
        };
      }
    } catch {}
  }

  // 3. Check for Code Block or Document Draft pattern (````markdown ... ```` or > 6 lines document)
  if (rawText.includes("```") || (lines.length > 8 && rawText.includes("#"))) {
    const content = rawText.replace(/```[a-z]*/g, "").trim();
    return {
      type: "document",
      data: {
        title: "Document Preview",
        content,
        language: "markdown",
      },
    };
  }

  // Fallback: Conversational text bubble
  return { type: "text", text: rawText };
}
