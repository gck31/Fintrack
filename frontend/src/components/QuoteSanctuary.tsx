"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { ArrowRight, Check, Copy } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type { FinanceQuote } from "@/lib/financeQuotesBank";

interface QuoteSanctuaryProps {
  open: boolean;
  quote: FinanceQuote | null;
  onDismiss: () => void;
}

const SWIPE_OFFSET_THRESHOLD_PX = 72;
const SWIPE_VELOCITY_THRESHOLD = 350;

function fallbackCopyText(text: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function QuoteSanctuary({
  open,
  quote,
  onDismiss,
}: QuoteSanctuaryProps) {
  const prefersReducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const dismissingRef = useRef(false);
  const x = useMotionValue(0);
  const dragOpacity = useTransform(x, [-260, 0, 260], [0.42, 1, 0.42]);
  const dragScale = useTransform(x, [-260, 0, 260], [0.97, 1, 0.97]);

  const handleDismiss = useCallback(
    (direction: -1 | 0 | 1 = 0) => {
      if (dismissingRef.current) return;
      dismissingRef.current = true;
      if (direction !== 0) {
        navigator.vibrate?.(10);
      }

      if (prefersReducedMotion || direction === 0) {
        onDismiss();
        return;
      }

      const travel =
        (typeof window !== "undefined" ? window.innerWidth : 420) * direction;
      animate(x, travel, {
        type: "spring",
        stiffness: 340,
        damping: 32,
        mass: 0.85,
        onComplete: () => {
          onDismiss();
        },
      });
    },
    [onDismiss, prefersReducedMotion, x]
  );

  const backDismiss = useCallback(() => {
    handleDismiss(0);
  }, [handleDismiss]);

  useBackLayer(open, backDismiss, "artha-quote-sanctuary", 50);

  useEffect(() => {
    if (open) {
      dismissingRef.current = false;
      x.set(0);
      setCopied(false);
    }
  }, [open, quote?.id, x]);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        backDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, backDismiss]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (prefersReducedMotion) return;
    const absOffset = Math.abs(info.offset.x);
    const absVel = Math.abs(info.velocity.x);
    if (
      absOffset > SWIPE_OFFSET_THRESHOLD_PX ||
      absVel > SWIPE_VELOCITY_THRESHOLD
    ) {
      const dir: -1 | 1 =
        (info.offset.x !== 0 ? info.offset.x : info.velocity.x) >= 0 ? 1 : -1;
      handleDismiss(dir);
    } else {
      animate(x, 0, {
        type: "spring",
        stiffness: 420,
        damping: 32,
      });
    }
  };

  const handleCopy = async () => {
    if (!quote) return;
    const formatted = `"${quote.text}" — ${quote.author}`;
    let ok = false;
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(formatted);
        ok = true;
      } else {
        ok = fallbackCopyText(formatted);
      }
    } catch {
      ok = fallbackCopyText(formatted);
    }
    if (!ok) return;
    navigator.vibrate?.(10);
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1800);
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && quote && (
        <motion.div
          key="artha-quote-sanctuary-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Artha Money Wisdom quote sanctuary"
          data-no-tab-swipe="true"
          data-quote-sanctuary="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 0.28 }}
          className="quote-sanctuary-canvas fixed inset-0 z-[80] flex flex-col justify-between overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] select-none"
        >
          {/* Ambient radial aura */}
          <div
            aria-hidden="true"
            className="quote-sanctuary-aura pointer-events-none absolute inset-0"
          />

          {/* Top eyebrow + topic pill */}
          <div className="relative z-10 flex items-center justify-between gap-3 px-6 pt-6 sm:px-10 sm:pt-8">
            <span className="quote-sanctuary-eyebrow text-[11px] font-medium uppercase tracking-[0.22em]">
              ARTHA · MONEY WISDOM
            </span>
            <span className="quote-sanctuary-topic shrink-0 rounded-full px-3 py-1 text-[11px] font-medium tracking-[0.08em]">
              {quote.topic}
            </span>
          </div>

          {/* Draggable central editorial quote stage */}
          <motion.div
            drag={prefersReducedMotion ? false : "x"}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.85}
            onDragEnd={handleDragEnd}
            style={
              prefersReducedMotion
                ? undefined
                : { x, opacity: dragOpacity, scale: dragScale }
            }
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }
            }
            animate={
              prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
            }
            exit={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.14 : 0.36,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 flex flex-1 flex-col items-center justify-center px-7 py-10 text-center sm:px-12 touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <blockquote className="mx-auto max-w-[34rem] space-y-7">
              <p className="quote-sanctuary-text font-serif text-[1.6rem] leading-[1.48] tracking-[-0.01em] sm:text-[2.1rem] sm:leading-[1.42]">
                “{quote.text}”
              </p>
              <div
                aria-hidden="true"
                className="quote-sanctuary-divider mx-auto h-px w-12"
              />
              <footer>
                <cite className="quote-sanctuary-author block not-italic text-xs font-medium uppercase tracking-[0.2em]">
                  {quote.author}
                </cite>
              </footer>
            </blockquote>
          </motion.div>

          {/* Quiet bottom controls (>= 44px tap targets) */}
          <div className="relative z-10 flex items-center justify-between gap-3 px-6 pb-6 sm:px-10 sm:pb-8">
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? "Quote copied" : "Copy quote"}
              className="quote-sanctuary-action cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-medium tracking-[0.04em] transition active:scale-[0.97]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleDismiss(1)}
              className="quote-sanctuary-enter cursor-pointer inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-xs font-semibold tracking-[0.05em] transition active:scale-[0.97]"
            >
              <span>Swipe to enter</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
