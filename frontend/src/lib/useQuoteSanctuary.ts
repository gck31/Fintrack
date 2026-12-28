"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FINANCE_QUOTES_BANK, type FinanceQuote } from "./financeQuotesBank";
import {
  ARTHA_PREVIEW_QUOTE_EVENT,
  getLastActiveAtMs,
  getSeenQuoteIds,
  getStoredQuoteCadence,
  pickNextQuote,
  setLastActiveAtMs,
  setSeenQuoteIds,
  shouldShowQuoteSanctuary,
} from "./quoteSanctuary";

export interface UseQuoteSanctuaryResult {
  open: boolean;
  quote: FinanceQuote | null;
  dismiss: () => void;
}

/**
 * Client-safe lifecycle hook for Artha's Finance Quote Sanctuary.
 * All localStorage reads and initial open evaluation are gated inside useEffect
 * for Next.js SSR & static export hydration safety.
 */
export function useQuoteSanctuary(): UseQuoteSanctuaryResult {
  const [open, setOpen] = useState(false);
  const [quote, setQuote] = useState<FinanceQuote | null>(null);
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const openFreshQuote = useCallback(() => {
    const seen = getSeenQuoteIds();
    const { quote: nextQuote, nextSeenIds } = pickNextQuote(
      FINANCE_QUOTES_BANK,
      seen
    );
    setSeenQuoteIds(nextSeenIds);
    setQuote(nextQuote);
    setOpen(true);
    openRef.current = true;
  }, []);

  const dismiss = useCallback(() => {
    setOpen(false);
    openRef.current = false;
    setLastActiveAtMs(Date.now());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const nowMs = Date.now();
    const cadence = getStoredQuoteCadence();
    const lastActiveAtMs = getLastActiveAtMs();

    if (
      shouldShowQuoteSanctuary({
        cadence,
        isColdStart: true,
        lastActiveAtMs,
        nowMs,
      })
    ) {
      openFreshQuote();
    } else {
      setLastActiveAtMs(nowMs);
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setLastActiveAtMs(Date.now());
        return;
      }
      if (document.visibilityState === "visible" && !openRef.current) {
        const activeCadence = getStoredQuoteCadence();
        const prevActive = getLastActiveAtMs();
        const currentNow = Date.now();
        if (
          shouldShowQuoteSanctuary({
            cadence: activeCadence,
            isColdStart: false,
            lastActiveAtMs: prevActive,
            nowMs: currentNow,
          })
        ) {
          openFreshQuote();
        }
      }
    };

    const handlePageHide = () => {
      setLastActiveAtMs(Date.now());
    };

    const handlePreview = () => {
      openFreshQuote();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener(ARTHA_PREVIEW_QUOTE_EVENT, handlePreview);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener(ARTHA_PREVIEW_QUOTE_EVENT, handlePreview);
    };
  }, [openFreshQuote]);

  return { open, quote, dismiss };
}
