"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  IndianRupee,
  Loader2,
  Pin,
  PinOff,
  Plus,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/format";
import { BottomSheet } from "../../BottomSheet";
import { CategoryIconBadge } from "./CategoryIconBadge";
import {
  CategoryIcon,
  CUSTOM_COLOR_SWATCHES,
  CUSTOM_ICON_KEYS,
  PRESET_CATEGORIES,
  type DayCategoryGroup,
} from "./dailyLedgerHelpers";

interface DailyDayEditorProps {
  activeMonthLabel: string;
  selectedDay: number;
  selectedDateStr: string;
  selectedDayHeading: string;
  selectedDayShortHeading: string;
  selectedDayTotal: number;
  totalDaysInMonth: number;
  swipeDir: 1 | -1;
  saveState: "idle" | "saving" | "saved";
  dayCategoryGroups: DayCategoryGroup[];
  monthlyCategoryTotals: Map<string, number>;
  openQuickAddKey: string | null;
  setOpenQuickAddKey: React.Dispatch<React.SetStateAction<string | null>>;
  quickDraftAmounts: Record<string, string>;
  setQuickDraftAmounts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  quickDraftNotes: Record<string, string>;
  setQuickDraftNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  showAddPicker: boolean;
  setShowAddPicker: React.Dispatch<React.SetStateAction<boolean>>;
  customLabel: string;
  setCustomLabel: React.Dispatch<React.SetStateAction<string>>;
  customIconKey: string;
  setCustomIconKey: React.Dispatch<React.SetStateAction<string>>;
  customColorHex: string;
  setCustomColorHex: React.Dispatch<React.SetStateAction<string>>;
  onCloseDay: () => void;
  onStepDay: (delta: -1 | 1) => void;
  onQuickAddSubmit: (group: DayCategoryGroup, options?: { closeAfter?: boolean }) => void;
  onTogglePin: (group: DayCategoryGroup) => void;
  onRemoveTransientCategory: (categoryKey: string) => void;
  onOpenHistory: (group: DayCategoryGroup) => void;
  onRowDoubleClick: (e: React.MouseEvent, group: DayCategoryGroup) => void;
  onRowPointerUp: (e: React.PointerEvent, group: DayCategoryGroup) => void;
  onAddPresetField: (preset: {
    key: string;
    label: string;
    iconKey: string;
    colorHex: string;
  }) => void;
  onAddCustomField: (e: React.FormEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
}

export function DailyDayEditor({
  activeMonthLabel,
  selectedDay,
  selectedDateStr,
  selectedDayHeading,
  selectedDayShortHeading,
  selectedDayTotal,
  totalDaysInMonth,
  swipeDir,
  saveState,
  dayCategoryGroups,
  monthlyCategoryTotals,
  openQuickAddKey,
  setOpenQuickAddKey,
  quickDraftAmounts,
  setQuickDraftAmounts,
  quickDraftNotes,
  setQuickDraftNotes,
  showAddPicker,
  setShowAddPicker,
  customLabel,
  setCustomLabel,
  customIconKey,
  setCustomIconKey,
  customColorHex,
  setCustomColorHex,
  onCloseDay,
  onStepDay,
  onQuickAddSubmit,
  onTogglePin,
  onRemoveTransientCategory,
  onOpenHistory,
  onRowDoubleClick,
  onRowPointerUp,
  onAddPresetField,
  onAddCustomField,
  onTouchStart,
  onTouchEnd,
}: DailyDayEditorProps) {
  return (
    <div
      data-no-tab-swipe="true"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-5 min-w-0 flex flex-col justify-between gap-4 overflow-hidden min-h-[calc(100dvh-13.5rem)] lg:min-h-0"
    >
      <div className="space-y-4">
        {/* Clean Day Top Bar */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
          <button
            type="button"
            onClick={onCloseDay}
            aria-label={`Back to ${activeMonthLabel} calendar`}
            className="cursor-pointer lg:hidden min-h-[40px] min-w-[40px] shrink-0 inline-flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2.5 text-xs font-semibold text-zinc-200"
          >
            <ArrowLeft className="h-4 w-4 text-emerald-400" />
            <span className="hidden sm:inline font-mono">{activeMonthLabel}</span>
          </button>

          {/* Center: Day Stepper */}
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <button
              type="button"
              disabled={selectedDay <= 1}
              onClick={() => onStepDay(-1)}
              aria-label="Previous day"
              className="cursor-pointer disabled:opacity-30 min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-300 shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-xs sm:text-sm font-bold text-white truncate px-0.5">
              <span className="sm:hidden">{selectedDayShortHeading}</span>
              <span className="hidden sm:inline">{selectedDayHeading}</span>
            </div>
            <button
              type="button"
              disabled={selectedDay >= totalDaysInMonth}
              onClick={() => onStepDay(1)}
              aria-label="Next day"
              className="cursor-pointer disabled:opacity-30 min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-300 shrink-0"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Right: Live Day Total + Saved Status + Desktop Close */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <div className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                {formatINR(selectedDayTotal)}
              </div>
              <div className="h-4 flex items-center justify-end">
                {saveState === "saving" ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saving
                  </span>
                ) : saveState === "saved" ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                    <Check className="h-3 w-3" />
                    Saved
                  </span>
                ) : (
                  <span className="text-[11px] text-zinc-500">Total</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseDay}
              aria-label="Close day editor"
              className="cursor-pointer hidden lg:flex shrink-0 min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] items-center justify-center text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${activeMonthLabel}-${selectedDay}`}
            initial={{ opacity: 0, x: swipeDir * 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: swipeDir * -22 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="space-y-3"
          >
            {dayCategoryGroups.length === 0 ? (
              <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-5 text-center space-y-1">
                <p className="text-xs font-medium text-zinc-300">Empty day sheet</p>
                <p className="text-[11px] text-zinc-500">
                  Tap <strong className="text-zinc-300">+ Add Field</strong> below to log an expense
                  or swipe left/right to flip days.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {dayCategoryGroups.map((group) => {
                  const qKey = `${selectedDateStr}::${group.categoryKey}`;
                  const hasEntries = group.entries.length > 0;
                  const showFirstEntryBox = !hasEntries && group.total === 0;
                  const isQuickAddOpen = showFirstEntryBox || openQuickAddKey === group.categoryKey;
                  const quickAmt = quickDraftAmounts[qKey] ?? "";
                  const quickNote = quickDraftNotes[qKey] ?? "";
                  const monthCum = monthlyCategoryTotals.get(group.categoryKey) ?? 0;

                  return (
                    <div
                      key={group.categoryKey}
                      onDoubleClick={(e) => onRowDoubleClick(e, group)}
                      onPointerUp={(e) => onRowPointerUp(e, group)}
                      className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] hover:border-white/15 p-3 space-y-2.5 transition"
                    >
                      {/* Single Clean Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CategoryIconBadge
                            label={group.categoryLabel}
                            iconKey={group.iconKey}
                            colorHex={group.colorHex}
                            dayTotal={group.total}
                            monthTotal={monthCum}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-mono font-bold text-white tabular-nums">
                                {group.total > 0 ? formatINR(group.total) : "₹0"}
                              </span>
                              {group.entries.length > 1 && (
                                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[11px] font-mono tabular-nums font-semibold text-emerald-300">
                                  {group.entries.length}x
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {hasEntries ? group.categoryLabel : "Enter first amount"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {hasEntries && (
                            <button
                              type="button"
                              onClick={() => onOpenHistory(group)}
                              aria-label={`View ${group.categoryLabel} history`}
                              title={`View ${group.categoryLabel} history (${group.entries.length})`}
                              className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-zinc-300 hover:text-white inline-flex items-center justify-center transition"
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (showFirstEntryBox) return;
                              setOpenQuickAddKey((cur) =>
                                cur === group.categoryKey ? null : group.categoryKey
                              );
                            }}
                            title={`Add ${group.categoryLabel} amount`}
                            aria-label={`Add ${group.categoryLabel} amount`}
                            className={`cursor-pointer min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center transition ${
                              openQuickAddKey === group.categoryKey
                                ? "bg-emerald-500 text-black border-emerald-400"
                                : "bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300"
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onTogglePin(group)}
                            aria-pressed={group.isPinned}
                            title={
                              group.isPinned
                                ? `Unpin ${group.categoryLabel} from month`
                                : `Pin ${group.categoryLabel} to every day of ${activeMonthLabel}`
                            }
                            className={`cursor-pointer min-h-[40px] min-w-[40px] px-2.5 rounded-lg border inline-flex items-center justify-center gap-1 text-[11px] font-medium transition ${
                              group.isPinned
                                ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
                                : "bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white"
                            }`}
                          >
                            {group.isPinned ? (
                              <Pin className="h-3.5 w-3.5" />
                            ) : (
                              <PinOff className="h-3.5 w-3.5" />
                            )}
                            <span className="hidden sm:inline">
                              {group.isPinned ? "Pinned" : "Pin"}
                            </span>
                          </button>

                          {!hasEntries && !group.isPinned && (
                            <button
                              type="button"
                              onClick={() => onRemoveTransientCategory(group.categoryKey)}
                              aria-label={`Remove ${group.categoryLabel} field`}
                              title="Remove field"
                              className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.04] hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 flex items-center justify-center transition"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Quick-Add Box */}
                      <AnimatePresence initial={false}>
                        {isQuickAddOpen && (
                          <motion.form
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            onSubmit={(e) => {
                              e.preventDefault();
                              onQuickAddSubmit(group, { closeAfter: true });
                            }}
                            onBlur={(e) => {
                              if (
                                showFirstEntryBox &&
                                Number(quickAmt) > 0 &&
                                !e.currentTarget.contains(e.relatedTarget as Node | null)
                              ) {
                                onQuickAddSubmit(group, { closeAfter: true });
                              }
                            }}
                            className="overflow-hidden"
                          >
                            <div className="flex items-center gap-1.5 pt-1 min-w-0">
                              <div className="relative flex-1 min-w-[84px]">
                                <IndianRupee className="h-3 w-3 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  autoFocus={openQuickAddKey === group.categoryKey}
                                  aria-label={`Add ${group.categoryLabel} amount`}
                                  placeholder={hasEntries ? "+ Add ₹" : "0"}
                                  value={quickAmt}
                                  onChange={(e) =>
                                    setQuickDraftAmounts((prev) => ({
                                      ...prev,
                                      [qKey]: e.target.value,
                                    }))
                                  }
                                  className="w-full min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 pl-7 pr-2.5 py-2 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                                />
                              </div>

                              <input
                                type="text"
                                aria-label={`${group.categoryLabel} note`}
                                placeholder="Note"
                                value={quickNote}
                                onChange={(e) =>
                                  setQuickDraftNotes((prev) => ({
                                    ...prev,
                                    [qKey]: e.target.value,
                                  }))
                                }
                                className="w-24 sm:w-28 min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
                              />

                              <button
                                type="submit"
                                aria-label={`Save ${group.categoryLabel} entry`}
                                className="cursor-pointer shrink-0 min-h-[40px] min-w-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center transition"
                              >
                                <Check className="h-4 w-4" />
                              </button>

                              {!showFirstEntryBox && (
                                <button
                                  type="button"
                                  onClick={() => setOpenQuickAddKey(null)}
                                  aria-label="Cancel quick add"
                                  className="cursor-pointer shrink-0 min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-zinc-400 flex items-center justify-center"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </motion.form>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom-Anchored Add Field Button (opens focused BottomSheet) */}
      <div className="pt-2 border-t border-white/[0.06]">
        <button
          type="button"
          onClick={() => setShowAddPicker(true)}
          className="cursor-pointer w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-bold text-emerald-300 transition"
        >
          <Plus className="h-4 w-4" />
          Add Field
        </button>
      </div>

      {/* Focused Add Field & Custom Category BottomSheet */}
      <BottomSheet
        open={showAddPicker}
        onClose={() => setShowAddPicker(false)}
        ariaLabel="Add expense category field"
        maxWidthClass="sm:max-w-md"
        backdropClassName="bg-black/75 backdrop-blur-sm"
        panelClassName="rounded-t-3xl sm:rounded-3xl bg-[#16161A] border border-white/15 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
          <div>
            <h3 className="text-sm font-bold text-white">Add Category Field</h3>
            <p className="text-[11px] text-zinc-400">Pick a preset or create a custom category</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddPicker(false)}
            aria-label="Close add field picker"
            className="cursor-pointer min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Everyday Categories
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PRESET_CATEGORIES.map((preset) => {
              const exists = dayCategoryGroups.some((g) => g.categoryKey === preset.key);
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onAddPresetField(preset)}
                  className={`cursor-pointer min-h-[40px] flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition ${
                    exists
                      ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                      : "bg-[#0D0D0F] hover:bg-white/[0.08] border-white/[0.08] text-zinc-200"
                  }`}
                >
                  <span
                    className="h-6 w-6 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${preset.colorHex}22`,
                      color: preset.colorHex,
                    }}
                  >
                    <CategoryIcon iconKey={preset.iconKey} className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Category Adder */}
        <form onSubmit={onAddCustomField} className="pt-3 border-t border-white/[0.08] space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Custom Category
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="e.g. Pet Care, Books..."
              className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500/50"
            />
            <button
              type="submit"
              className="cursor-pointer shrink-0 min-h-[40px] min-w-[64px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-3.5 py-2"
            >
              Add
            </button>
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {CUSTOM_ICON_KEYS.map((ik) => (
                <button
                  key={ik}
                  type="button"
                  onClick={() => setCustomIconKey(ik)}
                  aria-label={`Choose ${ik} icon`}
                  className={`cursor-pointer min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center ${
                    customIconKey === ik
                      ? "bg-white/15 border-emerald-400 text-white"
                      : "bg-[#0D0D0F] border-white/10 text-zinc-400"
                  }`}
                >
                  <CategoryIcon iconKey={ik} className="h-4 w-4" />
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {CUSTOM_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCustomColorHex(hex)}
                  aria-label={`Choose color ${hex}`}
                  className={`cursor-pointer h-10 w-10 rounded-xl border flex items-center justify-center transition ${
                    customColorHex === hex
                      ? "bg-white/10 border-white/60"
                      : "bg-transparent border-transparent hover:bg-white/[0.05]"
                  }`}
                >
                  <span
                    className={`h-6 w-6 rounded-full border-2 ${
                      customColorHex === hex ? "border-white scale-110" : "border-transparent"
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                </button>
              ))}
            </div>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
