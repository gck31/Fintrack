"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Copy, Plus } from "lucide-react";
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
import { nowUtcIso } from "@/lib/format";
import { DailyCalendarCard } from "./daily/DailyCalendarCard";
import { DailyDayEditor } from "./daily/DailyDayEditor";
import { DailyHistorySheet } from "./daily/DailyHistorySheet";
import { DailyMonthHeader } from "./daily/DailyMonthHeader";
import {
  dispatchLocalChange,
  getNextYearMonth,
  getPreviousYearMonth,
  isInteractiveTarget,
  makeDateStr,
  makeMonthLabel,
  newEntryId,
  slugifyCategory,
  triggerHaptic,
  type DayCategoryGroup,
  type DayCategorySummary,
  type MonthlySummary,
  type MonthlySummaryCategory,
} from "./daily/dailyLedgerHelpers";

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

  // Entry History Modal state (explicit history icon or double-click / double-tap)
  const [historyCategoryKey, setHistoryCategoryKey] = useState<string | null>(null);
  const [historyDraftAmounts, setHistoryDraftAmounts] = useState<Record<string, string>>({});
  const [historyDraftNotes, setHistoryDraftNotes] = useState<Record<string, string>>({});

  // Add Field BottomSheet state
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
  const nextYm = useMemo(() => getNextYearMonth(viewYear, viewMonth), [viewYear, viewMonth]);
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
    void loadData();
    const onSynced = () => void loadData();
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

  const closeHistoryModal = useCallback(() => {
    void flushAllPending().then(() => setHistoryCategoryKey(null));
  }, [flushAllPending]);

  const closeDayEditor = useCallback(() => {
    void flushAllPending().then(() => setSelectedDay(null));
  }, [flushAllPending]);

  // Register Daily Ledger overlays/sheets on the global priority-aware LIFO back-stack
  useBackLayer(summaryOpen, () => setSummaryOpen(false), "daily-ledger-summary", 18);
  useBackLayer(selectedDay !== null, closeDayEditor, "daily-ledger-day", 20);
  useBackLayer(showAddPicker, () => setShowAddPicker(false), "daily-ledger-add-picker", 25);
  useBackLayer(monthPickerOpen, () => setMonthPickerOpen(false), "daily-ledger-month-picker", 25);
  useBackLayer(historyCategoryKey !== null, closeHistoryModal, "daily-ledger-history", 30);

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
  const monthlySummary: MonthlySummary = useMemo(() => {
    const catMap = new Map<string, MonthlySummaryCategory>();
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

  const selectedDayTotal = useMemo(
    () => Math.round(dayCategoryGroups.reduce((acc, g) => acc + g.total, 0) * 100) / 100,
    [dayCategoryGroups]
  );

  const activeHistoryGroup = useMemo(
    () =>
      historyCategoryKey
        ? dayCategoryGroups.find((g) => g.categoryKey === historyCategoryKey) || null
        : null,
    [historyCategoryKey, dayCategoryGroups]
  );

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

  const handleAddFieldToDay = (preset: {
    key: string;
    label: string;
    iconKey: string;
    colorHex: string;
  }) => {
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

  const handleRowDoubleClick = (e: React.MouseEvent, group: DayCategoryGroup) => {
    if (isInteractiveTarget(e.target)) return;
    openHistoryModal(group);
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
      void stepSelectedDay(dx < 0 ? 1 : -1);
    }
  };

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
        void switchMonth(nextYm.year, nextYm.monthNum);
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
    <DailyMonthHeader
      monthHeading={monthHeading}
      activeMonthLabel={activeMonthLabel}
      activeLedger={activeLedger}
      activeMonthPinsCount={activeMonthPins.length}
      prevMonthPinsCount={prevMonthPins.length}
      prevMonthLabel={prevMonthLabel}
      activeDaysCount={monthlySummary.activeDays}
      viewYear={viewYear}
      viewMonth={viewMonth}
      prevYm={prevYm}
      nextYm={nextYm}
      today={today}
      monthPickerOpen={monthPickerOpen}
      setMonthPickerOpen={setMonthPickerOpen}
      pickerYear={pickerYear}
      setPickerYear={setPickerYear}
      monthPickerRef={monthPickerRef}
      ledgerMonthSet={ledgerMonthSet}
      onSwitchMonth={(y, m) => void switchMonth(y, m)}
      onCopyPinsFromPrevMonth={() => void handleCopyPinsFromPrevMonth()}
    />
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
          onClick={() => void handleCreateLedger(false)}
          className="cursor-pointer min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition"
        >
          <Plus className="h-4 w-4" />
          Create Empty {activeMonthLabel} Ledger
        </button>
        {prevMonthPins.length > 0 && (
          <button
            type="button"
            onClick={() => void handleCreateLedger(true)}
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
    <DailyCalendarCard
      activeMonthLabel={activeMonthLabel}
      monthHeading={monthHeading}
      monthSwipeDir={monthSwipeDir}
      leadingEmptyDays={leadingEmptyDays}
      totalDaysInMonth={totalDaysInMonth}
      viewYear={viewYear}
      viewMonth={viewMonth}
      today={today}
      selectedDay={selectedDay}
      isMobileScreen={isMobileScreen}
      dayMetaMap={dayMetaMap}
      monthlySummary={monthlySummary}
      summaryOpen={summaryOpen}
      setSummaryOpen={setSummaryOpen}
      onSelectDay={(d) => void handleSelectDay(d)}
      onTouchStart={handleCalendarTouchStart}
      onTouchEnd={handleCalendarTouchEnd}
    />
  );

  const dayEditorElement = selectedDay ? (
    <DailyDayEditor
      activeMonthLabel={activeMonthLabel}
      selectedDay={selectedDay}
      selectedDateStr={selectedDateStr}
      selectedDayHeading={selectedDayHeading}
      selectedDayShortHeading={selectedDayShortHeading}
      selectedDayTotal={selectedDayTotal}
      totalDaysInMonth={totalDaysInMonth}
      swipeDir={swipeDir}
      saveState={saveState}
      dayCategoryGroups={dayCategoryGroups}
      monthlyCategoryTotals={monthlySummary.totalsByCategory}
      openQuickAddKey={openQuickAddKey}
      setOpenQuickAddKey={setOpenQuickAddKey}
      quickDraftAmounts={quickDraftAmounts}
      setQuickDraftAmounts={setQuickDraftAmounts}
      quickDraftNotes={quickDraftNotes}
      setQuickDraftNotes={setQuickDraftNotes}
      showAddPicker={showAddPicker}
      setShowAddPicker={setShowAddPicker}
      customLabel={customLabel}
      setCustomLabel={setCustomLabel}
      customIconKey={customIconKey}
      setCustomIconKey={setCustomIconKey}
      customColorHex={customColorHex}
      setCustomColorHex={setCustomColorHex}
      onCloseDay={closeDayEditor}
      onStepDay={(delta) => void stepSelectedDay(delta)}
      onQuickAddSubmit={(group, opts) => void handleQuickAddSubmit(group, opts)}
      onTogglePin={(group) => void handleTogglePin(group)}
      onRemoveTransientCategory={handleRemoveTransientCategory}
      onOpenHistory={openHistoryModal}
      onRowDoubleClick={handleRowDoubleClick}
      onRowPointerUp={handleRowPointerUp}
      onAddPresetField={handleAddFieldToDay}
      onAddCustomField={handleAddCustomField}
      onTouchStart={handleDayTouchStart}
      onTouchEnd={handleDayTouchEnd}
    />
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

      <DailyHistorySheet
        activeHistoryGroup={activeHistoryGroup}
        selectedDay={selectedDay}
        selectedDayHeading={selectedDayHeading}
        saveState={saveState}
        historyDraftAmounts={historyDraftAmounts}
        setHistoryDraftAmounts={setHistoryDraftAmounts}
        historyDraftNotes={historyDraftNotes}
        setHistoryDraftNotes={setHistoryDraftNotes}
        hasPendingEntry={(id) => pendingTimersRef.current.has(id)}
        onScheduleEntrySave={scheduleHistoryEntrySave}
        onDeleteEntry={(entry) => void handleDeleteHistoryEntry(entry)}
        onClose={closeHistoryModal}
      />
    </div>
  );
}
