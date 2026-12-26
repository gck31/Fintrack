"use client";

import React from "react";
import { History, IndianRupee, Trash2, X } from "lucide-react";
import type { DailyLedgerEntryRecord } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { BottomSheet } from "../../BottomSheet";
import { CategoryIcon, type DayCategoryGroup } from "./dailyLedgerHelpers";

interface DailyHistorySheetProps {
  activeHistoryGroup: DayCategoryGroup | null;
  selectedDay: number | null;
  selectedDayHeading: string;
  saveState: "idle" | "saving" | "saved";
  historyDraftAmounts: Record<string, string>;
  setHistoryDraftAmounts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  historyDraftNotes: Record<string, string>;
  setHistoryDraftNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  hasPendingEntry: (entryId: string) => boolean;
  onScheduleEntrySave: (
    entry: DailyLedgerEntryRecord,
    nextAmountStr: string,
    nextNoteStr: string,
    immediate?: boolean
  ) => void;
  onDeleteEntry: (entry: DailyLedgerEntryRecord) => void;
  onClose: () => void;
}

export function DailyHistorySheet({
  activeHistoryGroup,
  selectedDay,
  selectedDayHeading,
  saveState,
  historyDraftAmounts,
  setHistoryDraftAmounts,
  historyDraftNotes,
  setHistoryDraftNotes,
  hasPendingEntry,
  onScheduleEntrySave,
  onDeleteEntry,
  onClose,
}: DailyHistorySheetProps) {
  return (
    <BottomSheet
      open={Boolean(activeHistoryGroup && selectedDay)}
      onClose={onClose}
      ariaLabel={
        activeHistoryGroup ? `${activeHistoryGroup.categoryLabel} entry history` : "Entry history"
      }
      maxWidthClass="sm:max-w-md"
      backdropClassName="bg-black/75 backdrop-blur-sm"
      panelClassName="rounded-t-2xl sm:rounded-2xl bg-[#16161A] border border-white/15 p-4 sm:p-5 space-y-4 shadow-2xl flex flex-col"
    >
      {activeHistoryGroup && (
        <>
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center border shrink-0"
                style={{
                  backgroundColor: `${activeHistoryGroup.colorHex}1F`,
                  borderColor: `${activeHistoryGroup.colorHex}55`,
                  color: activeHistoryGroup.colorHex,
                }}
              >
                <CategoryIcon iconKey={activeHistoryGroup.iconKey} className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                  <span className="truncate">{activeHistoryGroup.categoryLabel}</span>
                  <History className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {selectedDayHeading} ·{" "}
                  <span className="text-emerald-400 font-bold">
                    {formatINR(activeHistoryGroup.total)}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close entry history"
              className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="overflow-y-auto space-y-2.5 pr-0.5 flex-1">
            {activeHistoryGroup.entries.length === 0 ? (
              <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-5 text-center text-xs text-zinc-400">
                No saved entries for {activeHistoryGroup.categoryLabel} on this day yet.
              </div>
            ) : (
              activeHistoryGroup.entries.map((entry, idx) => {
                const amtVal =
                  historyDraftAmounts[entry.id] !== undefined
                    ? historyDraftAmounts[entry.id]
                    : entry.amount > 0
                    ? String(entry.amount)
                    : "";
                const noteVal =
                  historyDraftNotes[entry.id] !== undefined
                    ? historyDraftNotes[entry.id]
                    : entry.note;

                return (
                  <div
                    key={entry.id}
                    className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-2.5 flex items-center gap-2 min-w-0"
                  >
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 w-5 text-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="relative flex-1 min-w-[80px]">
                      <IndianRupee className="h-3 w-3 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        aria-label={`${activeHistoryGroup.categoryLabel} history amount ${idx + 1}`}
                        value={amtVal}
                        onChange={(e) => {
                          const nextAmt = e.target.value;
                          setHistoryDraftAmounts((prev) => ({ ...prev, [entry.id]: nextAmt }));
                          onScheduleEntrySave(entry, nextAmt, noteVal, false);
                        }}
                        onBlur={() => {
                          if (
                            hasPendingEntry(entry.id) ||
                            historyDraftAmounts[entry.id] !== undefined ||
                            historyDraftNotes[entry.id] !== undefined
                          ) {
                            onScheduleEntrySave(entry, amtVal, noteVal, true);
                          }
                        }}
                        className="w-full min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 pl-7 pr-2 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label={`${activeHistoryGroup.categoryLabel} history note ${idx + 1}`}
                      placeholder="Note"
                      value={noteVal}
                      onChange={(e) => {
                        const nextNote = e.target.value;
                        setHistoryDraftNotes((prev) => ({ ...prev, [entry.id]: nextNote }));
                        onScheduleEntrySave(entry, amtVal, nextNote, false);
                      }}
                      onBlur={() => {
                        if (
                          hasPendingEntry(entry.id) ||
                          historyDraftAmounts[entry.id] !== undefined ||
                          historyDraftNotes[entry.id] !== undefined
                        ) {
                          onScheduleEntrySave(entry, amtVal, noteVal, true);
                        }
                      }}
                      className="w-24 sm:w-32 min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
                    />
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry)}
                      aria-label={`Delete entry ${idx + 1}`}
                      title="Delete entry"
                      className="cursor-pointer shrink-0 min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.04] hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 flex items-center justify-center transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            <span className="text-[11px] text-zinc-400">
              {saveState === "saving"
                ? "Saving changes..."
                : saveState === "saved"
                ? "All edits saved"
                : "Edits auto-save offline"}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition"
            >
              Done
            </button>
          </div>
        </>
      )}
    </BottomSheet>
  );
}
