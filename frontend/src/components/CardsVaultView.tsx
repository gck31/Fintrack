"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  CreditCard,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Wallet,
  Zap,
} from "lucide-react";
import {
  db,
  logCardPaymentLocal,
  resetCardsBillingCycleLocal,
  saveCreditCardLocal,
  saveNoteVoucherLocal,
  type CardPaymentLogRecord,
  type CreditCardRecord,
  type NoteVoucherRecord,
  type SubscriptionRecord,
} from "@/lib/db";
import { apiJsonRequest } from "@/lib/api";
import { getStoredActiveMonth } from "@/lib/finance";
import { formatINR, formatLakhs, nowUtcIso } from "@/lib/format";
import {
  FALLBACK_USD_INR_FX_RATE,
  computeSubscriptionsSummary,
} from "@/lib/subscriptions";
import { syncWithServer } from "@/lib/sync";
import { FavoriteStarButton } from "./FavoriteStarButton";
import { GuideToggleButton, SectionGuide, useSectionGuide } from "./HelpUI";
import { SkeletonBlock } from "./FinTrackSkeleton";
import { ModesOptimizerView } from "./ModesOptimizerView";
import {
  OdometerNumber,
  usePrefersReducedMotion,
  useZeroTransitionSheen,
} from "./OdometerNumber";
import { PondRipple } from "./PondRipple";
import { AddCardSheet } from "./cards/AddCardSheet";
import { CardDetailSheet } from "./cards/CardDetailSheet";
import { DesktopCardsGrid } from "./cards/DesktopCardsGrid";
import { MobileRoyalVault } from "./cards/MobileRoyalVault";
import { SubscriptionsVaultView } from "./cards/SubscriptionsVaultView";
import {
  CARDS_STAGE_STORAGE_KEY,
  ruleMatchesCard,
  triggerHaptic,
  type WalletTab,
} from "./cards/cardHelpers";

export function CardsVaultView() {
  const [walletTab, setWalletTab] = useState<WalletTab>("cards");
  const [vaultLoaded, setVaultLoaded] = useState(false);
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<CardPaymentLogRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [fxRateInr, setFxRateInr] = useState<number>(FALLBACK_USD_INR_FX_RATE);
  const [subComposerOpen, setSubComposerOpen] = useState(false);
  const [addWalletOpen, setAddWalletOpen] = useState(false);
  const [dueDrafts, setDueDrafts] = useState<Record<string, string>>({});
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [activeStackIndex, setActiveStackIndex] = useState(0);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [refreshingIntel, setRefreshingIntel] = useState(false);
  const [intelToast, setIntelToast] = useState<string | null>(null);

  // Mobile (< 1024px) 4-Stage Royal Vault state
  const [mobileStage, setMobileStage] = useState<0 | 1 | 2 | 3>(0);
  const [isUnsealing, setIsUnsealing] = useState(false);
  const [isSealing, setIsSealing] = useState(false);
  const [swipeDir, setSwipeDir] = useState<1 | -1>(1);

  // Add Card wizard state
  const [showAddCardModal, setShowAddCardModal] = useState(false);

  // Stage 3 / Detail Sheet inline cashback rule draft
  const [newCardRuleText, setNewCardRuleText] = useState("");
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);
  const confirmDeleteRuleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [reorderingCardId, setReorderingCardId] = useState<string | null>(null);

  const focusedDueIdRef = useRef<string | null>(null);
  const unsealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestCardsRef = useRef<CreditCardRecord[]>([]);
  const stage1TouchRef = useRef({ startX: 0, startY: 0, atTop: false });
  const stage1BorderTapRef = useRef(0);
  const stageHydratedRef = useRef(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const guide = useSectionGuide("cards");

  // Hydration-safe session persistence for mobileStage (capped at 0 | 1)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.sessionStorage.getItem(CARDS_STAGE_STORAGE_KEY);
      if (saved === "1") {
        setMobileStage(1);
      }
    } catch {
      // Ignore sessionStorage errors
    }
    stageHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!stageHydratedRef.current || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(CARDS_STAGE_STORAGE_KEY, mobileStage >= 1 ? "1" : "0");
    } catch {
      // Ignore sessionStorage errors
    }
  }, [mobileStage]);

  const loadVault = useCallback(async () => {
    const [list, logs, nv, subs, trades] = await Promise.all([
      db.credit_cards.where("is_deleted").equals(0).sortBy("row_order"),
      db.card_payment_logs.where("is_deleted").equals(0).reverse().sortBy("paid_at"),
      db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
      db.subscriptions.where("is_deleted").equals(0).toArray(),
      db.strategy_trades.where("is_deleted").equals(0).toArray(),
    ]);
    setCards(list);
    latestCardsRef.current = list;
    setPaymentLogs(logs);
    setNotesVouchers(nv);
    setSubscriptions(subs);
    let latestFx = FALLBACK_USD_INR_FX_RATE;
    let latestFxDate = "";
    for (const t of trades) {
      if (t.fx_rate_inr && t.fx_rate_inr > 0 && (t.trade_date || t.updated_at) >= latestFxDate) {
        latestFx = t.fx_rate_inr;
        latestFxDate = t.trade_date || t.updated_at;
      }
    }
    setFxRateInr(latestFx);
    setDueDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const c of list) {
        next[c.id] =
          focusedDueIdRef.current === c.id && prev[c.id] !== undefined
            ? prev[c.id]
            : String(c.amount_due);
      }
      return next;
    });
    setVaultLoaded(true);
  }, []);

  useEffect(() => {
    loadVault();
    const handler = () => loadVault();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
      if (unsealTimerRef.current) clearTimeout(unsealTimerRef.current);
      if (confirmDeleteRuleTimerRef.current) clearTimeout(confirmDeleteRuleTimerRef.current);
    };
  }, [loadVault]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const applyQuery = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      setWalletTab(
        tab === "vault" ? "vault" : tab === "subscriptions" ? "subscriptions" : "cards"
      );
      const cardParam = params.get("card");
      if (cardParam) {
        setDetailCardId(cardParam);
      }
    };
    applyQuery();
    window.addEventListener("popstate", applyQuery);
    return () => window.removeEventListener("popstate", applyQuery);
  }, []);

  const switchWalletTab = (next: WalletTab) => {
    if (next === walletTab) return;
    triggerHaptic(10);
    setWalletTab(next);
    if (typeof window !== "undefined") {
      const nextUrl =
        next === "vault"
          ? "/cards?tab=vault"
          : next === "subscriptions"
          ? "/cards?tab=subscriptions"
          : "/cards";
      window.history.replaceState(null, "", nextUrl);
    }
  };

  useEffect(() => {
    if (cards.length > 0 && activeStackIndex >= cards.length) {
      setActiveStackIndex(cards.length - 1);
    }
  }, [cards.length, activeStackIndex]);

  // Fallback stage unwinding for mobile Royal Vault (AddCardSheet & CardDetailSheet register useBackLayer)
  useEffect(() => {
    const closeStage = (): boolean => {
      if (walletTab !== "cards") return false;
      if (showAddCardModal || detailCardId !== null) return false;
      if (mobileStage === 3) {
        setMobileStage(2);
        return true;
      }
      if (mobileStage === 2) {
        setMobileStage(1);
        return true;
      }
      if (mobileStage === 1) {
        setMobileStage(0);
        return true;
      }
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeStage();
      }
    };
    const handleAndroidBack = (e: Event) => {
      if (closeStage()) {
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("fintrack:android-back", handleAndroidBack);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fintrack:android-back", handleAndroidBack);
    };
  }, [walletTab, showAddCardModal, detailCardId, mobileStage]);

  const stats = useMemo(() => {
    const totalLimit = cards.reduce((s, c) => s + c.card_limit, 0);
    const totalDue = cards.reduce((s, c) => {
      const draft = parseFloat(dueDrafts[c.id] ?? String(c.amount_due));
      return s + (Number.isNaN(draft) ? c.amount_due : draft);
    }, 0);
    const utilization = totalLimit > 0 ? (totalDue / totalLimit) * 100 : 0;
    const paidCount = cards.filter((c) => c.payment_status === 1).length;
    const vouchers = notesVouchers.filter((n) => n.kind === "voucher");
    let totalUnusedVault = 0;
    let activeVaultCount = 0;
    for (const v of vouchers) {
      const rem = Math.max(0, v.remaining_amount);
      totalUnusedVault += rem;
      if (rem > 0) activeVaultCount += 1;
    }
    return {
      totalLimit,
      totalDue,
      utilization,
      paidCount,
      totalUnusedVault: Math.round(totalUnusedVault * 100) / 100,
      activeVaultCount,
    };
  }, [cards, dueDrafts, notesVouchers]);

  const vouchersOnly = useMemo(
    () => notesVouchers.filter((n) => n.kind === "voucher"),
    [notesVouchers]
  );

  const subSummary = useMemo(
    () => computeSubscriptionsSummary(subscriptions, fxRateInr),
    [subscriptions, fxRateInr]
  );

  const logsByCard = useMemo(() => {
    const map = new Map<string, CardPaymentLogRecord[]>();
    for (const log of paymentLogs) {
      const arr = map.get(log.card_id) || [];
      arr.push(log);
      map.set(log.card_id, arr);
    }
    return map;
  }, [paymentLogs]);

  const safeStackIndex = cards.length > 0 ? Math.min(activeStackIndex, cards.length - 1) : 0;
  const activeCard = cards[safeStackIndex] ?? null;
  const activeCardEffectiveDue = activeCard
    ? Math.max(0, parseFloat(dueDrafts[activeCard.id] ?? String(activeCard.amount_due)) || 0)
    : 0;
  const activeCardUtilPct =
    activeCard && activeCard.card_limit > 0
      ? Math.min(100, (activeCardEffectiveDue / activeCard.card_limit) * 100)
      : 0;
  const activeCardClearSheenToken = useZeroTransitionSheen(
    activeCardEffectiveDue,
    vaultLoaded,
    activeCard?.id
  );
  const totalDueClearSheenToken = useZeroTransitionSheen(
    stats.totalDue,
    vaultLoaded && cards.length > 0,
    "wallet-total-due"
  );

  const activeDetailCard = useMemo(() => {
    if (detailCardId) {
      return cards.find((c) => c.id === detailCardId) ?? null;
    }
    if (mobileStage === 3) {
      return activeCard;
    }
    return null;
  }, [detailCardId, cards, mobileStage, activeCard]);

  const activeDetailRules = useMemo(() => {
    if (!activeDetailCard) return [];
    return notesVouchers.filter((nv) => ruleMatchesCard(nv, activeDetailCard));
  }, [activeDetailCard, notesVouchers]);

  const commitInlineDue = async (card: CreditCardRecord, rawVal: string) => {
    const numeric = Math.max(0, Math.round((parseFloat(rawVal) || 0) * 100) / 100);
    if (numeric === card.amount_due) return;
    await saveCreditCardLocal({ ...card, amount_due: numeric });
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleMarkPaid = async (card: CreditCardRecord) => {
    const draftVal = dueDrafts[card.id] ?? String(card.amount_due);
    const amountPaid = Math.max(0, Math.round((parseFloat(draftVal) || 0) * 100) / 100);
    const billingMonth = getStoredActiveMonth();
    await logCardPaymentLocal(card, amountPaid, billingMonth);
    if (!prefersReducedMotion) {
      triggerHaptic(amountPaid > 0 ? [10, 40, 10] : 10);
    }
    setDueDrafts((prev) => ({ ...prev, [card.id]: "0" }));
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleResetBillingCycle = async (cardId?: string) => {
    triggerHaptic(10);
    await resetCardsBillingCycleLocal(cardId);
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleRefreshIntel = async () => {
    if (refreshingIntel) return;
    setRefreshingIntel(true);
    try {
      const data = await apiJsonRequest<{
        refreshed_count: number;
        online_fetched: number;
      }>("/api/cards/refresh-intel", { method: "POST" });
      await syncWithServer(true);
      await loadVault();
      setIntelToast(
        `Refreshed ${data.refreshed_count} cards (${data.online_fetched} live web updates)`
      );
      setTimeout(() => setIntelToast(null), 3500);
    } catch {
      setIntelToast("Offline — using locally cached card intelligence");
      setTimeout(() => setIntelToast(null), 3000);
    } finally {
      setRefreshingIntel(false);
    }
  };

  const handleSaveNewCard = async (record: CreditCardRecord) => {
    await saveCreditCardLocal(record);
    await loadVault();
    setActiveStackIndex(cards.length);
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleAddCardRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetailCard || !newCardRuleText.trim()) return;
    triggerHaptic(10);
    await saveNoteVoucherLocal({
      id: `nv-rule-${Date.now()}`,
      row_order: notesVouchers.length,
      kind: "cashback_rule",
      title: activeDetailCard.card,
      content: newCardRuleText.trim(),
      total_amount: 0,
      used_amount: 0,
      remaining_amount: 0,
      updated_at: nowUtcIso(),
      is_deleted: 0,
      _dirty: 1,
    });
    setNewCardRuleText("");
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleDeleteCardRule = async (rule: NoteVoucherRecord) => {
    if (confirmDeleteRuleId !== rule.id) {
      triggerHaptic(10);
      setConfirmDeleteRuleId(rule.id);
      if (confirmDeleteRuleTimerRef.current) clearTimeout(confirmDeleteRuleTimerRef.current);
      confirmDeleteRuleTimerRef.current = setTimeout(() => {
        setConfirmDeleteRuleId((prev) => (prev === rule.id ? null : prev));
      }, 4000);
      return;
    }
    if (confirmDeleteRuleTimerRef.current) clearTimeout(confirmDeleteRuleTimerRef.current);
    setConfirmDeleteRuleId(null);
    triggerHaptic(10);
    await saveNoteVoucherLocal({ ...rule, is_deleted: 1 });
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const openEnvelope = () => {
    if (isUnsealing || mobileStage !== 0) return;
    triggerHaptic([10, 30, 12]);
    setIsUnsealing(true);
    if (unsealTimerRef.current) clearTimeout(unsealTimerRef.current);
    unsealTimerRef.current = setTimeout(() => {
      setIsUnsealing(false);
      setMobileStage(1);
    }, 360);
  };

  const closeEnvelope = () => {
    if (isSealing || mobileStage === 0) return;
    triggerHaptic(10);
    setIsSealing(true);
    if (unsealTimerRef.current) clearTimeout(unsealTimerRef.current);
    unsealTimerRef.current = setTimeout(() => {
      setIsSealing(false);
      setMobileStage(0);
    }, 240);
  };

  const cycleFocusedCard = (dir: 1 | -1) => {
    if (cards.length <= 1) return;
    triggerHaptic(10);
    setSwipeDir(dir);
    setActiveStackIndex((prev) => (prev + dir + cards.length) % cards.length);
  };

  const handleStage2DragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const absX = Math.abs(info.offset.x);
    const absY = Math.abs(info.offset.y);
    const velX = Math.abs(info.velocity.x);
    const velY = Math.abs(info.velocity.y);

    if (absX >= absY && (absX > 48 || velX > 280)) {
      cycleFocusedCard(info.offset.x < 0 || info.velocity.x < -280 ? 1 : -1);
      return;
    }

    if (absY > absX && (absY > 45 || velY > 260)) {
      if (info.offset.y < 0 || info.velocity.y < -260) {
        triggerHaptic(10);
        setMobileStage(3);
      } else {
        triggerHaptic(10);
        setMobileStage(1);
      }
    }
  };

  const closeDetailSheet = useCallback(() => {
    if (detailCardId !== null) {
      setDetailCardId(null);
    }
    if (mobileStage === 3) {
      setMobileStage(2);
    }
  }, [detailCardId, mobileStage]);

  const handleStackReorder = (nextOrder: CreditCardRecord[]) => {
    setCards(nextOrder);
    latestCardsRef.current = nextOrder;
  };

  const handleStackReorderEnd = async () => {
    setReorderingCardId(null);
    triggerHaptic(10);
    const ordered = latestCardsRef.current;
    const changed: CreditCardRecord[] = [];
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].row_order !== i) {
        changed.push({ ...ordered[i], row_order: i });
      }
    }
    if (changed.length > 0) {
      await Promise.all(changed.map((c) => saveCreditCardLocal(c)));
      await loadVault();
      window.dispatchEvent(new CustomEvent("fintrack:local-change"));
      if (navigator.onLine) syncWithServer(false).catch(() => {});
    }
  };

  const handleStage1BorderTap = () => {
    if (reorderingCardId) return;
    const now = Date.now();
    if (now - stage1BorderTapRef.current < 320) {
      stage1BorderTapRef.current = 0;
      triggerHaptic(10);
      closeEnvelope();
    } else {
      stage1BorderTapRef.current = now;
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Desktop (lg:) Unified Wallet Header */}
      <div className="hidden lg:flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Wallet className="h-7 w-7 text-emerald-400 shrink-0" />
            <span>Wallet</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Credit cards vault, voucher &amp; cash balances, and recurring subscriptions.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <FavoriteStarButton
            id={
              walletTab === "cards"
                ? "wallet-cards"
                : walletTab === "vault"
                ? "wallet-vault"
                : "wallet-subscriptions"
            }
            label={
              walletTab === "cards"
                ? "Credit Cards Vault"
                : walletTab === "vault"
                ? "Vouchers & Cash"
                : "Subscriptions"
            }
          />
          {walletTab === "vault" && (
            <button
              type="button"
              onClick={() => setAddWalletOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 text-xs font-semibold transition active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4" />
              Add Wallet
            </button>
          )}
          {walletTab === "subscriptions" && (
            <button
              type="button"
              onClick={() => setSubComposerOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 text-xs font-semibold transition active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4" />
              Add Subscription
            </button>
          )}
          {walletTab === "cards" && (
            <>
              <GuideToggleButton open={guide.open} onClick={guide.toggle} />
              <button
                type="button"
                onClick={() => setShowAddCardModal(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 text-xs font-semibold transition active:scale-95 shadow-lg shadow-emerald-500/20"
              >
                <Plus className="h-4 w-4" />
                Add Card
              </button>
              <button
                type="button"
                onClick={handleRefreshIntel}
                disabled={refreshingIntel}
                className="relative overflow-hidden min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] px-3 py-2 text-xs font-semibold text-zinc-200 transition active:scale-95 disabled:opacity-50"
              >
                <PondRipple tone="emerald" />
                <RefreshCw
                  className={`relative z-10 h-3.5 w-3.5 text-emerald-400 ${
                    refreshingIntel ? "animate-spin" : ""
                  }`}
                />
                <span className="relative z-10">Refresh Intel</span>
              </button>
              <button
                type="button"
                onClick={() => handleResetBillingCycle()}
                className="relative overflow-hidden min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-300 transition active:scale-95"
              >
                <PondRipple tone="amber" hapticMs={false} />
                <RotateCcw className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Start New Billing Cycle</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile (< 1024px) Unified Wallet Header */}
      <div className="flex lg:hidden items-center justify-between gap-2.5 min-w-0">
        <div className="min-w-0 flex items-center gap-2">
          <Wallet className="h-5 w-5 text-emerald-400 shrink-0" />
          <h1 className="text-xl font-bold tracking-tight text-white truncate">Wallet</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <FavoriteStarButton
            id={
              walletTab === "cards"
                ? "wallet-cards"
                : walletTab === "vault"
                ? "wallet-vault"
                : "wallet-subscriptions"
            }
            label={
              walletTab === "cards"
                ? "Credit Cards Vault"
                : walletTab === "vault"
                ? "Vouchers & Cash"
                : "Subscriptions"
            }
          />
          {walletTab === "vault" && (
            <button
              type="button"
              onClick={() => setAddWalletOpen(true)}
              aria-label="Add wallet or voucher"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black px-3 py-2 text-xs font-bold transition active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Wallet</span>
            </button>
          )}
          {walletTab === "cards" && (
            <>
              <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
              <button
                type="button"
                onClick={() => handleResetBillingCycle()}
                title="Start New Billing Cycle"
                aria-label="Start New Billing Cycle"
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-300 transition active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>New Cycle</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Calm Active-Tab Hero KPI + 3-Tab Switcher (<= 2 focal groups at 360px) */}
      <div className="space-y-3">
        <div className="obsidian-card rounded-2xl p-4">
          {!vaultLoaded ? (
            <div className="space-y-2" aria-busy="true">
              <SkeletonBlock className="h-3.5 w-32 rounded" />
              <SkeletonBlock className="h-8 w-40 rounded-lg" />
              <SkeletonBlock className="h-4 w-48 max-w-full rounded" />
            </div>
          ) : walletTab === "cards" ? (
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium block">
                  Total Credit Due
                </span>
                <div className="mt-1">
                  <OdometerNumber
                    value={stats.totalDue}
                    format={(n) => formatINR(n)}
                    formatDelta={(abs) => formatINR(abs)}
                    ready={vaultLoaded}
                    scopeKey="wallet-hero-due"
                    showDelta
                    deltaPolarity="debt"
                    hapticOnChange
                    className="text-2xl sm:text-3xl font-bold text-amber-400"
                  />
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="rounded-lg bg-white/[0.06] border border-white/[0.09] px-2.5 py-1 text-[11px] font-mono tabular-nums text-zinc-200">
                  Limit {formatLakhs(stats.totalLimit)}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {stats.utilization.toFixed(1)}% util · {stats.paidCount}/{cards.length} paid
                </span>
              </div>
            </div>
          ) : walletTab === "vault" ? (
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium block">
                  Total Unused Balance
                </span>
                <div className="mt-1">
                  <OdometerNumber
                    value={stats.totalUnusedVault}
                    format={(n) => formatINR(n)}
                    formatDelta={(abs) => formatINR(abs)}
                    ready={vaultLoaded}
                    scopeKey="wallet-hero-vault"
                    showDelta
                    deltaPolarity="wealth"
                    className="text-2xl sm:text-3xl font-bold text-emerald-400"
                  />
                </div>
              </div>
              <span className="rounded-lg bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-1 text-[11px] font-mono tabular-nums text-emerald-300 shrink-0">
                {stats.activeVaultCount} active{" "}
                {stats.activeVaultCount === 1 ? "wallet" : "wallets"}
              </span>
            </div>
          ) : (
            <div className="flex items-end justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium block">
                  Effective Monthly Cost
                </span>
                <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                  <OdometerNumber
                    value={subSummary.effectiveMonthlyInr}
                    format={(n) => formatINR(n)}
                    formatDelta={(abs) => formatINR(abs)}
                    ready={vaultLoaded}
                    scopeKey="wallet-hero-subs"
                    showDelta
                    deltaPolarity="debt"
                    hapticOnChange
                    className="text-2xl sm:text-3xl font-bold text-emerald-400"
                  />
                  <span className="text-xs font-mono font-semibold text-zinc-400">/ mo</span>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-zinc-400 mt-1">
                  {formatINR(subSummary.annualizedBurnInr)} / yr · {subSummary.activeCount} active
                </p>
              </div>
              {subSummary.nextRenewal ? (
                <span className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[11px] font-mono tabular-nums text-amber-300 shrink-0 max-w-full truncate">
                  Next: {subSummary.nextRenewal.subscription.name} ·{" "}
                  {subSummary.nextRenewal.daysLeft === 0
                    ? "today"
                    : subSummary.nextRenewal.daysLeft < 0
                    ? `${Math.abs(subSummary.nextRenewal.daysLeft)}d late`
                    : `${subSummary.nextRenewal.daysLeft}d`}
                </span>
              ) : (
                <span className="rounded-lg bg-white/[0.06] border border-white/[0.09] px-2.5 py-1 text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                  No renewals due
                </span>
              )}
            </div>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Wallet sections"
          className="inline-flex items-center gap-1 rounded-2xl bg-[#16161A] border border-white/[0.08] p-1 w-full sm:w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={walletTab === "cards"}
            onClick={() => switchWalletTab("cards")}
            className={`relative cursor-pointer flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition ${
              walletTab === "cards"
                ? "text-black font-bold"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
            }`}
          >
            {walletTab === "cards" && (
              <motion.span
                layoutId="wallet-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-emerald-500 liquid-glass-pill"
              />
            )}
            <CreditCard className="relative z-10 hidden sm:block h-3.5 w-3.5 shrink-0" />
            <span className="relative z-10">Cards</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={walletTab === "vault"}
            onClick={() => switchWalletTab("vault")}
            className={`relative cursor-pointer flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition ${
              walletTab === "vault"
                ? "text-black font-bold"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
            }`}
          >
            {walletTab === "vault" && (
              <motion.span
                layoutId="wallet-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-emerald-500 liquid-glass-pill"
              />
            )}
            <Zap className="relative z-10 hidden sm:block h-3.5 w-3.5 shrink-0" />
            <span className="relative z-10">Wallets</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={walletTab === "subscriptions"}
            onClick={() => switchWalletTab("subscriptions")}
            className={`relative cursor-pointer flex-1 sm:flex-initial min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-2 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition ${
              walletTab === "subscriptions"
                ? "text-black font-bold"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
            }`}
          >
            {walletTab === "subscriptions" && (
              <motion.span
                layoutId="wallet-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-emerald-500 liquid-glass-pill"
              />
            )}
            <Repeat className="relative z-10 hidden sm:block h-3.5 w-3.5 shrink-0" />
            <span className="relative z-10">Subscriptions</span>
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {walletTab === "vault" ? (
          <motion.div
            key="wallet-tab-vault"
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ type: "spring", stiffness: 320, damping: 32, mass: 0.85 }}
          >
            <ModesOptimizerView
              embedded
              addWalletOpen={addWalletOpen}
              onAddWalletOpenChange={setAddWalletOpen}
            />
          </motion.div>
        ) : walletTab === "subscriptions" ? (
          <motion.div
            key="wallet-tab-subscriptions"
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ type: "spring", stiffness: 320, damping: 32, mass: 0.85 }}
          >
            <SubscriptionsVaultView
              subscriptions={subscriptions}
              creditCards={cards}
              vouchers={vouchersOnly}
              fxRateInr={fxRateInr}
              loaded={vaultLoaded}
              composerOpen={subComposerOpen}
              onComposerOpenChange={setSubComposerOpen}
              onChanged={loadVault}
            />
          </motion.div>
        ) : (
          <motion.div
            key="wallet-tab-cards"
            initial={{ opacity: 0, x: -28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -28 }}
            transition={{ type: "spring", stiffness: 320, damping: 32, mass: 0.85 }}
            className="space-y-5 sm:space-y-6"
          >
            <SectionGuide
              open={guide.open}
              onDismiss={guide.dismiss}
              heading="Cards Vault Quick Guide"
              items={[
                {
                  title: "Royal Vault & Drag-to-Reorder",
                  desc: "Tap to unseal the Royal Vault. Drag ⠿ on cards in the stack to reorder them; pull down or double-tap the stack border to seal.",
                },
                {
                  title: "4-Way Focused Card Deck",
                  desc: "Tap a card to focus: ‹ Swipe › cards · ↑ Card Details & Cashback Rules · ↓ Exit back to stack.",
                },
                {
                  title: "Inline Due & Payment Logs",
                  desc: "Edit any statement due directly in the ₹ box—utilization updates immediately, and Mark Paid logs the exact payment in history.",
                },
              ]}
            />

            {intelToast && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs font-medium text-emerald-300">
                {intelToast}
              </div>
            )}

            <MobileRoyalVault
              vaultLoaded={vaultLoaded}
              cards={cards}
              dueDrafts={dueDrafts}
              mobileStage={mobileStage}
              isUnsealing={isUnsealing}
              isSealing={isSealing}
              swipeDir={swipeDir}
              safeStackIndex={safeStackIndex}
              activeCard={activeCard}
              activeCardEffectiveDue={activeCardEffectiveDue}
              activeCardUtilPct={activeCardUtilPct}
              activeCardClearSheenToken={activeCardClearSheenToken}
              prefersReducedMotion={prefersReducedMotion}
              refreshingIntel={refreshingIntel}
              reorderingCardId={reorderingCardId}
              stage1TouchRef={stage1TouchRef}
              onOpenEnvelope={openEnvelope}
              onCloseEnvelope={closeEnvelope}
              onRefreshIntel={handleRefreshIntel}
              onOpenAddCard={() => setShowAddCardModal(true)}
              onStackReorder={handleStackReorder}
              onStackReorderEnd={handleStackReorderEnd}
              onStartReorder={(id) => setReorderingCardId(id)}
              onStage1BorderTap={handleStage1BorderTap}
              onOpenCardStage2={(selectedIdx) => {
                triggerHaptic(10);
                setActiveStackIndex(selectedIdx);
                setMobileStage(2);
              }}
              onExitStage2={() => setMobileStage(1)}
              onOpenDetailsStage3={() => setMobileStage(3)}
              onStage2DragEnd={handleStage2DragEnd}
              onMarkPaid={handleMarkPaid}
            />

            <DesktopCardsGrid
              vaultLoaded={vaultLoaded}
              cards={cards}
              stats={stats}
              paymentLogsCount={paymentLogs.length}
              dueDrafts={dueDrafts}
              expandedHistory={expandedHistory}
              logsByCard={logsByCard}
              safeStackIndex={safeStackIndex}
              activeCard={activeCard}
              activeCardEffectiveDue={activeCardEffectiveDue}
              activeCardClearSheenToken={activeCardClearSheenToken}
              totalDueClearSheenToken={totalDueClearSheenToken}
              prefersReducedMotion={prefersReducedMotion}
              focusedDueIdRef={focusedDueIdRef}
              onSelectStackIndex={setActiveStackIndex}
              onOpenDetail={setDetailCardId}
              onChangeDueDraft={(cardId, val) =>
                setDueDrafts((prev) => ({ ...prev, [cardId]: val }))
              }
              onCommitInlineDue={commitInlineDue}
              onResetBillingCycle={handleResetBillingCycle}
              onMarkPaid={handleMarkPaid}
              onToggleHistory={(cardId) =>
                setExpandedHistory((prev) => ({ ...prev, [cardId]: !prev[cardId] }))
              }
            />

            <CardDetailSheet
              card={activeDetailCard}
              dueDraftValue={
                activeDetailCard
                  ? dueDrafts[activeDetailCard.id] ?? String(activeDetailCard.amount_due)
                  : "0"
              }
              logs={activeDetailCard ? logsByCard.get(activeDetailCard.id) || [] : []}
              rules={activeDetailRules}
              newCardRuleText={newCardRuleText}
              confirmDeleteRuleId={confirmDeleteRuleId}
              focusedDueIdRef={focusedDueIdRef}
              onClose={closeDetailSheet}
              onChangeDueDraft={(cardId, val) =>
                setDueDrafts((prev) => ({ ...prev, [cardId]: val }))
              }
              onCommitInlineDue={commitInlineDue}
              onResetBillingCycle={handleResetBillingCycle}
              onMarkPaid={handleMarkPaid}
              onRuleTextChange={setNewCardRuleText}
              onAddCardRule={handleAddCardRule}
              onDeleteCardRule={handleDeleteCardRule}
            />

            <AddCardSheet
              open={showAddCardModal}
              existingCount={cards.length}
              onClose={() => setShowAddCardModal(false)}
              onSave={handleSaveNewCard}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
