"use client";

import { useCallback, useEffect, useState } from "react";

export type FavoriteId =
  | "monthly-expenses"
  | "wallet-cards"
  | "wallet-vault"
  | "wallet-subscriptions"
  | "strategy-ledger"
  | "daily-ledger"
  | "goals"
  | "emi"
  | "sip"
  | "swp"
  | "prepay-vs-invest"
  | "real-value";

export interface FavoriteCatalogItem {
  id: FavoriteId;
  label: string;
  subtitle: string;
  href: string;
  group: "Core" | "Wallet" | "Tools";
}

export const FAVORITES_STORAGE_KEY = "fintrack_favorites_v1";
const FAVORITES_EVENT = "fintrack:favorites-changed";

export const DEFAULT_FAVORITES: FavoriteId[] = [
  "strategy-ledger",
  "daily-ledger",
  "monthly-expenses",
  "wallet-cards",
];

export const FAVORITE_CATALOG: FavoriteCatalogItem[] = [
  {
    id: "strategy-ledger",
    label: "Strategy Ledger",
    subtitle: "Holdings, EOD trades & Auto-CMP",
    href: "/tools?tool=strategy-ledger",
    group: "Tools",
  },
  {
    id: "daily-ledger",
    label: "Daily Ledger",
    subtitle: "Calendar daily spend notebook",
    href: "/tools?tool=daily-ledger",
    group: "Tools",
  },
  {
    id: "monthly-expenses",
    label: "Monthly Expense Tool",
    subtitle: "Recurring bills & monthly settle",
    href: "/expenses",
    group: "Core",
  },
  {
    id: "wallet-cards",
    label: "Credit Cards Vault",
    subtitle: "Royal vault, limits & statement dues",
    href: "/cards",
    group: "Wallet",
  },
  {
    id: "wallet-vault",
    label: "Vouchers & Cash",
    subtitle: "Unused shopping & gift balances",
    href: "/cards?tab=vault",
    group: "Wallet",
  },
  {
    id: "wallet-subscriptions",
    label: "Subscriptions",
    subtitle: "Normalized ₹ / mo recurring burn",
    href: "/cards?tab=subscriptions",
    group: "Wallet",
  },
  {
    id: "goals",
    label: "Goal Profiles",
    subtitle: "Multi-goal SIPs & yearly check-ins",
    href: "/tools?tool=goals",
    group: "Tools",
  },
  {
    id: "emi",
    label: "EMI & Loans",
    subtitle: "EMI, prepayments & loan profiles",
    href: "/tools?tool=emi",
    group: "Tools",
  },
  {
    id: "sip",
    label: "SIP & Wealth",
    subtitle: "Monthly SIP, step-up & lumpsum",
    href: "/tools?tool=sip",
    group: "Tools",
  },
  {
    id: "swp",
    label: "SWP",
    subtitle: "Withdrawal runway & corpus",
    href: "/tools?tool=swp",
    group: "Tools",
  },
  {
    id: "prepay-vs-invest",
    label: "Prepay vs Invest",
    subtitle: "Debt savings vs SIP returns",
    href: "/tools?tool=prepay-vs-invest",
    group: "Tools",
  },
  {
    id: "real-value",
    label: "Real Value",
    subtitle: "Inflation & purchasing power",
    href: "/tools?tool=real-value",
    group: "Tools",
  },
];

const VALID_FAVORITE_IDS = new Set<string>(FAVORITE_CATALOG.map((item) => item.id));

function normalizeFavorites(raw: unknown): FavoriteId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_FAVORITES];
  const seen = new Set<FavoriteId>();
  const valid: FavoriteId[] = [];
  for (const item of raw) {
    if (typeof item === "string" && VALID_FAVORITE_IDS.has(item)) {
      const id = item as FavoriteId;
      if (!seen.has(id)) {
        seen.add(id);
        valid.push(id);
      }
    }
  }
  return valid;
}

export function getFavorites(): FavoriteId[] {
  if (typeof window === "undefined") return [...DEFAULT_FAVORITES];
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(DEFAULT_FAVORITES));
      return [...DEFAULT_FAVORITES];
    }
    return normalizeFavorites(JSON.parse(raw));
  } catch {
    return [...DEFAULT_FAVORITES];
  }
}

export function saveFavorites(ids: FavoriteId[]): FavoriteId[] {
  const normalized = normalizeFavorites(ids);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: normalized }));
    } catch {
      // Ignore quota errors
    }
  }
  return normalized;
}

export function toggleFavoriteId(id: FavoriteId): FavoriteId[] {
  const current = getFavorites();
  const next = current.includes(id)
    ? current.filter((item) => item !== id)
    : [...current, id];
  return saveFavorites(next);
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<FavoriteId[]>(DEFAULT_FAVORITES);

  useEffect(() => {
    setFavorites(getFavorites());
    const onChanged = () => setFavorites(getFavorites());
    window.addEventListener(FAVORITES_EVENT, onChanged);
    window.addEventListener("storage", onChanged);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, onChanged);
      window.removeEventListener("storage", onChanged);
    };
  }, []);

  const toggle = useCallback((id: FavoriteId) => {
    const next = toggleFavoriteId(id);
    setFavorites(next);
  }, []);

  const isStarred = useCallback(
    (id: FavoriteId) => favorites.includes(id),
    [favorites]
  );

  return { favorites, toggle, isStarred };
}
