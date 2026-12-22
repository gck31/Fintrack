"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coffee,
  Copy,
  Dumbbell,
  Film,
  Gift,
  HeartPulse,
  History,
  Home,
  IndianRupee,
  Loader2,
  Package,
  Pin,
  PinOff,
  Plus,
  Scissors,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Utensils,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import {
  db,
  deleteDailyLedgerEntryLocal,
  saveDailyLedgerEntryLocal,
  saveDailyLedgerLocal,
  saveDailyLedgerPinLocal,
  saveDailyLedgerPinsBulkLocal,
  type DailyLedgerEntryRecord,
  type DailyLedgerPinRecord,
  type DailyLedgerRecord,
} from "@/lib/db";
import { formatINR, nowUtcIso } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface CategoryPreset {
  key: string;
  label: string;
  iconKey: string;
  colorHex: string;
}

const PRESET_CATEGORIES: CategoryPreset[] = [
  { key: "food", label: "Food", iconKey: "utensils", colorHex: "#F97316" },
  { key: "grocery", label: "Grocery", iconKey: "shopping-basket", colorHex: "#10B981" },
  { key: "travel", label: "Travel", iconKey: "car", colorHex: "#3B82F6" },
  { key: "shopping", label: "Shopping", iconKey: "shopping-bag", colorHex: "#8B5CF6" },
  { key: "grooming-spa", label: "Grooming / Spa", iconKey: "scissors", colorHex: "#EC4899" },
  { key: "internet", label: "Internet", iconKey: "wifi", colorHex: "#06B6D4" },
  { key: "recharges", label: "Recharges", iconKey: "smartphone", colorHex: "#14B8A6" },
  { key: "utilities", label: "Utilities", iconKey: "zap", colorHex: "#EAB308" },
  { key: "health", label: "Health", iconKey: "heart-pulse", colorHex: "#EF4444" },
  { key: "entertainment", label: "Entertainment", iconKey: "film", colorHex: "#A855F7" },
  { key: "coffee-snacks", label: "Coffee / Snacks", iconKey: "coffee", colorHex: "#F59E0B" },
  { key: "misc", label: "Misc", iconKey: "package", colorHex: "#94A3B8" },
];

const CUSTOM_COLOR_SWATCHES = [
  "#10B981",
  "#3B82F6",
  "#F97316",
  "#EC4899",
  "#8B5CF6",
  "#06B6D4",
  "#EAB308",
  "#EF4444",
];

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  utensils: Utensils,
  "shopping-basket": ShoppingBasket,
  car: Car,
  "shopping-bag": ShoppingBag,
  scissors: Scissors,
  wifi: Wifi,
  smartphone: Smartphone,
  zap: Zap,
  "heart-pulse": HeartPulse,
  film: Film,
  coffee: Coffee,
  package: Package,
  tag: Tag,
  sparkles: Sparkles,
  home: Home,
  gift: Gift,
  book: BookOpen,
  dumbbell: Dumbbell,
};

const CUSTOM_ICON_KEYS = ["tag", "sparkles", "home", "gift", "book", "dumbbell", "utensils", "car"] as const;

function CategoryIcon({
  iconKey,
  className = "h-4 w-4",
  style,
}: {
  iconKey: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[iconKey] || Tag;
  return <Icon className={className} style={style} />;
}

function makeMonthLabel(year: number, monthNum: number): string {
  return `${SHORT_MONTHS[monthNum - 1]}-${String(year).slice(-2)}`;
}

function makeDateStr(year: number, monthNum: number, dayNum: number): string {
  return `${year}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
}

function getPreviousYearMonth(year: number, monthNum: number): { year: number; monthNum: number } {
  if (monthNum === 1) return { year: year - 1, monthNum: 12 };
  return { year, monthNum: monthNum - 1 };
}

function getNextYearMonth(year: number, monthNum: number): { year: number; monthNum: number } {
  if (monthNum === 12) return { year: year + 1, monthNum: 1 };
  return { year, monthNum: monthNum + 1 };
}

function slugifyCategory(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "custom"
  );
}

function newEntryId(): string {
  return `dle-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

function formatCalendarCompact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `${sign}₹${Number((abs / 10000000).toFixed(1))}Cr`;
  if (abs >= 100000) return `${sign}₹${Number((abs / 100000).toFixed(1))}L`;
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₹${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}K`;
  }
  return formatINR(amount);
}

function dispatchLocalChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
  }
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, input, textarea, select, a"));
}

interface CategoryIconBadgeProps {
  label: string;
  iconKey: string;
  colorHex: string;
  dayTotal: number;
  monthTotal: number;
}

/**
 * Icon-first category badge with spring press feedback that reveals the category name,
 * today's spend, and month-to-date cumulative spend on hover (desktop) or press-and-hold (touch).
 */
function CategoryIconBadge({ label, iconKey, colorHex, dayTotal, monthTotal }: CategoryIconBadgeProps) {
  const [revealed, setRevealed] = useState(false);
  const [pressing, setPressing] = useState(false);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    clearTimers();
    setPressing(true);
    pressTimerRef.current = setTimeout(() => {
      setRevealed(true);
      setPressing(false);
      triggerHaptic(10);
    }, 280);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    setPressing(false);
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (revealed) {
      hideTimerRef.current = setTimeout(() => setRevealed(false), 2000);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <motion.button
        type="button"
        aria-label={label}
        title={label}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        animate={pressing ? { scale: 0.92 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 460, damping: 26 }}
        onMouseEnter={() => setRevealed(true)}
        onMouseLeave={() => setRevealed(false)}
        onFocus={() => setRevealed(true)}
        onBlur={() => setRevealed(false)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => e.preventDefault()}
        className="select-none touch-manipulation h-10 w-10 rounded-xl flex items-center justify-center border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        style={{
          backgroundColor: `${colorHex}1F`,
          borderColor: `${colorHex}55`,
          color: colorHex,
        }}
      >
        <CategoryIcon iconKey={iconKey} className="h-[18px] w-[18px]" />
      </motion.button>
      <span className="sr-only">{label}</span>

      <AnimatePresence>
        {revealed && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="pointer-events-none absolute left-0 bottom-full mb-2 z-30 whitespace-nowrap rounded-xl bg-[#16161A] border border-white/15 px-3 py-1.5 text-[11px] text-white shadow-2xl"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorHex }} />
              <span>{label}</span>
              {dayTotal > 0 && (
                <span className="font-mono text-emerald-400">· {formatINR(dayTotal)}</span>
              )}
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
              Month-to-date: <span className="text-zinc-200 font-semibold">{formatINR(monthTotal)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface DayCategorySummary {
  key: string;
  label: string;
  iconKey: string;
  colorHex: string;
  total: number;
}

interface CalendarDayCellProps {
  dayNum: number;
  dayTotal: number;
  categories: DayCategorySummary[];
  monthCategoryTotals: Map<string, number>;
  isSelected: boolean;
  isToday: boolean;
  onSelect: (dayNum: number) => void;
}

function CalendarDayCell({
  dayNum,
  dayTotal,
  categories,
  monthCategoryTotals,
  isSelected,
  isToday,
  onSelect,
}: CalendarDayCellProps) {
  const [peekOpen, setPeekOpen] = useState(false);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressedRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" || categories.length === 0) return;
    clearTimers();
    longPressedRef.current = false;
    pressTimerRef.current = setTimeout(() => {
      longPressedRef.current = true;
      setPeekOpen(true);
      triggerHaptic(10);
    }, 340);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (longPressedRef.current) {
      hideTimerRef.current = setTimeout(() => setPeekOpen(false), 2200);
    }
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    onSelect(dayNum);
  };

  return (
    <div className="relative min-w-0">
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: "spring", stiffness: 460, damping: 28 }}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => {
          if (categories.length > 0) e.preventDefault();
        }}
        className={`w-full cursor-pointer group min-w-0 overflow-hidden min-h-[60px] sm:min-h-[84px] rounded-xl p-1.5 sm:p-2 border text-left flex flex-col justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
          isSelected
            ? "bg-emerald-500/15 border-emerald-500/70 ring-1 ring-emerald-500/40"
            : dayTotal > 0
            ? "bg-[#0D0D0F] border-white/10 hover:border-emerald-500/40"
            : "bg-[#0D0D0F]/70 border-white/[0.06] hover:border-white/20"
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span
            className={`text-[11px] sm:text-xs font-mono font-bold ${
              isSelected
                ? "text-emerald-300"
                : isToday
                ? "text-amber-400"
                : "text-zinc-300"
            }`}
          >
            {dayNum}
          </span>
          {isToday && <span title="Today" className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
        </div>

        <div className="space-y-1 w-full">
          {categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {categories.slice(0, 3).map((cat) => (
                <span
                  key={cat.key}
                  title={`${cat.label}: ${formatINR(cat.total)} (Month: ${formatINR(
                    monthCategoryTotals.get(cat.key) ?? cat.total
                  )})`}
                  className="h-4 w-4 sm:h-5 sm:w-5 rounded-md flex items-center justify-center border"
                  style={{
                    backgroundColor: `${cat.colorHex}22`,
                    borderColor: `${cat.colorHex}55`,
                    color: cat.colorHex,
                  }}
                >
                  <CategoryIcon iconKey={cat.iconKey} className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                </span>
              ))}
              {categories.length > 3 && (
                <span className="text-[9px] font-mono text-zinc-400">+{categories.length - 3}</span>
              )}
            </div>
          )}

          {dayTotal > 0 && (
            <div className="text-[10px] sm:text-xs font-mono font-bold tabular-nums text-emerald-400 truncate">
              <span className="sm:hidden">{formatCalendarCompact(dayTotal)}</span>
              <span className="hidden sm:inline">{formatINR(dayTotal)}</span>
            </div>
          )}
        </div>
      </motion.button>

      {/* Press-and-hold mobile preview tooltip */}
      <AnimatePresence>
        {peekOpen && categories.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-40 min-w-[175px] rounded-xl bg-[#16161A] border border-white/15 p-2.5 shadow-2xl space-y-1.5"
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 border-b border-white/[0.08] pb-1">
              <span>Day {dayNum}</span>
              <span className="font-bold text-emerald-400">{formatINR(dayTotal)}</span>
            </div>
            {categories.map((cat) => (
              <div key={cat.key} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-zinc-200 truncate">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: cat.colorHex }} />
                  <span className="truncate">{cat.label}</span>
                </span>
                <span className="font-mono font-semibold text-white shrink-0">{formatINR(cat.total)}</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface DayCategoryGroup {
  categoryKey: string;
  categoryLabel: string;
  iconKey: string;
  colorHex: string;
  isPinned: boolean;
  sortOrder: number;
  entries: DailyLedgerEntryRecord[];
  total: number;
}

export function DailyLedgerTool({
  autoOpenToday = false,
}: {
  autoOpenToday?: boolean;
} = {}) {
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth() + 1); // 1..12

  const [ledgers, setLedgers] = useState<DailyLedgerRecord[]>([]);
  const [pins, setPins] = useState<DailyLedgerPinRecord[]>([]);
  const [entries, setEntries] = useState<DailyLedgerEntryRecord[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [swipeDir, setSwipeDir] = useState<1 | -1>(1);
  const [monthSwipeDir, setMonthSwipeDir] = useState<1 | -1>(1);
  const [isMobileScreen, setIsMobileScreen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const handledTodayIntentRef = useRef(false);

  // Custom Month/Year selector popover state
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(today.getFullYear());
  const monthPickerRef = useRef<HTMLDivElement | null>(null);

  // Day form transient state (unpersisted added categories + inline quick-add boxes)
  const [addedDayCategories, setAddedDayCategories] = useState<
    Record<string, Array<{ key: string; label: string; iconKey: string; colorHex: string }>>
  >({});
  const [openQuickAddKey, setOpenQuickAddKey] = useState<string | null>(null);
  const [quickDraftAmounts, setQuickDraftAmounts] = useState<Record<string, string>>({});
  const [quickDraftNotes, setQuickDraftNotes] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  // Entry History Modal state (double-click / double-tap on a category row)
  const [historyCategoryKey, setHistoryCategoryKey] = useState<string | null>(null);
  const [historyDraftAmounts, setHistoryDraftAmounts] = useState<Record<string, string>>({});
  const [historyDraftNotes, setHistoryDraftNotes] = useState<Record<string, string>>({});

  // Add Field Picker state
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [customLabel, setCustomLabel] = useState("");
  const [customIconKey, setCustomIconKey] = useState<string>("tag");
  const [customColorHex, setCustomColorHex] = useState<string>("#10B981");

  // Debounce timers for history inline editing + touch gesture refs
  const pendingTimersRef = useRef<
    Map<string, { timer: ReturnType<typeof setTimeout>; flush: () => Promise<void> }>
  >(new Map());
  const savedBadgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRowTapRef = useRef<{ key: string; time: number } | null>(null);
  const daySwipeStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const calSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const activeMonthLabel = useMemo(() => makeMonthLabel(viewYear, viewMonth), [viewYear, viewMonth]);
  const prevYm = useMemo(() => getPreviousYearMonth(viewYear, viewMonth), [viewYear, viewMonth]);
  const prevMonthLabel = useMemo(
    () => makeMonthLabel(prevYm.year, prevYm.monthNum),
    [prevYm.year, prevYm.monthNum]
  );

  const loadData = useCallback(async () => {
    try {
      const [allLedgers, allPins, allEntries] = await Promise.all([
        db.daily_ledgers.where("is_deleted").equals(0).toArray(),
        db.daily_ledger_pins.where("is_deleted").equals(0).toArray(),
        db.daily_ledger_entries.where("is_deleted").equals(0).toArray(),
      ]);
      allLedgers.sort((a, b) => b.year - a.year || b.month_num - a.month_num);
      allPins.sort((a, b) => a.sort_order - b.sort_order);
      allEntries.sort((a, b) => a.day_num - b.day_num || a.entry_order - b.entry_order);
      setLedgers(allLedgers);
      setPins(allPins);
      setEntries(allEntries);
    } finally {
      setDataLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!autoOpenToday || !dataLoaded || handledTodayIntentRef.current) return;
    handledTodayIntentRef.current = true;
    const targetYear = today.getFullYear();
    const targetMonth = today.getMonth() + 1;
    const targetDay = today.getDate();
    const targetLabel = makeMonthLabel(targetYear, targetMonth);
    setViewYear(targetYear);
    setViewMonth(targetMonth);

    const ensureAndOpen = async () => {
      try {
        const existingLedgers = await db.daily_ledgers.where("is_deleted").equals(0).toArray();
        const hasTargetLedger = existingLedgers.some((l) => l.month_label === targetLabel);
        if (!hasTargetLedger) {
          const prev = getPreviousYearMonth(targetYear, targetMonth);
          const prevLabel = makeMonthLabel(prev.year, prev.monthNum);
          const allActivePins = await db.daily_ledger_pins.where("is_deleted").equals(0).toArray();
          const prevPinsToCarry = allActivePins
            .filter((p) => p.month_label === prevLabel && p.is_pinned === 1)
            .sort((a, b) => a.sort_order - b.sort_order);

          const ts = nowUtcIso();
          await saveDailyLedgerLocal({
            id: `dl-${targetLabel.toLowerCase()}`,
            month_label: targetLabel,
            year: targetYear,
            month_num: targetMonth,
            created_at: ts,
            updated_at: ts,
            is_deleted: 0,
          });
          if (prevPinsToCarry.length > 0) {
            await saveDailyLedgerPinsBulkLocal(
              prevPinsToCarry.map((pin, idx) => ({
                id: `dlp-${targetLabel.toLowerCase()}-${pin.category_key}`,
                month_label: targetLabel,
                category_key: pin.category_key,
                category_label: pin.category_label,
                icon_key: pin.icon_key,
                color_hex: pin.color_hex,
                sort_order: idx,
                is_pinned: 1,
                updated_at: ts,
                is_deleted: 0,
              }))
            );
          }
          dispatchLocalChange();
          await loadData();
        }
      } finally {
        setSelectedDay(targetDay);
      }
    };

    void ensureAndOpen();
  }, [autoOpenToday, dataLoaded, today, loadData]);

  useEffect(() => {
    loadData();
    const onSynced = () => loadData();
    window.addEventListener("fintrack:synced", onSynced);
    return () => {
      window.removeEventListener("fintrack:synced", onSynced);
    };
  }, [loadData]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobileScreen(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Close Month/Year popover on outside click (Back/Escape handled via global backStack)
  useEffect(() => {
    if (!monthPickerOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target as Node)) {
        setMonthPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [monthPickerOpen]);

  const flushAllPending = useCallback(async () => {
    const pending = Array.from(pendingTimersRef.current.values());
    pendingTimersRef.current.clear();
    for (const item of pending) {
      clearTimeout(item.timer);
    }
    if (pending.length > 0) {
      await Promise.all(pending.map((p) => p.flush()));
    }
  }, []);

  // Register Daily Ledger overlays/sheets on the global priority-aware LIFO back-stack
  useBackLayer(summaryOpen, () => setSummaryOpen(false), "daily-ledger-summary", 18);
  useBackLayer(
    selectedDay !== null,
    () => {
      void flushAllPending().then(() => setSelectedDay(null));
    },
    "daily-ledger-day",
    20
  );
  useBackLayer(showAddPicker, () => setShowAddPicker(false), "daily-ledger-add-picker", 25);
  useBackLayer(monthPickerOpen, () => setMonthPickerOpen(false), "daily-ledger-month-picker", 25);
  useBackLayer(
    historyCategoryKey !== null,
    () => {
      void flushAllPending().then(() => setHistoryCategoryKey(null));
    },
    "daily-ledger-history",
    30
  );

  useEffect(() => {
    return () => {
      void flushAllPending();
      if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
    };
  }, [flushAllPending]);

  const ledgerMonthSet = useMemo(() => new Set(ledgers.map((l) => l.month_label)), [ledgers]);

  const activeLedger = useMemo(
    () => ledgers.find((l) => l.month_label === activeMonthLabel) || null,
    [ledgers, activeMonthLabel]
  );

  const activeMonthPins = useMemo(
    () => pins.filter((p) => p.month_label === activeMonthLabel && p.is_pinned === 1),
    [pins, activeMonthLabel]
  );

  const prevMonthPins = useMemo(
    () => pins.filter((p) => p.month_label === prevMonthLabel && p.is_pinned === 1),
    [pins, prevMonthLabel]
  );

  const activeMonthEntries = useMemo(
    () => entries.filter((e) => e.month_label === activeMonthLabel),
    [entries, activeMonthLabel]
  );

  const totalDaysInMonth = useMemo(() => new Date(viewYear, viewMonth, 0).getDate(), [viewYear, viewMonth]);
  const leadingEmptyDays = useMemo(() => new Date(viewYear, viewMonth - 1, 1).getDay(), [viewYear, viewMonth]);

  // Day totals & distinct category indicators for the calendar grid
  const dayMetaMap = useMemo(() => {
    const map = new Map<number, { total: number; categories: DayCategorySummary[] }>();
    const catTotalsByDay = new Map<number, Map<string, DayCategorySummary>>();

    for (const entry of activeMonthEntries) {
      if (entry.amount <= 0) continue;
      let dayCats = catTotalsByDay.get(entry.day_num);
      if (!dayCats) {
        dayCats = new Map();
        catTotalsByDay.set(entry.day_num, dayCats);
      }
      const existing = dayCats.get(entry.category_key);
      if (existing) {
        existing.total = Math.round((existing.total + entry.amount) * 100) / 100;
      } else {
        dayCats.set(entry.category_key, {
          key: entry.category_key,
          label: entry.category_label,
          iconKey: entry.icon_key,
          colorHex: entry.color_hex,
          total: entry.amount,
        });
      }
    }

    for (const [dayNum, dayCats] of catTotalsByDay.entries()) {
      const cats = Array.from(dayCats.values());
      const total = Math.round(cats.reduce((acc, c) => acc + c.total, 0) * 100) / 100;
      map.set(dayNum, { total, categories: cats });
    }
    return map;
  }, [activeMonthEntries]);

  // Monthly Category Summary metrics + quick lookup map for month-to-date cumulative tooltips
  const monthlySummary = useMemo(() => {
    const catMap = new Map<
      string,
      { key: string; label: string; iconKey: string; colorHex: string; total: number; count: number }
    >();
    const activeDaysSet = new Set<number>();
    let monthTotal = 0;

    for (const entry of activeMonthEntries) {
      if (entry.amount <= 0) continue;
      monthTotal += entry.amount;
      activeDaysSet.add(entry.day_num);
      const existing = catMap.get(entry.category_key);
      if (existing) {
        existing.total = Math.round((existing.total + entry.amount) * 100) / 100;
        existing.count += 1;
      } else {
        catMap.set(entry.category_key, {
          key: entry.category_key,
          label: entry.category_label,
          iconKey: entry.icon_key,
          colorHex: entry.color_hex,
          total: entry.amount,
          count: 1,
        });
      }
    }

    const categories = Array.from(catMap.values()).sort((a, b) => b.total - a.total);
    const totalsByCategory = new Map<string, number>();
    for (const c of categories) totalsByCategory.set(c.key, c.total);

    return {
      totalSpend: Math.round(monthTotal * 100) / 100,
      activeDays: activeDaysSet.size,
      categories,
      totalsByCategory,
    };
  }, [activeMonthEntries]);

  const markSaved = useCallback(() => {
    setSaveState("saved");
    if (savedBadgeTimerRef.current) clearTimeout(savedBadgeTimerRef.current);
    savedBadgeTimerRef.current = setTimeout(() => {
      setSaveState((prev) => (prev === "saved" ? "idle" : prev));
    }, 2000);
  }, []);

  const switchMonth = async (nextYear: number, nextMonthNum: number) => {
    await flushAllPending();
    const prevKey = viewYear * 12 + viewMonth;
    const nextKey = nextYear * 12 + nextMonthNum;
    setMonthSwipeDir(nextKey >= prevKey ? 1 : -1);
    setSelectedDay(null);
    setShowAddPicker(false);
    setOpenQuickAddKey(null);
    setHistoryCategoryKey(null);
    setSummaryOpen(false);
    setMonthPickerOpen(false);
    setViewYear(nextYear);
    setViewMonth(nextMonthNum);
  };

  const handleSelectDay = async (dayNum: number) => {
    if (selectedDay === dayNum) return;
    await flushAllPending();
    if (selectedDay !== null) {
      setSwipeDir(dayNum > selectedDay ? 1 : -1);
    }
    setShowAddPicker(false);
    setOpenQuickAddKey(null);
    setHistoryCategoryKey(null);
    setSaveState("idle");
    setSelectedDay(dayNum);
  };

  const stepSelectedDay = async (delta: -1 | 1) => {
    if (selectedDay === null) return;
    const nextDay = selectedDay + delta;
    if (nextDay < 1 || nextDay > totalDaysInMonth) return;
    setSwipeDir(delta);
    triggerHaptic(10);
    await flushAllPending();
    setShowAddPicker(false);
    setOpenQuickAddKey(null);
    setHistoryCategoryKey(null);
    setSelectedDay(nextDay);
  };

  const handleCreateLedger = async (copyPrevPins: boolean) => {
    const ts = nowUtcIso();
    const created = await saveDailyLedgerLocal({
      id: `dl-${activeMonthLabel.toLowerCase()}`,
      month_label: activeMonthLabel,
      year: viewYear,
      month_num: viewMonth,
      created_at: ts,
      updated_at: ts,
      is_deleted: 0,
    });
    if (copyPrevPins && prevMonthPins.length > 0) {
      await saveDailyLedgerPinsBulkLocal(
        prevMonthPins.map((pin, idx) => ({
          id: `dlp-${activeMonthLabel.toLowerCase()}-${pin.category_key}`,
          month_label: activeMonthLabel,
          category_key: pin.category_key,
          category_label: pin.category_label,
          icon_key: pin.icon_key,
          color_hex: pin.color_hex,
          sort_order: idx,
          is_pinned: 1,
          updated_at: ts,
          is_deleted: 0,
        }))
      );
    }
    dispatchLocalChange();
    await loadData();
    if (created && !isMobileScreen && selectedDay === null) {
      const isCurrentMonth =
        today.getFullYear() === viewYear && today.getMonth() + 1 === viewMonth;
      setSelectedDay(isCurrentMonth ? today.getDate() : null);
    }
  };

  const handleCopyPinsFromPrevMonth = async () => {
    if (!prevMonthPins.length) return;
    const ts = nowUtcIso();
    const existingKeys = new Set(activeMonthPins.map((p) => p.category_key));
    const toCopy = prevMonthPins
      .filter((p) => !existingKeys.has(p.category_key))
      .map((pin, idx) => ({
        id: `dlp-${activeMonthLabel.toLowerCase()}-${pin.category_key}`,
        month_label: activeMonthLabel,
        category_key: pin.category_key,
        category_label: pin.category_label,
        icon_key: pin.icon_key,
        color_hex: pin.color_hex,
        sort_order: activeMonthPins.length + idx,
        is_pinned: 1,
        updated_at: ts,
        is_deleted: 0,
      }));
    if (!toCopy.length) return;
    await saveDailyLedgerPinsBulkLocal(toCopy);
    dispatchLocalChange();
    await loadData();
  };

  const selectedDateStr = useMemo(
    () => (selectedDay ? makeDateStr(viewYear, viewMonth, selectedDay) : ""),
    [selectedDay, viewYear, viewMonth]
  );

  // Build ordered category groups for the selected day
  const dayCategoryGroups: DayCategoryGroup[] = useMemo(() => {
    if (!selectedDay || !selectedDateStr) return [];
    const pinMap = new Map(activeMonthPins.map((p) => [p.category_key, p]));
    const dayEntries = activeMonthEntries.filter((e) => e.day_num === selectedDay);
    const addedList = addedDayCategories[selectedDateStr] || [];

    const groupsMap = new Map<string, DayCategoryGroup>();

    // 1. Pinned categories first
    for (const pin of activeMonthPins) {
      groupsMap.set(pin.category_key, {
        categoryKey: pin.category_key,
        categoryLabel: pin.category_label,
        iconKey: pin.icon_key,
        colorHex: pin.color_hex,
        isPinned: true,
        sortOrder: pin.sort_order,
        entries: [],
        total: 0,
      });
    }

    // 2. Persisted entries for the selected day
    for (const entry of dayEntries) {
      let group = groupsMap.get(entry.category_key);
      if (!group) {
        group = {
          categoryKey: entry.category_key,
          categoryLabel: entry.category_label,
          iconKey: entry.icon_key,
          colorHex: entry.color_hex,
          isPinned: pinMap.has(entry.category_key),
          sortOrder: 1000 + entry.entry_order,
          entries: [],
          total: 0,
        };
        groupsMap.set(entry.category_key, group);
      }
      group.entries.push(entry);
      group.total = Math.round((group.total + entry.amount) * 100) / 100;
    }

    // 3. Transiently added categories for this day (no persisted entries yet)
    addedList.forEach((added, idx) => {
      if (!groupsMap.has(added.key)) {
        groupsMap.set(added.key, {
          categoryKey: added.key,
          categoryLabel: added.label,
          iconKey: added.iconKey,
          colorHex: added.colorHex,
          isPinned: pinMap.has(added.key),
          sortOrder: 2000 + idx,
          entries: [],
          total: 0,
        });
      }
    });

    return Array.from(groupsMap.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [selectedDay, selectedDateStr, activeMonthPins, activeMonthEntries, addedDayCategories]);

  const selectedDayTotal = useMemo(() => {
    return Math.round(dayCategoryGroups.reduce((acc, g) => acc + g.total, 0) * 100) / 100;
  }, [dayCategoryGroups]);

  const activeHistoryGroup = useMemo(
    () =>
      historyCategoryKey
        ? dayCategoryGroups.find((g) => g.categoryKey === historyCategoryKey) || null
        : null,
    [historyCategoryKey, dayCategoryGroups]
  );

  // Submit quick-add inline box for a category on the selected day
  const handleQuickAddSubmit = async (
    group: DayCategoryGroup,
    options: { closeAfter?: boolean } = { closeAfter: true }
  ) => {
    if (!selectedDay || !selectedDateStr) return;
    const qKey = `${selectedDateStr}::${group.categoryKey}`;
    const rawAmount = (quickDraftAmounts[qKey] ?? "").replace(/,/g, "").trim();
    const parsedAmount = Number(rawAmount);
    const cleanAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
    const cleanNote = (quickDraftNotes[qKey] ?? "").trim();

    if (cleanAmount <= 0) {
      if (options.closeAfter) {
        setOpenQuickAddKey(null);
      }
      return;
    }

    setSaveState("saving");
    const maxOrder = group.entries.reduce((m, e) => Math.max(m, e.entry_order), -1);
    await saveDailyLedgerEntryLocal({
      id: newEntryId(),
      month_label: activeMonthLabel,
      date_str: selectedDateStr,
      day_num: selectedDay,
      category_key: group.categoryKey,
      category_label: group.categoryLabel,
      icon_key: group.iconKey,
      color_hex: group.colorHex,
      amount: cleanAmount,
      note: cleanNote,
      entry_order: maxOrder + 1,
      updated_at: nowUtcIso(),
      is_deleted: 0,
    });

    setQuickDraftAmounts((prev) => {
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
    setQuickDraftNotes((prev) => {
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
    if (options.closeAfter) {
      setOpenQuickAddKey(null);
    }
    triggerHaptic(10);
    dispatchLocalChange();
    await loadData();
    markSaved();
  };

  // Inline edit auto-save inside the Entry History Modal
  const scheduleHistoryEntrySave = (
    entry: DailyLedgerEntryRecord,
    nextAmountStr: string,
    nextNoteStr: string,
    immediate = false
  ) => {
    const parsed = Number(nextAmountStr.replace(/,/g, "").trim());
    const cleanAmount = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

    const existingTimer = pendingTimersRef.current.get(entry.id);
    if (existingTimer) clearTimeout(existingTimer.timer);

    const doPersist = async () => {
      pendingTimersRef.current.delete(entry.id);
      await saveDailyLedgerEntryLocal({
        ...entry,
        amount: cleanAmount,
        note: nextNoteStr,
        updated_at: nowUtcIso(),
        is_deleted: 0,
      });
      dispatchLocalChange();
      await loadData();
      markSaved();
    };

    if (immediate) {
      setSaveState("saving");
      void doPersist();
      return;
    }

    setSaveState("saving");
    const timer = setTimeout(() => {
      void doPersist();
    }, 350);
    pendingTimersRef.current.set(entry.id, { timer, flush: doPersist });
  };

  const handleDeleteHistoryEntry = async (entry: DailyLedgerEntryRecord) => {
    const pending = pendingTimersRef.current.get(entry.id);
    if (pending) {
      clearTimeout(pending.timer);
      pendingTimersRef.current.delete(entry.id);
    }
    setHistoryDraftAmounts((prev) => {
      const next = { ...prev };
      delete next[entry.id];
      return next;
    });
    setHistoryDraftNotes((prev) => {
      const next = { ...prev };
      delete next[entry.id];
      return next;
    });
    await deleteDailyLedgerEntryLocal(entry);
    triggerHaptic(10);
    dispatchLocalChange();
    await loadData();
    markSaved();
  };

  const handleAddFieldToDay = (preset: { key: string; label: string; iconKey: string; colorHex: string }) => {
    if (!selectedDateStr) return;
    const alreadyExists = dayCategoryGroups.some((g) => g.categoryKey === preset.key);
    if (!alreadyExists) {
      setAddedDayCategories((prev) => {
        const current = prev[selectedDateStr] || [];
        return {
          ...prev,
          [selectedDateStr]: [...current, preset],
        };
      });
    }
    setShowAddPicker(false);
    setOpenQuickAddKey(preset.key);
  };

  const handleRemoveTransientCategory = (categoryKey: string) => {
    if (!selectedDateStr) return;
    const qKey = `${selectedDateStr}::${categoryKey}`;
    setAddedDayCategories((prev) => ({
      ...prev,
      [selectedDateStr]: (prev[selectedDateStr] || []).filter((item) => item.key !== categoryKey),
    }));
    setQuickDraftAmounts((prev) => {
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
    setQuickDraftNotes((prev) => {
      const next = { ...prev };
      delete next[qKey];
      return next;
    });
    if (openQuickAddKey === categoryKey) setOpenQuickAddKey(null);
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customLabel.trim();
    if (!cleaned) return;
    handleAddFieldToDay({
      key: slugifyCategory(cleaned),
      label: cleaned,
      iconKey: customIconKey,
      colorHex: customColorHex,
    });
    setCustomLabel("");
  };

  const handleTogglePin = async (group: DayCategoryGroup) => {
    const existingPin = pins.find(
      (p) => p.month_label === activeMonthLabel && p.category_key === group.categoryKey
    );
    const nextPinned = group.isPinned ? 0 : 1;
    await saveDailyLedgerPinLocal({
      id: existingPin?.id || `dlp-${activeMonthLabel.toLowerCase()}-${group.categoryKey}`,
      month_label: activeMonthLabel,
      category_key: group.categoryKey,
      category_label: group.categoryLabel,
      icon_key: group.iconKey,
      color_hex: group.colorHex,
      sort_order: existingPin?.sort_order ?? activeMonthPins.length,
      is_pinned: nextPinned,
      updated_at: nowUtcIso(),
      is_deleted: 0,
    });
    triggerHaptic(10);
    dispatchLocalChange();
    await loadData();
    markSaved();
  };

  const openHistoryModal = (group: DayCategoryGroup) => {
    triggerHaptic(10);
    setHistoryCategoryKey(group.categoryKey);
  };

  const handleRowPointerUp = (e: React.PointerEvent, group: DayCategoryGroup) => {
    if (e.pointerType === "mouse" || isInteractiveTarget(e.target)) return;
    const now = Date.now();
    const prev = lastRowTapRef.current;
    if (prev && prev.key === group.categoryKey && now - prev.time < 320) {
      lastRowTapRef.current = null;
      openHistoryModal(group);
    } else {
      lastRowTapRef.current = { key: group.categoryKey, time: now };
    }
  };

  // Horizontal swipe gesture handlers on the Day Editor
  const handleDayTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    daySwipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      ignore: isInteractiveTarget(e.target),
    };
  };

  const handleDayTouchEnd = (e: React.TouchEvent) => {
    const start = daySwipeStartRef.current;
    daySwipeStartRef.current = null;
    if (!start || start.ignore || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        void stepSelectedDay(1);
      } else {
        void stepSelectedDay(-1);
      }
    }
  };

  // Horizontal swipe gesture handlers on the Calendar Grid (switch months)
  const handleCalendarTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    calSwipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleCalendarTouchEnd = (e: React.TouchEvent) => {
    const start = calSwipeStartRef.current;
    calSwipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      triggerHaptic(10);
      if (dx < 0) {
        const nxt = getNextYearMonth(viewYear, viewMonth);
        void switchMonth(nxt.year, nxt.monthNum);
      } else {
        void switchMonth(prevYm.year, prevYm.monthNum);
      }
    }
  };

  const monthHeading = useMemo(
    () =>
      new Date(viewYear, viewMonth - 1, 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      }),
    [viewYear, viewMonth]
  );

  const selectedDayHeading = useMemo(() => {
    if (!selectedDay) return "";
    return new Date(viewYear, viewMonth - 1, selectedDay).toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }, [selectedDay, viewYear, viewMonth]);

  const selectedDayShortHeading = useMemo(() => {
    if (!selectedDay) return "";
    return new Date(viewYear, viewMonth - 1, selectedDay).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }, [selectedDay, viewYear, viewMonth]);

  const monthHeaderElement = (
    <div className="obsidian-card rounded-2xl p-3 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => switchMonth(prevYm.year, prevYm.monthNum)}
            aria-label="Previous month"
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="relative min-w-0" ref={monthPickerRef}>
            <button
              type="button"
              aria-expanded={monthPickerOpen}
              onClick={() => {
                setPickerYear(viewYear);
                setMonthPickerOpen((v) => !v);
              }}
              className="cursor-pointer group rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-emerald-500/40 px-2.5 sm:px-3 py-1.5 text-left transition max-w-full"
            >
              <div className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 sm:gap-2">
                <span className="truncate">{monthHeading}</span>
                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/35 px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-mono text-emerald-300 shrink-0">
                  {activeMonthLabel}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
                    monthPickerOpen ? "rotate-180 text-emerald-400" : ""
                  }`}
                />
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {activeLedger
                  ? `${activeMonthPins.length} pinned · ${monthlySummary.activeDays} logged day${
                      monthlySummary.activeDays === 1 ? "" : "s"
                    }`
                  : "Tap to create or switch month"}
              </div>
            </button>

            {/* FinTrack Custom Month & Year Popover */}
            <AnimatePresence>
              {monthPickerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  className="absolute left-0 top-full mt-2 z-50 w-[276px] sm:w-[300px] rounded-2xl bg-[#16161A] border border-white/15 p-3.5 shadow-2xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y - 1)}
                      aria-label="Previous year"
                      className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-mono tabular-nums font-bold text-white">{pickerYear}</span>
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y + 1)}
                      aria-label="Next year"
                      className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {SHORT_MONTHS.map((mName, idx) => {
                      const mNum = idx + 1;
                      const label = makeMonthLabel(pickerYear, mNum);
                      const isActive = pickerYear === viewYear && mNum === viewMonth;
                      const hasLedger = ledgerMonthSet.has(label);

                      return (
                        <button
                          key={mName}
                          type="button"
                          onClick={() => void switchMonth(pickerYear, mNum)}
                          className={`cursor-pointer relative rounded-xl py-2 px-2 text-xs font-semibold border flex items-center justify-center gap-1.5 transition ${
                            isActive
                              ? "bg-emerald-500 text-black border-emerald-400 font-bold shadow-sm"
                              : "bg-[#0D0D0F] hover:bg-white/[0.08] border-white/[0.08] text-zinc-200"
                          }`}
                        >
                          <span>{mName}</span>
                          {hasLedger && (
                            <span
                              title="Ledger exists"
                              className={`h-1.5 w-1.5 rounded-full ${
                                isActive ? "bg-black/75" : "bg-emerald-400"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-white/[0.07] text-[10px] text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Existing notebook
                    </span>
                    <button
                      type="button"
                      onClick={() => void switchMonth(today.getFullYear(), today.getMonth() + 1)}
                      className="cursor-pointer font-semibold text-emerald-400 hover:underline"
                    >
                      Jump to Today
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => {
              const nxt = getNextYearMonth(viewYear, viewMonth);
              void switchMonth(nxt.year, nxt.monthNum);
            }}
            aria-label="Next month"
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {activeLedger && activeMonthPins.length === 0 && prevMonthPins.length > 0 && (
          <button
            type="button"
            onClick={handleCopyPinsFromPrevMonth}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-1.5 text-xs font-semibold text-amber-300"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Pins from {prevMonthLabel}
          </button>
        )}
      </div>

      {ledgers.length > 0 && (
        <div className="flex items-center gap-1.5 pt-2 border-t border-white/[0.06] overflow-x-auto pb-0.5">
          <span className="text-[11px] font-medium text-zinc-500 mr-1 shrink-0">Notebooks:</span>
          {ledgers.map((l) => {
            const isCurrent = l.month_label === activeMonthLabel;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => switchMonth(l.year, l.month_num)}
                className={`cursor-pointer shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold border transition ${
                  isCurrent
                    ? "bg-emerald-500/20 border-emerald-500/45 text-emerald-300"
                    : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white"
                }`}
              >
                {l.month_label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const emptyLedgerElement = (
    <div className="obsidian-card rounded-2xl p-6 sm:p-10 text-center space-y-4">
      <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
        <CalendarDays className="h-6 w-6" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h2 className="text-lg font-bold text-white">Create {activeMonthLabel} Daily Ledger</h2>
        <p className="text-xs text-zinc-400">
          Start a clean monthly notebook for {monthHeading} to log day-by-day variable expenses
          offline, with full Wi-Fi sync to your laptop.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => handleCreateLedger(false)}
          className="cursor-pointer min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition"
        >
          <Plus className="h-4 w-4" />
          Create Empty {activeMonthLabel} Ledger
        </button>
        {prevMonthPins.length > 0 && (
          <button
            type="button"
            onClick={() => handleCreateLedger(true)}
            className="cursor-pointer min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-semibold text-xs px-4 py-2.5 transition"
          >
            <Copy className="h-3.5 w-3.5 text-amber-400" />
            Copy {prevMonthPins.length} Pinned from {prevMonthLabel}
          </button>
        )}
      </div>
    </div>
  );

  const calendarCardElement = (
    <div
      data-no-tab-swipe="true"
      onTouchStart={handleCalendarTouchStart}
      onTouchEnd={handleCalendarTouchEnd}
      className={`obsidian-card rounded-2xl p-3 sm:p-5 min-w-0 space-y-3 overflow-hidden ${
        !isMobileScreen && selectedDay ? "lg:col-span-7" : "lg:col-span-12"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-300 flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-emerald-400" />
          <span>{monthHeading} Calendar</span>
        </div>
        {monthlySummary.totalSpend > 0 && (
          <span className="text-xs font-mono font-bold text-emerald-400">
            Month: {formatINR(monthlySummary.totalSpend)}
          </span>
        )}
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Notebook Day Cells (with horizontal month swipe transition) */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`cal-${activeMonthLabel}`}
          initial={{ opacity: 0, x: monthSwipeDir * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: monthSwipeDir * -24 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="grid grid-cols-7 gap-1 sm:gap-2"
        >
          {Array.from({ length: leadingEmptyDays }).map((_, i) => (
            <div key={`blank-${i}`} className="min-h-[60px] sm:min-h-[84px] rounded-xl bg-white/[0.01]" />
          ))}

          {Array.from({ length: totalDaysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const meta = dayMetaMap.get(dayNum);
            const isToday =
              today.getFullYear() === viewYear &&
              today.getMonth() + 1 === viewMonth &&
              today.getDate() === dayNum;

            return (
              <CalendarDayCell
                key={dayNum}
                dayNum={dayNum}
                dayTotal={meta?.total ?? 0}
                categories={meta?.categories ?? []}
                monthCategoryTotals={monthlySummary.totalsByCategory}
                isSelected={selectedDay === dayNum}
                isToday={isToday}
                onSelect={(d) => void handleSelectDay(d)}
              />
            );
          })}
        </motion.div>
      </AnimatePresence>

      {/* Docked Monthly Category Summary Bar (when month has entries > 0) */}
      {monthlySummary.totalSpend > 0 && (
        <div className="pt-2 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => setSummaryOpen((v) => !v)}
            aria-expanded={summaryOpen}
            className="cursor-pointer w-full flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 px-3.5 sm:px-4 py-2.5 sm:py-3 text-left transition"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-emerald-300">
                Monthly Category Summary
              </span>
              <span className="text-[11px] font-mono text-zinc-300">
                · {formatINR(monthlySummary.totalSpend)} · {monthlySummary.activeDays} active day
                {monthlySummary.activeDays === 1 ? "" : "s"}
              </span>
            </div>
            <span className="shrink-0 h-7 w-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              {summaryOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          <AnimatePresence>
            {summaryOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-3 rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-zinc-400">Total Monthly Spend</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                        {formatINR(monthlySummary.totalSpend)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-zinc-400">Active Logged Days</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                        {monthlySummary.activeDays}{" "}
                        <span className="text-xs text-zinc-500">/ {totalDaysInMonth}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {monthlySummary.categories.map((cat) => {
                      const pct =
                        monthlySummary.totalSpend > 0
                          ? Math.round((cat.total / monthlySummary.totalSpend) * 100)
                          : 0;
                      return (
                        <div key={cat.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-7 w-7 rounded-lg flex items-center justify-center border shrink-0"
                                style={{
                                  backgroundColor: `${cat.colorHex}1F`,
                                  borderColor: `${cat.colorHex}55`,
                                  color: cat.colorHex,
                                }}
                              >
                                <CategoryIcon iconKey={cat.iconKey} className="h-3.5 w-3.5" />
                              </span>
                              <span className="font-semibold text-zinc-200 truncate">
                                {cat.label}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-500">
                                ({cat.count})
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 font-mono">
                              <span className="text-[11px] text-zinc-400">{pct}%</span>
                              <span className="font-bold text-white tabular-nums">
                                {formatINR(cat.total)}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.max(3, pct)}%`,
                                backgroundColor: cat.colorHex,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );

  const dayEditorElement = selectedDay ? (
    <div
      data-no-tab-swipe="true"
      onTouchStart={handleDayTouchStart}
      onTouchEnd={handleDayTouchEnd}
      className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-5 min-w-0 flex flex-col justify-between gap-4 overflow-hidden min-h-[calc(100dvh-13.5rem)] lg:min-h-0"
    >
      <div className="space-y-4">
        {/* Crisp Native Day Top Bar */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
          {/* Left: Back pill on mobile, close on desktop */}
          <button
            type="button"
            onClick={async () => {
              await flushAllPending();
              setSelectedDay(null);
            }}
            aria-label={`Back to ${activeMonthLabel} calendar`}
            className="cursor-pointer lg:hidden min-h-[40px] shrink-0 inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono">{activeMonthLabel}</span>
          </button>

          {/* Center: Day Stepper */}
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <button
              type="button"
              disabled={selectedDay <= 1}
              onClick={() => void stepSelectedDay(-1)}
              aria-label="Previous day"
              className="cursor-pointer disabled:opacity-30 min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-300 shrink-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <div className="text-xs sm:text-sm font-bold text-white truncate">
              <span className="sm:hidden">{selectedDayShortHeading}</span>
              <span className="hidden sm:inline">{selectedDayHeading}</span>
            </div>
            <button
              type="button"
              disabled={selectedDay >= totalDaysInMonth}
              onClick={() => void stepSelectedDay(1)}
              aria-label="Next day"
              className="cursor-pointer disabled:opacity-30 min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] flex items-center justify-center text-zinc-300 shrink-0"
            >
              <ChevronRight className="h-3.5 w-3.5" />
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
                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    Saving
                  </span>
                ) : saveState === "saved" ? (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                    <Check className="h-2.5 w-2.5" />
                    Saved
                  </span>
                ) : (
                  <span className="text-[10px] text-zinc-500">Day total</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await flushAllPending();
                setSelectedDay(null);
              }}
              aria-label="Close day editor"
              className="cursor-pointer hidden lg:flex shrink-0 min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] items-center justify-center text-zinc-400 hover:text-white"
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
                  Tap <strong className="text-zinc-300">+ Add Field</strong> below to log an expense or
                  swipe left/right to flip days.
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
                  const monthCum = monthlySummary.totalsByCategory.get(group.categoryKey) ?? 0;

                  return (
                    <div
                      key={group.categoryKey}
                      onDoubleClick={(e) => {
                        if (isInteractiveTarget(e.target)) return;
                        openHistoryModal(group);
                      }}
                      onPointerUp={(e) => handleRowPointerUp(e, group)}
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
                                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-300">
                                  {group.entries.length}x
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">
                              {hasEntries ? "Double-tap row for entries" : "Enter first amount"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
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
                            onClick={() => void handleTogglePin(group)}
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
                              onClick={() => handleRemoveTransientCategory(group.categoryKey)}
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
                              void handleQuickAddSubmit(group, { closeAfter: true });
                            }}
                            onBlur={(e) => {
                              if (
                                showFirstEntryBox &&
                                Number(quickAmt) > 0 &&
                                !e.currentTarget.contains(e.relatedTarget as Node | null)
                              ) {
                                void handleQuickAddSubmit(group, { closeAfter: true });
                              }
                            }}
                            className="overflow-hidden"
                          >
                            <div className="flex items-center gap-1.5 pt-1 min-w-0">
                              <div className="relative flex-1 min-w-[90px]">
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
                                  className="w-full rounded-lg bg-[#16161A] border border-white/10 pl-7 pr-2.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500/50"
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
                                className="w-24 sm:w-28 rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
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

      {/* Bottom-Anchored Add Field Button & Category Picker */}
      <div className="pt-2 space-y-3 border-t border-white/[0.06]">
        <button
          type="button"
          onClick={() => setShowAddPicker((v) => !v)}
          className="cursor-pointer w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-bold text-emerald-300 transition"
        >
          <Plus className="h-4 w-4" />
          {showAddPicker ? "Hide Field Picker" : "Add Field"}
        </button>

        <AnimatePresence>
          {showAddPicker && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-xl bg-[#0D0D0F] border border-white/10 p-3 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Everyday Categories
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {PRESET_CATEGORIES.map((preset) => {
                    const exists = dayCategoryGroups.some(
                      (g) => g.categoryKey === preset.key
                    );
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => handleAddFieldToDay(preset)}
                        className={`cursor-pointer flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition ${
                          exists
                            ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                            : "bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08] text-zinc-200"
                        }`}
                      >
                        <span
                          className="h-5 w-5 rounded-md flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: `${preset.colorHex}22`,
                            color: preset.colorHex,
                          }}
                        >
                          <CategoryIcon iconKey={preset.iconKey} className="h-3 w-3" />
                        </span>
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Category Adder */}
                <form
                  onSubmit={handleAddCustomField}
                  className="pt-2.5 border-t border-white/[0.07] space-y-2.5"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Custom Category
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customLabel}
                      onChange={(e) => setCustomLabel(e.target.value)}
                      placeholder="e.g. Pet Care, Books..."
                      className="flex-1 min-w-0 rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer shrink-0 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-3 py-1.5"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {CUSTOM_ICON_KEYS.map((ik) => (
                        <button
                          key={ik}
                          type="button"
                          onClick={() => setCustomIconKey(ik)}
                          aria-label={`Choose ${ik} icon`}
                          className={`cursor-pointer min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center ${
                            customIconKey === ik
                              ? "bg-white/15 border-emerald-400 text-white"
                              : "bg-white/[0.03] border-white/10 text-zinc-400"
                          }`}
                        >
                          <CategoryIcon iconKey={ik} className="h-4 w-4" />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {CUSTOM_COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setCustomColorHex(hex)}
                          aria-label={`Choose color ${hex}`}
                          className={`relative cursor-pointer h-6 w-6 rounded-full border-2 before:absolute before:-inset-2 before:content-[''] ${
                            customColorHex === hex ? "border-white scale-110" : "border-transparent"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </form>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-4 sm:space-y-5 w-full max-w-full min-w-0">
      {isMobileScreen ? (
        <AnimatePresence mode="wait" initial={false}>
          {selectedDay === null ? (
            <motion.div
              key="mobile-screen-calendar"
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              className="space-y-4"
            >
              {monthHeaderElement}
              {!activeLedger ? emptyLedgerElement : calendarCardElement}
            </motion.div>
          ) : (
            <motion.div
              key="mobile-screen-day"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              {dayEditorElement}
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <>
          {monthHeaderElement}
          {!activeLedger ? (
            emptyLedgerElement
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {calendarCardElement}
              {dayEditorElement}
            </div>
          )}
        </>
      )}

      {/* Entry History Modal/Drawer (BottomSheet with dvh, safe-area padding & pull-down dismissal) */}
      <BottomSheet
        open={Boolean(activeHistoryGroup && selectedDay)}
        onClose={() => {
          void flushAllPending().then(() => setHistoryCategoryKey(null));
        }}
        ariaLabel={
          activeHistoryGroup
            ? `${activeHistoryGroup.categoryLabel} entry history`
            : "Entry history"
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
                  <div className="text-[11px] font-mono text-zinc-400">
                    {selectedDayHeading} ·{" "}
                    <span className="text-emerald-400 font-bold">
                      {formatINR(activeHistoryGroup.total)}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void flushAllPending().then(() => setHistoryCategoryKey(null));
                }}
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
                      <span className="text-[10px] font-mono text-zinc-500 w-5 text-center shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="relative flex-1 min-w-[85px]">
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
                            scheduleHistoryEntrySave(entry, nextAmt, noteVal, false);
                          }}
                          onBlur={() => {
                            if (
                              pendingTimersRef.current.has(entry.id) ||
                              historyDraftAmounts[entry.id] !== undefined ||
                              historyDraftNotes[entry.id] !== undefined
                            ) {
                              scheduleHistoryEntrySave(entry, amtVal, noteVal, true);
                            }
                          }}
                          className="w-full rounded-lg bg-[#16161A] border border-white/10 pl-7 pr-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-500/50"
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
                          scheduleHistoryEntrySave(entry, amtVal, nextNote, false);
                        }}
                        onBlur={() => {
                          if (
                            pendingTimersRef.current.has(entry.id) ||
                            historyDraftAmounts[entry.id] !== undefined ||
                            historyDraftNotes[entry.id] !== undefined
                          ) {
                            scheduleHistoryEntrySave(entry, amtVal, noteVal, true);
                          }
                        }}
                        className="w-28 sm:w-32 rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
                      />
                      <button
                        type="button"
                        onClick={() => void handleDeleteHistoryEntry(entry)}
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
                onClick={() => {
                  void flushAllPending().then(() => setHistoryCategoryKey(null));
                }}
                className="cursor-pointer min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition"
              >
                Done
              </button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
