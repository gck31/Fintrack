"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  Reorder,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "framer-motion";
import {
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  GripVertical,
  History,
  Info,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Wallet,
  X,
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
import { formatINR, formatLakhs, nowUtcIso, ordinalDay } from "@/lib/format";
import {
  FALLBACK_USD_INR_FX_RATE,
  computeSubscriptionsSummary,
} from "@/lib/subscriptions";
import { syncWithServer } from "@/lib/sync";
import { FavoriteStarButton } from "./FavoriteStarButton";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";
import { BottomSheet } from "./BottomSheet";
import { FinTrackSelect } from "./FinTrackSelect";
import { SkeletonBlock } from "./FinTrackSkeleton";
import { ModesOptimizerView } from "./ModesOptimizerView";
import { SubscriptionsVaultView } from "./cards/SubscriptionsVaultView";
import {
  OdometerNumber,
  usePrefersReducedMotion,
  useZeroTransitionSheen,
} from "./OdometerNumber";
import { PondRipple } from "./PondRipple";

function CardUtilizationBar({
  effectiveDue,
  utilPct,
  ready,
  scopeKey,
  className = "h-2 w-full rounded-full bg-black/40",
}: {
  effectiveDue: number;
  utilPct: number;
  ready: boolean;
  scopeKey: string;
  className?: string;
}) {
  const sheenToken = useZeroTransitionSheen(effectiveDue, ready, scopeKey);
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${
          utilPct > 30 ? "bg-amber-500" : "bg-emerald-500"
        }`}
        style={{ width: `${effectiveDue > 0 ? Math.max(3, Math.min(100, utilPct)) : 0}%` }}
      />
      {sheenToken > 0 && (
        <span
          key={sheenToken}
          aria-hidden="true"
          className="emerald-completion-sheen pointer-events-none absolute inset-0 rounded-full"
        />
      )}
    </div>
  );
}

function ClearedSealBadge({
  effectiveDue,
  sheenToken,
  reducedMotion,
}: {
  effectiveDue: number;
  sheenToken: number;
  reducedMotion: boolean;
}) {
  if (effectiveDue !== 0) return null;
  const shouldStamp = !reducedMotion && sheenToken > 0;
  return (
    <span
      key={shouldStamp ? `stamp-${sheenToken}` : "steady"}
      data-card-cleared-seal="true"
      className={`inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.22)] shrink-0 ${
        shouldStamp ? "card-cleared-stamp" : ""
      }`}
    >
      <span aria-hidden="true">✓</span>
      <span>Cleared</span>
    </span>
  );
}

function CardClearedShimmer({
  sheenToken,
  reducedMotion,
  roundedClass = "rounded-3xl",
}: {
  sheenToken: number;
  reducedMotion: boolean;
  roundedClass?: string;
}) {
  if (reducedMotion || sheenToken <= 0) return null;
  return (
    <span
      key={sheenToken}
      aria-hidden="true"
      className={`card-cleared-shimmer pointer-events-none absolute inset-0 z-20 ${roundedClass}`}
    />
  );
}

function CardZeroPayoffScope({
  effectiveDue,
  ready,
  scopeKey,
  children,
}: {
  effectiveDue: number;
  ready: boolean;
  scopeKey: string;
  children: (sheenToken: number) => React.ReactNode;
}) {
  const sheenToken = useZeroTransitionSheen(effectiveDue, ready, scopeKey);
  return <>{children(sheenToken)}</>;
}

interface Stage2CardSurfaceProps {
  card: CreditCardRecord;
  effectiveDue: number;
  utilPct: number;
  vaultLoaded: boolean;
  clearSheenToken: number;
  prefersReducedMotion: boolean;
  dueDraftValue: string;
  onDragEnd: (e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
}

function Stage2CardSurface({
  card,
  effectiveDue,
  utilPct,
  vaultLoaded,
  clearSheenToken,
  prefersReducedMotion,
  dueDraftValue,
  onDragEnd,
  onMarkPaid,
}: Stage2CardSurfaceProps) {
  const dragControls = useDragControls();
  const stage2DragX = useMotionValue(0);
  const stage2SheenX = useTransform(stage2DragX, [-160, 0, 160], ["-55%", "-12%", "35%"]);
  const stage2SheenOpacity = useTransform(
    stage2DragX,
    [-160, -28, 0, 28, 160],
    [0.55, 0.24, 0.18, 0.24, 0.55]
  );
  const isPaidZero =
    Boolean(card.payment_status) && (parseFloat(dueDraftValue) || 0) === 0;

  return (
    <motion.div
      drag
      dragListener={false}
      dragControls={dragControls}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.45}
      dragSnapToOrigin
      style={{ x: stage2DragX }}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest(
            "button, a, input, select, textarea, [data-no-card-drag='true']"
          )
        ) {
          return;
        }
        dragControls.start(e);
      }}
      onDragEnd={onDragEnd}
      whileDrag={{ scale: 0.985 }}
      className={`keep-dark-card card-specular-rim touch-none select-none cursor-grab active:cursor-grabbing rounded-3xl border p-6 bg-gradient-to-br ${cardGradient(
        card
      )} shadow-[0_22px_50px_rgba(0,0,0,0.65)] min-h-[236px] flex flex-col justify-between relative overflow-hidden`}
    >
      {/* Drag-reactive GPU-only metallic sheen (zero React re-renders during drag) */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          data-card-glint="true"
          style={{ x: stage2SheenX, opacity: stage2SheenOpacity }}
          className="pointer-events-none absolute -inset-y-8 left-[-40%] w-[180%] will-change-transform"
        >
          <div
            className="h-full w-full"
            style={{
              background:
                "linear-gradient(115deg, transparent 22%, rgba(255,255,255,0.08) 40%, rgba(255,255,255,0.42) 50%, rgba(255,255,255,0.08) 60%, transparent 78%)",
            }}
          />
        </motion.div>
      )}

      {/* One-shot diagonal emerald shimmer sweep on > 0 -> 0 clear */}
      <CardClearedShimmer
        sheenToken={clearSheenToken}
        reducedMotion={prefersReducedMotion}
        roundedClass="rounded-3xl"
      />

      {/* Top Row: EMV Chip + Network & Type */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="h-8 w-11 rounded-md bg-gradient-to-br from-amber-200/80 via-amber-400/70 to-amber-600/80 border border-amber-100/30 shadow-inner" />
        <div className="flex items-center gap-1.5">
          <span className="rounded-md bg-black/35 border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
            {card.network || "CARD"}
          </span>
          <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-1 text-[10px] font-semibold text-amber-300">
            {card.type}
          </span>
        </div>
      </div>

      {/* Center: Card Name & Current Due */}
      <div className="relative z-10 my-4 space-y-2">
        <h2 className="text-xl font-bold tracking-tight text-white truncate">
          {card.card}
        </h2>
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-widest text-zinc-400 block">
              Current Due
            </span>
            <ClearedSealBadge
              effectiveDue={effectiveDue}
              sheenToken={clearSheenToken}
              reducedMotion={prefersReducedMotion}
            />
          </div>
          <OdometerNumber
            value={effectiveDue}
            format={(n) => formatINR(n)}
            formatDelta={(abs) => formatINR(abs)}
            ready={vaultLoaded}
            scopeKey={card.id}
            showDelta
            deltaPolarity="debt"
            hapticOnChange
            className="text-3xl font-bold text-white"
          />
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-300">
              <span>Utilization</span>
              <span>
                {effectiveDue === 0
                  ? "₹0 due · Cleared"
                  : `${utilPct.toFixed(1)}%`}
              </span>
            </div>
            <CardUtilizationBar
              effectiveDue={effectiveDue}
              utilPct={utilPct}
              ready={vaultLoaded}
              scopeKey={card.id}
              className="h-1.5 w-full rounded-full bg-black/45"
            />
          </div>
        </div>
      </div>

      {/* Bottom Row: Statement / Due Dates + 1-Tap Mark Paid */}
      <div className="relative z-10 flex items-center justify-between gap-2 pt-3 border-t border-white/[0.1]">
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-zinc-300">
          <span>Stmt {ordinalDay(card.statement_gen)}</span>
          <span className="text-zinc-600">·</span>
          <span>Due {ordinalDay(card.bill_due)}</span>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onMarkPaid(card);
          }}
          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition active:scale-95 ${
            isPaidZero
              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
              : "bg-amber-500 hover:bg-amber-400 border-amber-300/60 text-black shadow-lg shadow-amber-500/20"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {isPaidZero
            ? `Paid${card.payment_date ? ` · ${card.payment_date}` : ""}`
            : "Mark Paid"}
        </button>
      </div>
    </motion.div>
  );
}

type WalletTab = "cards" | "vault" | "subscriptions";

function cardGradient(card: CreditCardRecord): string {
  const theme = (card.card_visual_theme || card.card).toLowerCase();
  if (theme.includes("regalia")) {
    return "from-amber-950/85 via-[#1c1810] to-[#121216] border-amber-500/40";
  }
  if (theme.includes("amex")) {
    return "from-slate-700/80 via-[#1a202c] to-[#121216] border-slate-300/35";
  }
  if (theme.includes("uni-wave") || theme.includes("wave")) {
    return "from-yellow-950/65 via-[#1c1912] to-[#121216] border-yellow-500/30";
  }
  if (theme.includes("uni-upi") || theme.includes("upi")) {
    return "from-teal-950/70 via-[#111b1b] to-[#121216] border-teal-500/30";
  }
  if (theme.includes("swiggy")) {
    return "from-orange-950/75 via-[#1e1410] to-[#121216] border-orange-500/35";
  }
  if (theme.includes("sbi-cashback") || theme.includes("cashback")) {
    return "from-emerald-950/75 via-[#101e1a] to-[#121216] border-emerald-500/35";
  }
  if (theme.includes("sbi")) {
    return "from-sky-950/75 via-[#101a24] to-[#121216] border-sky-500/30";
  }
  if (theme.includes("kotak") || theme.includes("pvr")) {
    return "from-rose-950/75 via-[#1e1217] to-[#121216] border-rose-500/35";
  }
  return "from-zinc-800/70 via-[#17171c] to-[#121216] border-white/15";
}

function parseJsonArray(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function triggerHaptic(pattern: number | number[] = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

function ruleMatchesCard(rule: NoteVoucherRecord, card: CreditCardRecord): boolean {
  const kind = (rule.kind || "").toLowerCase();
  if (kind !== "cashback_rule" && kind !== "card_note" && kind !== "rule") {
    return false;
  }
  const title = (rule.title || "").trim().toLowerCase();
  const cardName = (card.card || "").trim().toLowerCase();
  if (!title || !cardName) return false;
  if (title.includes(cardName) || (title.length >= 3 && cardName.includes(title))) {
    return true;
  }
  const stopWords = new Set(["card", "credit", "bank", "cc", "the", "and", "for"]);
  const cardTokens = cardName
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));
  if (!cardTokens.length) return false;
  return cardTokens.every((tok) => title.includes(tok));
}

const CARD_THEME_OPTIONS = [
  {
    value: "sbi-cashback",
    label: "Emerald Metallic",
    swatch: "linear-gradient(135deg, #065f46, #10b981)",
  },
  {
    value: "regalia-gold",
    label: "Royal Gold",
    swatch: "linear-gradient(135deg, #78350f, #f59e0b)",
  },
  {
    value: "amex",
    label: "Platinum Slate",
    swatch: "linear-gradient(135deg, #475569, #cbd5e1)",
  },
  {
    value: "swiggy",
    label: "Warm Ember",
    swatch: "linear-gradient(135deg, #9a3412, #fb923c)",
  },
  {
    value: "sbi",
    label: "Ocean Blue",
    swatch: "linear-gradient(135deg, #075985, #38bdf8)",
  },
  {
    value: "kotak-pvr",
    label: "Crimson Velvet",
    swatch: "linear-gradient(135deg, #881337, #fb7185)",
  },
  {
    value: "uni-upi",
    label: "Teal Obsidian",
    swatch: "linear-gradient(135deg, #115e59, #2dd4bf)",
  },
  {
    value: "default",
    label: "Graphite",
    swatch: "linear-gradient(135deg, #3f3f46, #a1a1aa)",
  },
];

const CARDS_STAGE_STORAGE_KEY = "fintrack_cards_stage_v1";

interface StackCardReorderItemProps {
  card: CreditCardRecord;
  index: number;
  total: number;
  effectiveDue: number;
  isPaid: boolean;
  isSelected: boolean;
  isReordering: boolean;
  onStartReorder: (id: string) => void;
  onEndReorder: () => void;
  onOpenCard: (index: number) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
}

function StackCardReorderItem({
  card,
  index,
  total,
  effectiveDue,
  isPaid,
  isSelected,
  isReordering,
  onStartReorder,
  onEndReorder,
  onOpenCard,
  onMarkPaid,
}: StackCardReorderItemProps) {
  const dragControls = useDragControls();
  const isFront = index === total - 1;
  const showInlinePay = effectiveDue > 0 && !isPaid;

  return (
    <Reorder.Item
      as="div"
      value={card}
      dragListener={false}
      dragControls={dragControls}
      onDragEnd={onEndReorder}
      whileDrag={{ scale: 1.03, zIndex: 99 }}
      style={{ zIndex: isReordering ? 99 : index + 1 }}
      onClick={(e) => {
        e.stopPropagation();
        if (isReordering) return;
        onOpenCard(index);
      }}
      className={`keep-dark-card relative w-full text-left rounded-2xl border p-3 sm:p-4 bg-gradient-to-br ${cardGradient(
        card
      )} shadow-[0_-6px_20px_rgba(0,0,0,0.55)] cursor-pointer select-none min-h-[120px] transition-shadow ${
        index > 0 ? "-mt-14" : ""
      } ${
        isReordering
          ? "ring-2 ring-emerald-400/80 shadow-2xl touch-none"
          : isSelected
          ? "ring-1 ring-amber-400/50"
          : ""
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            aria-label={`Reorder ${card.card}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              triggerHaptic(14);
              onStartReorder(card.id);
              dragControls.start(e);
            }}
            onClick={(e) => e.stopPropagation()}
            className="touch-none min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span
            className={`rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-200 shrink-0 ${
              showInlinePay ? "hidden min-[400px]:inline-block" : ""
            }`}
          >
            {card.network || "CARD"}
          </span>
          <span className="text-sm font-bold text-white truncate">{card.card}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span className="text-sm font-bold font-mono tabular-nums text-white shrink-0">
            {formatINR(effectiveDue)}
          </span>
          {showInlinePay && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onMarkPaid(card);
              }}
              aria-label={`Pay ${card.card}`}
              className="min-h-[40px] px-3 inline-flex items-center justify-center rounded-xl bg-amber-500 hover:bg-amber-400 border border-amber-300/60 text-xs font-bold text-black shadow-md shadow-amber-500/20 active:scale-95 transition shrink-0"
            >
              Pay
            </button>
          )}
        </div>
      </div>

      {isFront && (
        <div className="mt-6 flex items-end justify-between gap-2 text-[11px] text-zinc-300">
          <span className="inline-flex items-center gap-1 text-zinc-400 truncate">
            Stmt {ordinalDay(card.statement_gen)} · Due {ordinalDay(card.bill_due)}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300 shrink-0">
            Tap to open · Drag ⠿ to reorder <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>
      )}
    </Reorder.Item>
  );
}

export function CardsVaultView() {
  const [walletTab, setWalletTab] = useState<WalletTab>("cards");
  const [vaultLoaded, setVaultLoaded] = useState(false);
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<CardPaymentLogRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [fxRateInr, setFxRateInr] = useState<number>(FALLBACK_USD_INR_FX_RATE);
  const [subComposerOpen, setSubComposerOpen] = useState(false);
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

  // Add Card modal state
  const [showAddCardModal, setShowAddCardModal] = useState(false);
  const [newCardName, setNewCardName] = useState("");
  const [newCardNetwork, setNewCardNetwork] = useState("VISA");
  const [newCardType, setNewCardType] = useState("Cashback");
  const [newCardLimit, setNewCardLimit] = useState("100000");
  const [newCardDue, setNewCardDue] = useState("0");
  const [newCardStmtDay, setNewCardStmtDay] = useState("15");
  const [newCardDueDay, setNewCardDueDay] = useState("5");
  const [newCardAnnualFee, setNewCardAnnualFee] = useState("LTF");
  const [newCardSummary, setNewCardSummary] = useState("");
  const [newCardTheme, setNewCardTheme] = useState("sbi-cashback");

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

  useEffect(() => {
    const closeTopOverlay = (): boolean => {
      if (walletTab !== "cards") {
        return false;
      }
      if (showAddCardModal) {
        setShowAddCardModal(false);
        return true;
      }
      if (detailCardId !== null) {
        setDetailCardId(null);
        return true;
      }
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
        closeTopOverlay();
      }
    };
    const handleAndroidBack = (e: Event) => {
      if (closeTopOverlay()) {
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

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCardName.trim();
    if (!cleanName) return;
    const limitNum = Math.max(0, Math.round((parseFloat(newCardLimit) || 0) * 100) / 100);
    const dueNum = Math.max(0, Math.round((parseFloat(newCardDue) || 0) * 100) / 100);
    const stmtDay = parseInt(newCardStmtDay, 10);
    const dueDay = parseInt(newCardDueDay, 10);

    const record: CreditCardRecord = {
      id: `cc-custom-${Date.now()}`,
      row_order: cards.length,
      card: cleanName,
      type: newCardType.trim() || "Cashback",
      network: newCardNetwork.trim() || "VISA",
      card_limit: limitNum,
      status: "Active",
      statement_gen: !Number.isNaN(stmtDay) && stmtDay >= 1 && stmtDay <= 31 ? stmtDay : null,
      bill_due: !Number.isNaN(dueDay) && dueDay >= 1 && dueDay <= 31 ? dueDay : null,
      amount_due: dueNum,
      payment_status: 0,
      payment_date: "",
      card_visual_theme: newCardTheme,
      image_url: "",
      annual_fee: newCardAnnualFee.trim() || "LTF",
      fee_waiver_rule: "",
      reward_rate_summary: newCardSummary.trim(),
      key_perks: "[]",
      fine_print_decoded: "[]",
      last_fetched_at: "",
      updated_at: nowUtcIso(),
      is_deleted: 0,
      _dirty: 1,
    };

    await saveCreditCardLocal(record);
    setNewCardName("");
    setNewCardSummary("");
    setNewCardDue("0");
    setShowAddCardModal(false);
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

  useEffect(() => {
    return () => {
      if (confirmDeleteRuleTimerRef.current) clearTimeout(confirmDeleteRuleTimerRef.current);
    };
  }, []);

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

  const closeDetailSheet = () => {
    if (detailCardId !== null) {
      setDetailCardId(null);
    }
    if (mobileStage === 3) {
      setMobileStage(2);
    }
  };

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
                <RefreshCw className={`relative z-10 h-3.5 w-3.5 text-emerald-400 ${refreshingIntel ? "animate-spin" : ""}`} />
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
                {stats.activeVaultCount} active {stats.activeVaultCount === 1 ? "wallet" : "wallets"}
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
          <ModesOptimizerView embedded />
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

          {/* ==================== MOBILE (< 1024px): 4-STAGE ROYAL VAULT JOURNEY ==================== */}
          <div className="lg:hidden space-y-4">
            {!vaultLoaded ? (
              <div className="space-y-4" aria-busy="true">
                <div className="obsidian-card rounded-2xl px-4 py-3 flex items-center justify-between">
                  <SkeletonBlock className="h-4 w-32 rounded" />
                  <SkeletonBlock className="h-4 w-24 rounded" />
                </div>
                <div className="obsidian-card rounded-3xl p-6 min-h-[280px] flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <SkeletonBlock className="h-6 w-28 rounded-full" />
                    <SkeletonBlock className="h-6 w-14 rounded-full" />
                  </div>
                  <div className="space-y-2.5">
                    <SkeletonBlock className="h-7 w-44 rounded-lg" />
                    <SkeletonBlock className="h-4 w-56 max-w-full rounded" />
                  </div>
                  <div className="flex items-center justify-between">
                    <SkeletonBlock className="h-4 w-24 rounded" />
                    <SkeletonBlock className="h-9 w-24 rounded-xl" />
                  </div>
                </div>
              </div>
            ) : (
              <>
            {/* Cards Summary Strip (Paid count & Limit) */}
            <div className="obsidian-card rounded-2xl px-4 py-3 flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-zinc-400">
                {cards.length} Cards · <strong className="text-white">{stats.paidCount}/{cards.length} paid</strong>
              </span>
              <span className="text-emerald-400 font-semibold">
                {formatINR(stats.totalLimit)} limit
              </span>
            </div>

        <AnimatePresence mode="wait">
          {/* STAGE 0: Royal Sealed Envelope Entry */}
          {mobileStage === 0 && (
            <motion.div
              key="vault-stage-0"
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{
                opacity: isUnsealing ? 0 : 1,
                y: isUnsealing ? -18 : 0,
                scale: isUnsealing ? 1.05 : 1,
              }}
              exit={{ opacity: 0, scale: 1.04, y: -12 }}
              transition={{ duration: 0.32, ease: "easeOut" }}
            >
              <button
                type="button"
                onClick={openEnvelope}
                aria-label={`Open Royal Cards Vault (${cards.length} cards)`}
                className="keep-dark-card w-full text-left relative rounded-3xl overflow-hidden border border-amber-500/35 bg-gradient-to-br from-[#1b1812] via-[#131318] to-[#0b0b0e] shadow-[0_24px_60px_rgba(0,0,0,0.65)] min-h-[280px] flex flex-col justify-between p-6 group active:scale-[0.99] transition-transform"
              >
                {/* Gold Inner Filigree Frame */}
                <div className="pointer-events-none absolute inset-3 rounded-2xl border border-amber-400/20" />

                {/* Animated Top Envelope Flap */}
                <motion.div
                  animate={{ rotateX: isUnsealing ? -165 : 0 }}
                  transition={{ duration: 0.34, ease: "easeInOut" }}
                  style={{ transformOrigin: "top center", perspective: 900 }}
                  className="pointer-events-none absolute inset-x-0 top-0 h-36 overflow-hidden"
                >
                  <svg
                    viewBox="0 0 400 140"
                    preserveAspectRatio="none"
                    className="w-full h-full"
                  >
                    <defs>
                      <linearGradient id="royalFlapGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#262015" />
                        <stop offset="55%" stopColor="#17161c" />
                        <stop offset="100%" stopColor="#0f0f13" />
                      </linearGradient>
                    </defs>
                    <polygon
                      points="0,0 400,0 200,126"
                      fill="url(#royalFlapGrad)"
                      stroke="rgba(245, 158, 11, 0.38)"
                      strokeWidth="1.5"
                    />
                  </svg>
                </motion.div>

                {/* Top Corner Vault Label */}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    <Lock className="h-3 w-3" />
                    Royal Vault
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {cards.length} Lines
                  </span>
                </div>

                {/* Center Embossed Wax Seal / Crest Badge */}
                <div className="relative z-10 my-6 flex flex-col items-center justify-center text-center">
                  <motion.div
                    animate={
                      isUnsealing
                        ? { scale: 1.2, opacity: 0 }
                        : { scale: [1, 1.03, 1], opacity: 1 }
                    }
                    transition={
                      isUnsealing
                        ? { duration: 0.25 }
                        : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
                    }
                    className="h-20 w-20 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-amber-800 p-[2px] shadow-[0_0_32px_rgba(245,158,11,0.35)]"
                  >
                    <div className="h-full w-full rounded-full bg-gradient-to-br from-[#231d12] to-[#111115] flex flex-col items-center justify-center border border-amber-200/20">
                      <Shield className="h-6 w-6 text-amber-300" />
                      <span className="text-[9px] font-bold uppercase tracking-widest text-amber-200 mt-1">
                        Sealed
                      </span>
                    </div>
                  </motion.div>

                  <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-black/45 border border-amber-500/30 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-lg">
                    <span>{cards.length} Cards · Vault</span>
                  </div>
                </div>

                {/* Bottom Unseal Hint */}
                <div className="relative z-10 flex items-center justify-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <ChevronUp className="h-3.5 w-3.5 text-amber-400 animate-bounce" />
                  <span>Tap to unseal vault</span>
                </div>
              </button>
            </motion.div>
          )}

          {/* STAGE 1: Inside the Vault — Card Stack + Add Card */}
          {mobileStage === 1 && (
            <motion.div
              key="vault-stage-1"
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{
                opacity: isSealing ? 0 : 1,
                y: isSealing ? 28 : 0,
                scale: isSealing ? 0.95 : 1,
              }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              onTouchStart={(e) => {
                if (reorderingCardId || e.touches.length !== 1) return;
                const t = e.touches[0];
                stage1TouchRef.current = {
                  startX: t.clientX,
                  startY: t.clientY,
                  atTop: typeof window !== "undefined" ? window.scrollY <= 4 : true,
                };
              }}
              onTouchEnd={(e) => {
                if (reorderingCardId || !stage1TouchRef.current.atTop) return;
                if (typeof window !== "undefined" && window.scrollY > 4) return;
                const t = e.changedTouches[0];
                if (!t) return;
                const deltaY = t.clientY - stage1TouchRef.current.startY;
                const deltaX = Math.abs(t.clientX - stage1TouchRef.current.startX);
                if (deltaY > 70 && deltaY > deltaX * 1.3) {
                  closeEnvelope();
                }
              }}
              className="space-y-3.5"
            >
              {/* Stage 1 Action Bar (Icon-only Refresh & Add; double-tap header/border or pull ↓ to seal) */}
              <div
                onClick={handleStage1BorderTap}
                className="flex items-center justify-between gap-2 px-1"
              >
                <div className="min-w-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400 block">
                    Vault Open · {cards.length} Cards
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Pull ↓ or double-tap here to seal
                  </span>
                </div>

                <div
                  className="flex items-center gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={handleRefreshIntel}
                    disabled={refreshingIntel}
                    aria-label="Refresh card intelligence"
                    title="Refresh Intel"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-emerald-400 active:scale-95 transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${refreshingIntel ? "animate-spin" : ""}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAddCardModal(true)}
                    aria-label="Add credit card"
                    title="Add Card"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black transition active:scale-95 shadow-lg shadow-emerald-500/20"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Tactile Stacked Metallic Card Deck (Hold & Drag Reorderable) */}
              {cards.length === 0 ? (
                <div
                  onClick={handleStage1BorderTap}
                  className="obsidian-card rounded-2xl p-8 text-center space-y-3"
                >
                  <CreditCard className="h-8 w-8 text-zinc-500 mx-auto" />
                  <p className="text-sm text-zinc-400">No credit cards in your vault yet.</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowAddCardModal(true);
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-black font-bold text-xs px-4 py-2"
                  >
                    <Plus className="h-4 w-4" /> Add First Card
                  </button>
                </div>
              ) : (
                <div
                  onClick={handleStage1BorderTap}
                  className="obsidian-card rounded-3xl p-3 sm:p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-300">
                      <Layers className="h-3.5 w-3.5 text-amber-400" />
                      Tap card to focus · Drag ⠿ to reorder
                    </span>
                    <span>Pull ↓ to seal</span>
                  </div>

                  <Reorder.Group
                    as="div"
                    axis="y"
                    values={cards}
                    onReorder={handleStackReorder}
                    className="pt-1 pb-2"
                  >
                    {cards.map((card, idx) => {
                      const draftVal = parseFloat(dueDrafts[card.id] ?? String(card.amount_due));
                      const effDue = Number.isNaN(draftVal) ? card.amount_due : draftVal;
                      return (
                        <StackCardReorderItem
                          key={card.id}
                          card={card}
                          index={idx}
                          total={cards.length}
                          effectiveDue={effDue}
                          isPaid={Boolean(card.payment_status)}
                          isSelected={idx === safeStackIndex}
                          isReordering={reorderingCardId === card.id}
                          onStartReorder={(id) => setReorderingCardId(id)}
                          onEndReorder={handleStackReorderEnd}
                          onOpenCard={(selectedIdx) => {
                            triggerHaptic(10);
                            setActiveStackIndex(selectedIdx);
                            setMobileStage(2);
                          }}
                          onMarkPaid={handleMarkPaid}
                        />
                      );
                    })}
                  </Reorder.Group>
                </div>
              )}
            </motion.div>
          )}

          {/* STAGE 2: Focused Literal Card UI & 4-Way Gesture Controls */}
          {mobileStage === 2 && activeCard && (
            <motion.div
              key="vault-stage-2"
              data-no-tab-swipe="true"
              initial={{ opacity: 0, scale: 0.95, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
              className="space-y-4"
            >
              {/* Deck Navigation Header */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMobileStage(1);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-300 active:scale-95"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Stack</span>
                </button>

                <div className="flex items-center gap-2.5">
                  {cards.length > 1 && (
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {cards.map((c, idx) => (
                        <span
                          key={c.id}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === safeStackIndex
                              ? "w-4 bg-emerald-400"
                              : "w-1.5 bg-white/20"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  <span className="text-xs font-mono font-semibold tabular-nums text-zinc-400">
                    {safeStackIndex + 1} / {cards.length}
                  </span>
                </div>
              </div>

              {/* 4-Way Draggable Literal Credit Card */}
              <div className="relative overflow-hidden rounded-3xl py-2">
                <AnimatePresence mode="popLayout" custom={swipeDir}>
                  <motion.div
                    key={activeCard.id}
                    custom={swipeDir}
                    initial={{ opacity: 0, x: swipeDir * 64, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: swipeDir * -64, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  >
                    <Stage2CardSurface
                      card={activeCard}
                      effectiveDue={activeCardEffectiveDue}
                      utilPct={activeCardUtilPct}
                      vaultLoaded={vaultLoaded}
                      clearSheenToken={activeCardClearSheenToken}
                      prefersReducedMotion={prefersReducedMotion}
                      dueDraftValue={dueDrafts[activeCard.id] ?? String(activeCard.amount_due)}
                      onDragEnd={handleStage2DragEnd}
                      onMarkPaid={handleMarkPaid}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Minimal Directional Edge Hints + Accessible Details Action */}
              <div className="flex items-center justify-between px-2">
                <span className="text-[11px] text-zinc-400">
                  ‹ Swipe › cards · ↑ Details · ↓ Exit
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMobileStage(3);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/[0.09] px-3 py-1.5 text-xs font-semibold text-emerald-400 active:scale-95"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Details</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
              </>
            )}
      </div>

      {/* ==================== DESKTOP (lg:): SPACIOUS VAULT EXPERIENCE ==================== */}
      <div className="hidden lg:block space-y-6">
        {!vaultLoaded ? (
          <div className="space-y-6" aria-busy="true">
            <div className="grid grid-cols-3 gap-4">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="obsidian-card rounded-2xl p-5 space-y-2.5">
                  <SkeletonBlock className="h-3.5 w-28 rounded" />
                  <SkeletonBlock className="h-9 w-36 rounded-lg" />
                  <SkeletonBlock className="h-3.5 w-44 max-w-full rounded" />
                </div>
              ))}
            </div>
            <div className="obsidian-card rounded-2xl p-5 space-y-4">
              <SkeletonBlock className="h-4 w-40 rounded" />
              <div className="flex gap-2">
                <SkeletonBlock className="h-10 w-28 rounded-xl" />
                <SkeletonBlock className="h-10 w-32 rounded-xl" />
                <SkeletonBlock className="h-10 w-24 rounded-xl" />
              </div>
              <SkeletonBlock className="h-48 w-full rounded-2xl" />
            </div>
          </div>
        ) : (
          <>
        {/* Vault KPI Strip */}
        <div className="grid grid-cols-3 gap-4">
          <div className="obsidian-card rounded-2xl p-5">
            <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
              Total Credit Limit
            </span>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold font-mono tabular-nums text-white">
                {formatLakhs(stats.totalLimit)}
              </span>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {formatINR(stats.totalLimit)}
              </span>
            </div>
            <p className="mt-1 text-xs text-emerald-400 flex items-center gap-1 tabular-nums">
              <Shield className="h-3.5 w-3.5" /> Across {cards.length} credit lines
            </p>
          </div>

          <div className="obsidian-card rounded-2xl p-5">
            <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
              Total Amount Due
            </span>
            <div className="mt-2 flex items-baseline gap-2.5">
              <OdometerNumber
                value={stats.totalDue}
                format={(n) => formatINR(n)}
                formatDelta={(abs) => formatINR(abs)}
                ready={vaultLoaded}
                scopeKey="wallet-desktop-total-due"
                showDelta
                deltaPolarity="debt"
                hapticOnChange
                className="text-3xl font-bold text-amber-400"
              />
            </div>
            <p className="mt-1 text-xs text-zinc-400 tabular-nums">
              {stats.paidCount} of {cards.length} marked paid · {paymentLogs.length} payments logged
            </p>
          </div>

          <div className="obsidian-card rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                Overall Utilization
              </span>
              <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                {stats.utilization.toFixed(1)}%
              </span>
            </div>
            <div className="relative mt-3 h-3 w-full rounded-full bg-white/[0.06] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, stats.utilization)}%` }}
                className={`h-full rounded-full ${
                  stats.utilization > 30 ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              {totalDueClearSheenToken > 0 && (
                <span
                  key={totalDueClearSheenToken}
                  aria-hidden="true"
                  className="emerald-completion-sheen pointer-events-none absolute inset-0 rounded-full"
                />
              )}
            </div>
            <p className="mt-2 text-xs text-zinc-500">Healthy target: under 30% utilization</p>
          </div>
        </div>

        {/* Interactive Visual Card Stack */}
        {cards.length > 0 && (
          <div className="obsidian-card rounded-2xl p-5 w-full max-w-full min-w-0">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-semibold text-white">Interactive Card Stack</h2>
              </div>
              <span className="text-xs text-zinc-500">
                Tap card preview for full perks, rules &amp; fine print
              </span>
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
              {cards.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveStackIndex(idx)}
                  className={`shrink-0 min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-medium border transition ${
                    idx === safeStackIndex
                      ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
                      : "bg-white/[0.03] border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {c.card}
                </button>
              ))}
            </div>

            {activeCard && (
              <motion.div
                key={activeCard.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setDetailCardId(activeCard.id)}
                className={`keep-dark-card card-specular-rim relative overflow-hidden cursor-pointer rounded-2xl border p-6 bg-gradient-to-br ${cardGradient(
                  activeCard
                )} shadow-2xl hover:brightness-110 transition`}
              >
                <CardClearedShimmer
                  sheenToken={activeCardClearSheenToken}
                  reducedMotion={prefersReducedMotion}
                  roundedClass="rounded-2xl"
                />
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200">
                        {activeCard.network || "Card"}
                      </span>
                      <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        {activeCard.type}
                      </span>
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-300">
                        {activeCard.annual_fee || "LTF"}
                      </span>
                      <ClearedSealBadge
                        effectiveDue={activeCardEffectiveDue}
                        sheenToken={activeCardClearSheenToken}
                        reducedMotion={prefersReducedMotion}
                      />
                    </div>
                    <h3 className="text-2xl font-bold text-white mt-2">{activeCard.card}</h3>
                    <p className="text-xs text-zinc-300/90 mt-1 max-w-2xl">
                      {activeCard.reward_rate_summary}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                      Current Due
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-white">
                      <OdometerNumber
                        value={activeCardEffectiveDue}
                        format={(n) => formatINR(n)}
                        ready={vaultLoaded}
                        scopeKey={`stack-${activeCard.id}`}
                        className="text-2xl font-bold text-white"
                      />
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 mt-1">
                      <Info className="h-3 w-3" /> Tap for Card Intel
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        )}

        {/* All Cards Grid with Inline Editable Dues + History Drawer */}
        <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
          {cards.map((card) => {
            const draftStr = dueDrafts[card.id] ?? String(card.amount_due);
            const effectiveDue = Math.max(0, parseFloat(draftStr) || 0);
            const util =
              card.card_limit > 0 ? Math.min(100, (effectiveDue / card.card_limit) * 100) : 0;
            const isPaid = Boolean(card.payment_status);
            const cardLogs = logsByCard.get(card.id) || [];
            const historyOpen = Boolean(expandedHistory[card.id]);

            return (
              <CardZeroPayoffScope
                key={card.id}
                effectiveDue={effectiveDue}
                ready={vaultLoaded}
                scopeKey={`grid-seal-${card.id}`}
              >
                {(gridSheenToken) => (
                  <motion.div
                    whileHover={{ y: -2 }}
                    className={`keep-dark-card relative overflow-hidden min-w-0 max-w-full rounded-2xl border p-5 bg-gradient-to-br ${cardGradient(
                      card
                    )} flex flex-col justify-between gap-4`}
                  >
                    <CardClearedShimmer
                      sheenToken={gridSheenToken}
                      reducedMotion={prefersReducedMotion}
                      roundedClass="rounded-2xl"
                    />
                    <div className="relative z-10">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailCardId(card.id)}
                          className="text-left group flex-1 min-w-0"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                              {card.network}
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                              {card.type}
                            </span>
                            <ClearedSealBadge
                              effectiveDue={effectiveDue}
                              sheenToken={gridSheenToken}
                              reducedMotion={prefersReducedMotion}
                            />
                          </div>
                      <h3 className="text-base font-bold text-white mt-2 flex items-center gap-1.5 group-hover:text-emerald-300 transition">
                        <CreditCard className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span className="truncate">{card.card}</span>
                      </h3>
                      {card.reward_rate_summary && (
                        <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                          {card.reward_rate_summary}
                        </p>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailCardId(card.id)}
                      aria-label={`View ${card.card} intelligence`}
                      className="shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300"
                      title="View Card Intel & Fine Print"
                    >
                      <Info className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Always-Editable Inline Amount Due + Limit */}
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <label className="text-[11px] text-zinc-400 flex items-center gap-1 mb-1">
                        <span>Amount Due</span>
                        <HelpTip text="Type statement balance directly here. Clicking Mark Paid records this amount in Payment History and resets due to ₹0." />
                      </label>
                      <div className="flex items-center min-h-[42px] rounded-xl bg-black/40 border border-white/15 focus-within:border-emerald-500/60 px-2.5 py-1.5">
                        <span className="text-sm font-mono text-zinc-400 mr-1">₹</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={draftStr}
                          onFocus={() => {
                            focusedDueIdRef.current = card.id;
                          }}
                          onChange={(e) =>
                            setDueDrafts((prev) => ({ ...prev, [card.id]: e.target.value }))
                          }
                          onBlur={(e) => {
                            if (focusedDueIdRef.current === card.id) {
                              focusedDueIdRef.current = null;
                            }
                            commitInlineDue(card, e.target.value);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-full bg-transparent text-lg font-bold font-mono text-white focus:outline-none tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="text-right shrink-0 pb-1">
                      <div className="text-[11px] text-zinc-500">Limit</div>
                      <div className="text-xs font-mono font-semibold tabular-nums text-zinc-300">
                        {card.card_limit > 0 ? formatLakhs(card.card_limit) : "₹0 / Shared"}
                      </div>
                    </div>
                  </div>

                  {/* Utilization Bar */}
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Utilization</span>
                      <span className="font-mono tabular-nums">{util.toFixed(1)}%</span>
                    </div>
                    <CardUtilizationBar
                      effectiveDue={effectiveDue}
                      utilPct={util}
                      ready={vaultLoaded}
                      scopeKey={`grid-${card.id}`}
                      className="h-2 w-full rounded-full bg-black/40"
                    />
                  </div>
                </div>

                {/* Statement / Due Badges + Mark Paid */}
                <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 border border-white/[0.06]">
                        <Sparkles className="h-3 w-3 text-zinc-400" />
                        Stmt {ordinalDay(card.statement_gen)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 border border-white/[0.06]">
                        <CalendarClock className="h-3 w-3 text-amber-400" />
                        Due {ordinalDay(card.bill_due)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isPaid && (
                        <button
                          type="button"
                          onClick={() => handleResetBillingCycle(card.id)}
                          title="Reset cycle for this card"
                          aria-label={`Reset cycle for ${card.card}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleMarkPaid(card)}
                        className={`min-h-[44px] inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                          isPaid && effectiveDue === 0
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                            : "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isPaid && effectiveDue === 0
                          ? `Paid${card.payment_date ? ` · ${card.payment_date}` : ""}`
                          : "Mark Paid"}
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Payment History Drawer */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistory((prev) => ({ ...prev, [card.id]: !historyOpen }))
                      }
                      className="w-full min-h-[40px] flex items-center justify-between rounded-xl bg-black/25 hover:bg-black/40 px-3 py-1.5 text-[11px] text-zinc-400 transition"
                    >
                      <span className="flex items-center gap-1.5">
                        <History className="h-3 w-3 text-emerald-400" />
                        Payment History ({cardLogs.length})
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          historyOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {historyOpen && (
                      <div className="mt-1.5 rounded-xl bg-black/35 border border-white/[0.06] p-2.5 space-y-1.5 max-h-32 overflow-y-auto">
                        {cardLogs.length === 0 ? (
                          <div className="text-[11px] text-zinc-500 text-center py-1">
                            No payments logged yet. Click &ldquo;Mark Paid&rdquo; to record.
                          </div>
                        ) : (
                          cardLogs.map((log) => (
                            <div
                              key={log.id}
                              className="flex items-center justify-between text-[11px] border-b last:border-b-0 border-white/[0.05] pb-1 last:pb-0"
                            >
                              <span className="text-zinc-300">
                                {log.billing_month || "Cycle"} ·{" "}
                                <span className="text-zinc-500">
                                  {new Date(log.paid_at).toLocaleDateString()}
                                </span>
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-emerald-400">
                                {formatINR(log.amount_paid)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
                )}
              </CardZeroPayoffScope>
            );
          })}
        </div>
          </>
        )}
      </div>

      {/* ==================== STAGE 3 & DESKTOP CARD INTELLIGENCE SHEET ==================== */}
      <BottomSheet
        open={Boolean(activeDetailCard)}
        onClose={closeDetailSheet}
        maxWidthClass="max-w-xl"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
        ariaLabel="Card details and intelligence"
      >
        {activeDetailCard && (
          <>
              {/* Header */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-widest text-amber-400">
                  Card Details &amp; Intel
                </span>
                <button
                  type="button"
                  onClick={closeDetailSheet}
                  aria-label="Close card intelligence sheet"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Realistic Metallic Card Art Showcase */}
              <div
                className={`keep-dark-card rounded-2xl border p-5 sm:p-6 bg-gradient-to-br ${cardGradient(
                  activeDetailCard
                )} relative overflow-hidden shadow-2xl`}
              >
                <div className="flex items-center justify-between">
                  <div className="h-8 w-11 rounded-md bg-gradient-to-br from-amber-200/80 via-amber-400/70 to-amber-600/80 border border-amber-100/30" />
                  <span className="rounded-md bg-black/30 border border-white/15 px-2.5 py-1 text-xs font-bold uppercase tracking-widest text-white">
                    {activeDetailCard.network || "CARD"}
                  </span>
                </div>

                {activeDetailCard.image_url && (
                  <img
                    src={activeDetailCard.image_url}
                    alt={activeDetailCard.card}
                    className="mt-3 h-14 object-contain rounded-lg opacity-90"
                  />
                )}

                <div className="mt-5">
                  <div className="text-[11px] uppercase tracking-widest text-zinc-300/75">
                    {activeDetailCard.type} · {activeDetailCard.status}
                  </div>
                  <h2 className="text-2xl font-bold text-white tracking-tight mt-0.5">
                    {activeDetailCard.card}
                  </h2>
                </div>

                <div className="mt-5 flex items-center justify-between text-xs font-mono tabular-nums text-zinc-300">
                  <span className="tabular-nums">
                    Limit:{" "}
                    <strong className="text-white">
                      {activeDetailCard.card_limit > 0
                        ? formatINR(activeDetailCard.card_limit)
                        : "Shared"}
                    </strong>
                  </span>
                  <span>
                    Stmt {ordinalDay(activeDetailCard.statement_gen)} · Due{" "}
                    {ordinalDay(activeDetailCard.bill_due)}
                  </span>
                </div>
              </div>

              {/* Always-Editable Inline Amount Due + Utilization + Mark Paid */}
              {(() => {
                const draftStr =
                  dueDrafts[activeDetailCard.id] ?? String(activeDetailCard.amount_due);
                const effDue = Math.max(0, parseFloat(draftStr) || 0);
                const util =
                  activeDetailCard.card_limit > 0
                    ? Math.min(100, (effDue / activeDetailCard.card_limit) * 100)
                    : 0;
                const isPaid = Boolean(activeDetailCard.payment_status);

                return (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <label className="text-[11px] text-zinc-400 flex items-center gap-1 mb-1">
                          <span>Inline Amount Due (₹)</span>
                          <HelpTip text="Edit statement due directly. Mark Paid logs the exact ₹ amount to Payment History and resets due to ₹0." />
                        </label>
                        <div className="flex items-center min-h-[44px] rounded-xl bg-[#16161A] border border-white/15 focus-within:border-emerald-500/60 px-3 py-1.5">
                          <span className="text-sm font-mono text-zinc-400 mr-1.5">₹</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            value={draftStr}
                            onFocus={() => {
                              focusedDueIdRef.current = activeDetailCard.id;
                            }}
                            onChange={(e) =>
                              setDueDrafts((prev) => ({
                                ...prev,
                                [activeDetailCard.id]: e.target.value,
                              }))
                            }
                            onBlur={(e) => {
                              if (focusedDueIdRef.current === activeDetailCard.id) {
                                focusedDueIdRef.current = null;
                              }
                              commitInlineDue(activeDetailCard, e.target.value);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-full bg-transparent text-xl font-bold font-mono text-white focus:outline-none tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isPaid && (
                          <button
                            type="button"
                            onClick={() => handleResetBillingCycle(activeDetailCard.id)}
                            title="Reset cycle for this card"
                            aria-label={`Reset cycle for ${activeDetailCard.card}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleMarkPaid(activeDetailCard)}
                          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border transition active:scale-95 ${
                            isPaid && effDue === 0
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/35"
                              : "bg-amber-500 hover:bg-amber-400 text-black border-amber-400"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {isPaid && effDue === 0
                            ? `Paid${
                                activeDetailCard.payment_date
                                  ? ` · ${activeDetailCard.payment_date}`
                                  : ""
                              }`
                            : "Mark Paid"}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                        <span>Utilization</span>
                        <span className="font-mono font-semibold tabular-nums text-zinc-200">
                          {util.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            util > 30 ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${Math.max(effDue > 0 ? 3 : 0, util)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Payment History Logs */}
              {(() => {
                const detailLogs = logsByCard.get(activeDetailCard.id) || [];
                return (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5 text-emerald-400" />
                        Payment History ({detailLogs.length})
                      </h4>
                    </div>
                    {detailLogs.length === 0 ? (
                      <p className="text-xs text-zinc-500">
                        No payments logged yet. Tap &ldquo;Mark Paid&rdquo; to record a cycle payment.
                      </p>
                    ) : (
                      <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                        {detailLogs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between text-xs border-b last:border-b-0 border-white/[0.05] pb-1.5 last:pb-0"
                          >
                            <span className="text-zinc-300">
                              {log.billing_month || "Cycle"} ·{" "}
                              <span className="text-zinc-500">
                                {new Date(log.paid_at).toLocaleDateString()}
                              </span>
                            </span>
                            <span className="font-mono font-bold tabular-nums text-emerald-400">
                              {formatINR(log.amount_paid)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Fee & Waiver Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
                  <div className="text-[11px] text-zinc-500 uppercase tracking-wider">
                    Annual Fee
                  </div>
                  <div className="text-sm font-bold text-white mt-1">
                    {activeDetailCard.annual_fee || "—"}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
                  <div className="text-[11px] text-zinc-500 uppercase tracking-wider">
                    Fee Waiver
                  </div>
                  <div className="text-sm font-semibold text-emerald-400 mt-1">
                    {activeDetailCard.fee_waiver_rule || "—"}
                  </div>
                </div>
              </div>

              {/* TL;DR Reward Rate */}
              {activeDetailCard.reward_rate_summary && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <Award className="h-4 w-4" />
                    TL;DR Reward Rate
                  </div>
                  <p className="text-sm text-zinc-100 mt-1.5 leading-relaxed">
                    {activeDetailCard.reward_rate_summary}
                  </p>
                </div>
              )}

              {/* Cashback Routing Rules for this Card */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" />
                  Cashback Routing Rules ({activeDetailRules.length})
                </h4>

                {activeDetailRules.length > 0 ? (
                  <ul className="space-y-2">
                    {activeDetailRules.map((rule) => {
                      const confirming = confirmDeleteRuleId === rule.id;
                      return (
                        <li
                          key={rule.id}
                          className="rounded-xl bg-[#0D0D0F] border border-emerald-500/20 px-3.5 py-2.5 text-xs text-zinc-200 flex items-start justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                              {rule.title}
                            </span>
                            <p className="mt-0.5 leading-relaxed">{rule.content}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteCardRule(rule)}
                            aria-label={confirming ? "Tap again to confirm delete routing rule" : "Delete routing rule"}
                            className={`min-h-[40px] shrink-0 rounded-lg px-2 flex items-center justify-center gap-1 transition ${
                              confirming
                                ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold text-[11px]"
                                : "min-w-[40px] text-zinc-500 hover:text-rose-400"
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {confirming && <span>Confirm</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-zinc-500">
                    No routing rules saved for {activeDetailCard.card} yet.
                  </p>
                )}

                <form onSubmit={handleAddCardRule} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCardRuleText}
                    onChange={(e) => setNewCardRuleText(e.target.value)}
                    placeholder={`Add routing note for ${activeDetailCard.card}...`}
                    className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] shrink-0 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-3.5 py-2 transition active:scale-95"
                  >
                    + Rule
                  </button>
                </form>
              </div>

              {/* Key Perks */}
              {parseJsonArray(activeDetailCard.key_perks).length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    Key Perks &amp; Milestones
                  </h4>
                  <ul className="space-y-2">
                    {parseJsonArray(activeDetailCard.key_perks).map((perk, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-xs text-zinc-200 flex items-start gap-2.5"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Fine Print Decoded */}
              {parseJsonArray(activeDetailCard.fine_print_decoded).length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    Fine Print Decoded (Caps &amp; Exclusions)
                  </h4>
                  <ul className="space-y-2">
                    {parseJsonArray(activeDetailCard.fine_print_decoded).map((rule, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl bg-amber-500/5 border border-amber-500/20 px-3.5 py-2.5 text-xs text-zinc-300 flex items-start gap-2.5"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeDetailCard.last_fetched_at && (
                <p className="text-[11px] text-zinc-500 text-right font-mono tabular-nums">
                  Intel updated: {new Date(activeDetailCard.last_fetched_at).toLocaleString()}
                </p>
              )}
          </>
        )}
      </BottomSheet>

      {/* ==================== ADD CREDIT CARD MODAL ==================== */}
      <BottomSheet
        open={showAddCardModal}
        onClose={() => setShowAddCardModal(false)}
        onSubmit={handleAddCard}
        maxWidthClass="max-w-md"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
        ariaLabel="Add credit card"
      >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Add Credit Card</h3>
                <button
                  type="button"
                  onClick={() => setShowAddCardModal(false)}
                  aria-label="Close add card modal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[11px] text-zinc-400">Card Name</label>
                  <input
                    required
                    placeholder="e.g. HDFC Millennia"
                    value={newCardName}
                    onChange={(e) => setNewCardName(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Network</label>
                    <div className="mt-1">
                      <FinTrackSelect
                        label="Network"
                        value={newCardNetwork}
                        onChange={setNewCardNetwork}
                        options={[
                          { value: "VISA", label: "VISA" },
                          { value: "Mastercard", label: "Mastercard" },
                          { value: "Amex", label: "Amex" },
                          { value: "RuPay", label: "RuPay" },
                          { value: "Diners", label: "Diners" },
                        ]}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Category / Type</label>
                    <input
                      placeholder="Cashback / Travel"
                      value={newCardType}
                      onChange={(e) => setNewCardType(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Credit Limit (₹)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="1"
                      value={newCardLimit}
                      onChange={(e) => setNewCardLimit(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Current Due (₹)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={newCardDue}
                      onChange={(e) => setNewCardDue(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Statement Day</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={newCardStmtDay}
                      onChange={(e) => setNewCardStmtDay(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Due Day</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={newCardDueDay}
                      onChange={(e) => setNewCardDueDay(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Annual Fee</label>
                    <input
                      placeholder="LTF or ₹1,000"
                      value={newCardAnnualFee}
                      onChange={(e) => setNewCardAnnualFee(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Metallic Finish</label>
                    <div className="mt-1">
                      <FinTrackSelect
                        label="Metallic Finish"
                        value={newCardTheme}
                        onChange={setNewCardTheme}
                        options={CARD_THEME_OPTIONS}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-zinc-400">Reward Rate Summary</label>
                  <input
                    placeholder="e.g. 5% on Amazon, Flipkart & Swiggy"
                    value={newCardSummary}
                    onChange={(e) => setNewCardSummary(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-2.5 text-sm transition"
              >
                Save Card Offline &amp; Queue Sync
              </button>
      </BottomSheet>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
