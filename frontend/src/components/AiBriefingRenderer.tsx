"use client";

import React, { useState } from "react";
import { Brain, ChevronDown } from "lucide-react";

interface AiBriefingRendererProps {
  content: string;
  thinking?: string;
  compact?: boolean;
}

type ColumnAlign = "left" | "center" | "right";

type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "callout"; text: string }
  | { type: "table"; headers: string[]; aligns: ColumnAlign[]; rows: string[][] }
  | { type: "blockquote"; lines: string[] }
  | { type: "list"; ordered: boolean; items: Array<{ marker: string; text: string; indent: number }> }
  | { type: "hr" }
  | { type: "paragraph"; text: string };

const SIGNED_PCT_SPLIT_RE =
  /(\([+-]\d+(?:,\d+)*(?:\.\d+)?%\)|(?<=^|[^\w])[+-]\d+(?:,\d+)*(?:\.\d+)?%)/g;
const SIGNED_PCT_EXACT_RE =
  /^(?:\([+-]\d+(?:,\d+)*(?:\.\d+)?%\)|[+-]\d+(?:,\d+)*(?:\.\d+)?%)$/;
const LIST_ITEM_RE = /^(\s*)(?:([-*•])\s+|(\d+)[.)]\s+)(.*)$/;
const BOLD_ONLY_LINE_RE = /^\*\*[^*\n]+\*\*$/;
const TAKEAWAY_LEAD_RE = /^\*\*(?:executive\s+)?takeaway\b[^*\n]*\*\*/i;
const NUMERIC_CELL_RE =
  /^\s*\(?[+-]?(?:₹|\$|Rs\.?\s*)?[\d,]+(?:\.\d+)?(?:\s*(?:%|Cr|L|K|M|B|x|m|y|d))?\)?\s*$/i;

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

function parseSeparatorAligns(line: string, colCount: number): ColumnAlign[] {
  const cells = splitTableRow(line);
  return Array.from({ length: colCount }, (_, idx) => {
    const c = (cells[idx] || "").trim();
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    return "left";
  });
}

export function parseMarkdownBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Ignore stray markdown code-fence lines so multi-section replies never leak raw ```
    if (/^```[a-z0-9_-]*$/i.test(trimmed)) {
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i += 1;
      continue;
    }

    // Markdown Table: header line with | followed by |---|---| separator
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      const aligns = parseSeparatorAligns(lines[i + 1], headers.length);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes("|") || isTableSeparatorLine(rowLine)) break;
        const cells = splitTableRow(rowLine);
        const normalized = Array.from(
          { length: headers.length },
          (_, cIdx) => cells[cIdx] ?? ""
        );
        rows.push(normalized);
        i += 1;
      }
      blocks.push({ type: "table", headers, aligns, rows });
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        const cleaned = lines[i].trim().replace(/^>\s?/, "").trim();
        if (cleaned) quoteLines.push(cleaned);
        i += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({ type: "blockquote", lines: quoteLines });
      }
      continue;
    }

    // Opening bold-only line or Executive Takeaway lead line -> callout block
    if (
      blocks.length === 0 &&
      (BOLD_ONLY_LINE_RE.test(trimmed) || TAKEAWAY_LEAD_RE.test(trimmed))
    ) {
      blocks.push({ type: "callout", text: trimmed });
      i += 1;
      continue;
    }

    // Bullet or Numbered List
    const listStart = line.match(LIST_ITEM_RE);
    if (listStart) {
      const ordered = Boolean(listStart[3]);
      const items: Array<{ marker: string; text: string; indent: number }> = [];

      while (i < lines.length) {
        const cur = lines[i];
        const curTrim = cur.trim();
        if (!curTrim) break;
        const m = cur.match(LIST_ITEM_RE);
        if (m) {
          const isCurOrdered = Boolean(m[3]);
          if (items.length > 0 && isCurOrdered !== ordered && m[1].length === 0) break;
          const indent = Math.min(2, Math.floor(m[1].length / 2));
          const marker = m[3] ? `${m[3]}.` : "•";
          let itemText = (m[4] || "").trim();

          // Handle rare orphaned bullet line where the model wrapped item body onto the next line
          if (!itemText && i + 1 < lines.length) {
            const nextLine = lines[i + 1].trim();
            if (
              nextLine &&
              !nextLine.match(/^(?:[-*•]\s|\d+[.)]\s|#{1,4}\s|>|\|)/)
            ) {
              itemText = nextLine;
              i += 1;
            }
          }

          if (itemText) {
            items.push({ marker, text: itemText, indent });
          }
          i += 1;
        } else if (
          items.length > 0 &&
          !curTrim.match(/^(?:#{1,4}\s|>|\|)/) &&
          cur.startsWith("  ")
        ) {
          // Indented continuation of previous list item
          items[items.length - 1].text += ` ${curTrim}`;
          i += 1;
        } else {
          break;
        }
      }

      if (items.length > 0) {
        blocks.push({ type: "list", ordered, items });
      }
      continue;
    }

    // Paragraph (coalesce contiguous non-special lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrim = next.trim();
      if (
        !nextTrim ||
        /^```/.test(nextTrim) ||
        /^(?:#{1,4}\s|>|\s*(?:[-*•]|\d+[.)])\s|-{3,}|\*{3,}|_{3,})/.test(next) ||
        (nextTrim.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrim);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

export function splitPnlBadgeTokens(
  text: string
): Array<{ text: string; badge: "pos" | "neg" | null }> {
  const tokens = text.split(SIGNED_PCT_SPLIT_RE);
  return tokens
    .filter((tok) => tok.length > 0)
    .map((tok) => {
      if (SIGNED_PCT_EXACT_RE.test(tok)) {
        const isNeg = tok.startsWith("-") || tok.startsWith("(-");
        return { text: tok, badge: isNeg ? "neg" : "pos" };
      }
      return { text: tok, badge: null };
    });
}

function renderWithPnlBadges(
  text: string,
  keyPrefix: string,
  inTable = false
): React.ReactNode[] {
  return splitPnlBadgeTokens(text).map((tok, idx) => {
    if (tok.badge) {
      const isNeg = tok.badge === "neg";
      if (inTable) {
        return (
          <span
            key={`${keyPrefix}-pct-${idx}`}
            className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
              isNeg ? "ai-briefing-table-pnl-neg" : "ai-briefing-table-pnl-pos"
            }`}
          >
            {tok.text}
          </span>
        );
      }
      return (
        <span
          key={`${keyPrefix}-pct-${idx}`}
          className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums border ${
            isNeg
              ? "ai-briefing-pnl-neg bg-rose-500/15 border-rose-500/30 text-rose-300"
              : "ai-briefing-pnl-pos bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
          }`}
        >
          {tok.text}
        </span>
      );
    }
    return <React.Fragment key={`${keyPrefix}-txt-${idx}`}>{tok.text}</React.Fragment>;
  });
}

function renderInline(text: string, inTable = false): React.ReactNode[] {
  // Match **bold**, `code`, or *italic* cleanly
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {renderWithPnlBadges(part.slice(2, -2), `b-${idx}`, inTable)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="ai-briefing-code rounded-md bg-white/[0.08] border border-white/10 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      part.startsWith("*") &&
      part.endsWith("*") &&
      !part.startsWith("**") &&
      part.length > 2
    ) {
      return (
        <em key={idx} className="italic text-zinc-100">
          {renderWithPnlBadges(part.slice(1, -1), `i-${idx}`, inTable)}
        </em>
      );
    }
    return (
      <React.Fragment key={idx}>
        {renderWithPnlBadges(part, `p-${idx}`, inTable)}
      </React.Fragment>
    );
  });
}

export function AiBriefingRenderer({
  content,
  thinking,
  compact = false,
}: AiBriefingRendererProps) {
  const [thoughtsExpanded, setThoughtsExpanded] = useState(false);
  const blocks = parseMarkdownBlocks(content);
  const textSize = compact ? "text-xs" : "text-xs sm:text-[13px]";
  const cleanedThinking = (thinking || "").trim();

  return (
    <div className={`min-w-0 max-w-full space-y-2.5 leading-relaxed text-zinc-200 tabular-nums ${textSize}`}>
      {cleanedThinking && (
        <div className="space-y-1.5">
          <button
            type="button"
            aria-expanded={thoughtsExpanded}
            onClick={() => {
              if (typeof navigator !== "undefined") {
                try {
                  navigator.vibrate?.(10);
                } catch {
                  // Ignore unsupported vibration errors
                }
              }
              setThoughtsExpanded((v) => !v);
            }}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] px-3 py-1.5 text-[11px] font-semibold text-zinc-400 hover:text-zinc-200 transition"
          >
            <Brain className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>Thought Process</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                thoughtsExpanded ? "rotate-180" : ""
              }`}
            />
          </button>

          {thoughtsExpanded && (
            <div className="ai-briefing-thoughts max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-white/[0.08] bg-[#0D0D0F]/60 px-3 py-2.5 text-[11px] leading-relaxed text-zinc-400 whitespace-pre-wrap">
              {cleanedThinking}
            </div>
          )}
        </div>
      )}

      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            if (block.level <= 2) {
              return (
                <div
                  key={idx}
                  className="flex items-center gap-2 pt-1.5 pb-1 border-b border-white/[0.08]"
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-1 rounded-full bg-emerald-400 shrink-0"
                  />
                  <h4 className="text-xs sm:text-sm font-bold tracking-tight text-white">
                    {renderInline(block.text)}
                  </h4>
                </div>
              );
            }
            return (
              <h5
                key={idx}
                className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-400 pt-1"
              >
                {renderInline(block.text)}
              </h5>
            );
          }

          case "table": {
            const effectiveAligns = block.headers.map((_, colIdx) => {
              const explicit = block.aligns[colIdx];
              if (explicit !== "left") return explicit;
              const nonEmpty = block.rows
                .map((r) => r[colIdx] || "")
                .filter((v) => v.trim() !== "");
              if (nonEmpty.length > 0 && nonEmpty.every((v) => NUMERIC_CELL_RE.test(v))) {
                return "right" as const;
              }
              return "left" as const;
            });

            return (
              <div
                key={idx}
                data-scroll-x="true"
                className="ai-briefing-table ai-briefing-table-scroll w-full max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#16161A]"
              >
                <table className="w-full border-collapse text-[11px] sm:text-xs tabular-nums">
                  <thead>
                    <tr className="bg-white/[0.05] border-b border-white/10">
                      {block.headers.map((head, hIdx) => (
                        <th
                          key={hIdx}
                          className={`px-3 py-2 font-bold text-zinc-200 whitespace-nowrap ${
                            effectiveAligns[hIdx] === "right"
                              ? "text-right"
                              : effectiveAligns[hIdx] === "center"
                              ? "text-center"
                              : "text-left"
                          }`}
                        >
                          {renderInline(head, true)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className={rIdx % 2 === 1 ? "bg-white/[0.02]" : undefined}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-3 py-2 text-zinc-200 align-top ${
                              effectiveAligns[cIdx] === "right"
                                ? "text-right font-mono whitespace-nowrap"
                                : effectiveAligns[cIdx] === "center"
                                ? "text-center"
                                : "text-left"
                            }`}
                          >
                            {renderInline(cell, true)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          case "callout":
            return (
              <div
                key={idx}
                className="liquid-glass rounded-xl border border-emerald-500/25 border-l-2 border-l-emerald-400 bg-emerald-500/[0.07] px-3.5 py-2.5 text-zinc-100"
              >
                {renderInline(block.text)}
              </div>
            );

          case "blockquote":
            return (
              <blockquote
                key={idx}
                className="liquid-glass rounded-xl border-l-2 border-l-emerald-400 px-3.5 py-2.5 space-y-1 text-zinc-100"
              >
                {block.lines.map((line, qIdx) => (
                  <p key={qIdx}>{renderInline(line)}</p>
                ))}
              </blockquote>
            );

          case "list":
            return (
              <div key={idx} className="space-y-1.5">
                {block.items.map((item, lIdx) => (
                  <div
                    key={lIdx}
                    style={item.indent > 0 ? { paddingLeft: `${item.indent * 14}px` } : undefined}
                    className="flex items-start gap-2"
                  >
                    <span className="mt-0.5 shrink-0 text-[11px] font-mono font-bold text-emerald-400 select-none">
                      {item.marker}
                    </span>
                    <span className="min-w-0 flex-1">{renderInline(item.text)}</span>
                  </div>
                ))}
              </div>
            );

          case "hr":
            return <hr key={idx} className="border-t border-white/10 my-2" />;

          case "paragraph":
            return <p key={idx}>{renderInline(block.text)}</p>;
        }
      })}
    </div>
  );
}
