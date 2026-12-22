"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { usePrefersReducedMotion } from "./OdometerNumber";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const MOBILE_SHEET_QUERY = "(max-width: 639px)";
const DRAG_ENGAGE_PX = 6;
const DIRECTION_BIAS = 1.2;
const DISMISS_MAX_PX = 110;
const DISMISS_RATIO = 0.25;
const FLICK_MIN_PX = 36;
const FLICK_VELOCITY_PX_MS = 0.55;
const REDUCED_FALLBACK_PX = 65;
const VELOCITY_WINDOW_MS = 120;
const EXIT_DURATION_MS = 180;
const SNAP_BACK_MS = 240;
const ENTRANCE_DURATION_S = 0.22;
const SHEET_EASE_CSS = "cubic-bezier(0.22, 1, 0.36, 1)";
const SHEET_EASE_ARRAY = [0.22, 1, 0.36, 1] as const;
const BACKDROP_FADE_MIN_PX = 220;

interface DragSample {
  y: number;
  t: number;
}

interface DragState {
  active: boolean;
  mode: "pending" | "drag" | "scroll";
  startX: number;
  startY: number;
  startedOnHandle: boolean;
  startedScrolled: boolean;
  lastDy: number;
  panelHeight: number;
  samples: DragSample[];
}

function isMobileSheetViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(MOBILE_SHEET_QUERY).matches;
}

function hasScrolledAncestor(
  target: EventTarget | null,
  boundary: HTMLElement
): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== boundary) {
    if (node instanceof HTMLElement) {
      const overflowY = window.getComputedStyle(node).overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
        node.scrollHeight > node.clientHeight + 1 &&
        node.scrollTop > 2
      ) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return boundary.scrollTop > 2;
}

function computeReleaseVelocity(samples: DragSample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = last.t - first.t;
  if (dt <= 0) return 0;
  return (last.y - first.y) / dt;
}

function triggerDismissHaptic(): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(10);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  backdropClassName?: string;
  panelClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
}

export function BottomSheet({
  open,
  onClose,
  children,
  maxWidthClass = "max-w-md",
  backdropClassName = "bg-black/75 backdrop-blur-sm",
  panelClassName = "obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4",
  ariaLabel,
  ariaLabelledBy,
  onSubmit,
}: BottomSheetProps) {
  const mounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  const reducedMotion = usePrefersReducedMotion();

  const onCloseRef = useRef(onClose);
  const reducedMotionRef = useRef(reducedMotion);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const dragShellRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const handlePillRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStateRef = useRef<DragState>({
    active: false,
    mode: "pending",
    startX: 0,
    startY: 0,
    startedOnHandle: false,
    startedScrolled: false,
    lastDy: 0,
    panelHeight: 0,
    samples: [],
  });

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    if (!mounted || !open) {
      if (dismissTimerRef.current !== null) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      if (snapTimerRef.current !== null) {
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      closingRef.current = false;
      handlePillRef.current?.removeAttribute("data-dragging");
      if (dragShellRef.current) {
        dragShellRef.current.style.transition = "";
        dragShellRef.current.style.transform = "";
      }
      if (backdropRef.current) {
        backdropRef.current.style.transition = "";
        backdropRef.current.style.opacity = "";
      }
      return;
    }

    const panel = panelRef.current;
    if (!panel) return;

    closingRef.current = false;
    if (dragShellRef.current) {
      dragShellRef.current.style.transition = "";
      dragShellRef.current.style.transform = "";
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = "";
      backdropRef.current.style.opacity = "";
    }

    const clearTimers = () => {
      if (dismissTimerRef.current !== null) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      if (snapTimerRef.current !== null) {
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
    };

    const resetVisualStyles = () => {
      const dragShell = dragShellRef.current;
      const backdrop = backdropRef.current;
      if (dragShell) {
        dragShell.style.transition = "";
        dragShell.style.transform = "";
      }
      if (backdrop) {
        backdrop.style.transition = "";
        backdrop.style.opacity = "";
      }
    };

    const snapBack = () => {
      const dragShell = dragShellRef.current;
      const backdrop = backdropRef.current;
      if (!dragShell) return;
      if (snapTimerRef.current !== null) {
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      dragShell.style.transition = `transform ${SNAP_BACK_MS}ms ${SHEET_EASE_CSS}`;
      dragShell.style.transform = "translate3d(0, 0, 0)";
      if (backdrop) {
        backdrop.style.transition = `opacity ${SNAP_BACK_MS}ms ${SHEET_EASE_CSS}`;
        backdrop.style.opacity = "1";
      }
      snapTimerRef.current = setTimeout(() => {
        snapTimerRef.current = null;
        resetVisualStyles();
      }, SNAP_BACK_MS);
    };

    const resetGesture = () => {
      const st = dragStateRef.current;
      st.active = false;
      st.mode = "pending";
      st.startedOnHandle = false;
      st.startedScrolled = false;
      st.lastDy = 0;
      st.samples = [];
      handlePillRef.current?.removeAttribute("data-dragging");
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (closingRef.current || e.touches.length !== 1 || !isMobileSheetViewport()) {
        return;
      }
      const targetEl = e.target instanceof Element ? e.target : null;
      const startedOnHandle = Boolean(targetEl?.closest('[data-sheet-handle="true"]'));
      const blockedTarget =
        !startedOnHandle &&
        Boolean(targetEl?.closest('input[type="range"], [data-scroll-x="true"]'));
      if (blockedTarget) {
        resetGesture();
        return;
      }

      if (snapTimerRef.current !== null) {
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }

      const touch = e.touches[0];
      const now = e.timeStamp || performance.now();
      const startedScrolled = !startedOnHandle && hasScrolledAncestor(e.target, panel);
      const panelHeight = panel.getBoundingClientRect().height || 320;

      dragStateRef.current = {
        active: true,
        mode: startedScrolled ? "scroll" : "pending",
        startX: touch.clientX,
        startY: touch.clientY,
        startedOnHandle,
        startedScrolled,
        lastDy: 0,
        panelHeight,
        samples: [{ y: touch.clientY, t: now }],
      };

      if (startedOnHandle && !reducedMotionRef.current) {
        handlePillRef.current?.setAttribute("data-dragging", "true");
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const st = dragStateRef.current;
      if (!st.active || closingRef.current || e.touches.length !== 1) return;
      if (st.mode === "scroll") return;

      const touch = e.touches[0];
      const rawDy = touch.clientY - st.startY;
      const dx = touch.clientX - st.startX;
      const dy = Math.max(0, rawDy);

      if (st.mode === "pending") {
        if (!st.startedOnHandle) {
          if (st.startedScrolled || hasScrolledAncestor(e.target, panel)) {
            st.mode = "scroll";
            return;
          }
          if (
            rawDy < -DRAG_ENGAGE_PX ||
            (Math.abs(dx) > DRAG_ENGAGE_PX &&
              Math.abs(dx) * DIRECTION_BIAS >= Math.abs(rawDy))
          ) {
            st.mode = "scroll";
            return;
          }
          if (
            rawDy > DRAG_ENGAGE_PX &&
            Math.abs(rawDy) > Math.abs(dx) * DIRECTION_BIAS
          ) {
            st.mode = "drag";
          } else {
            return;
          }
        } else if (rawDy >= 2) {
          st.mode = "drag";
        } else {
          return;
        }
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const now = e.timeStamp || performance.now();
      st.samples.push({ y: touch.clientY, t: now });
      const cutoff = now - (VELOCITY_WINDOW_MS + 40);
      while (st.samples.length > 2 && st.samples[0].t < cutoff) {
        st.samples.shift();
      }
      st.lastDy = dy;

      if (reducedMotionRef.current) return;

      const dragShell = dragShellRef.current;
      const backdrop = backdropRef.current;
      if (dragShell) {
        dragShell.style.transition = "none";
        dragShell.style.transform = `translate3d(0, ${dy}px, 0)`;
      }
      if (backdrop) {
        const fadeRange = Math.max(st.panelHeight * 0.85, BACKDROP_FADE_MIN_PX);
        const opacity = Math.max(0, Math.min(1, 1 - dy / fadeRange));
        backdrop.style.transition = "none";
        backdrop.style.opacity = String(opacity);
      }
      handlePillRef.current?.setAttribute("data-dragging", "true");
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const st = dragStateRef.current;
      if (!st.active || closingRef.current) return;

      const wasDragging = st.mode === "drag";
      const startedOnHandle = st.startedOnHandle;
      const panelHeight = st.panelHeight || panel.getBoundingClientRect().height || 320;
      const samples = st.samples.slice();
      const changed = e.changedTouches[0];
      const now = e.timeStamp || performance.now();
      const dy = changed
        ? Math.max(0, changed.clientY - st.startY)
        : st.lastDy;
      if (changed) {
        samples.push({ y: changed.clientY, t: now });
      }

      resetGesture();

      if (!wasDragging && !startedOnHandle) {
        return;
      }

      const vy = computeReleaseVelocity(samples, now);
      const distanceThreshold = Math.min(DISMISS_MAX_PX, panelHeight * DISMISS_RATIO);
      const shouldDismiss = reducedMotionRef.current
        ? dy > REDUCED_FALLBACK_PX
        : dy > distanceThreshold || (dy > FLICK_MIN_PX && vy > FLICK_VELOCITY_PX_MS);

      if (shouldDismiss) {
        closingRef.current = true;
        triggerDismissHaptic();
        if (reducedMotionRef.current) {
          resetVisualStyles();
          onCloseRef.current();
          return;
        }
        const dragShell = dragShellRef.current;
        const backdrop = backdropRef.current;
        if (dragShell) {
          dragShell.style.transition = `transform ${EXIT_DURATION_MS}ms ${SHEET_EASE_CSS}`;
          dragShell.style.transform = "translate3d(0, 100%, 0)";
        }
        if (backdrop) {
          backdrop.style.transition = `opacity ${EXIT_DURATION_MS}ms ${SHEET_EASE_CSS}`;
          backdrop.style.opacity = "0";
        }
        dismissTimerRef.current = setTimeout(() => {
          dismissTimerRef.current = null;
          onCloseRef.current();
        }, EXIT_DURATION_MS);
        return;
      }

      if (!reducedMotionRef.current && (wasDragging || dy > 0)) {
        snapBack();
      }
    };

    const handleTouchCancel = () => {
      const st = dragStateRef.current;
      const shouldSnap =
        st.active && st.mode === "drag" && !closingRef.current && !reducedMotionRef.current;
      resetGesture();
      if (shouldSnap) {
        snapBack();
      }
    };

    panel.addEventListener("touchstart", handleTouchStart, { passive: true });
    panel.addEventListener("touchmove", handleTouchMove, { passive: false });
    panel.addEventListener("touchend", handleTouchEnd, { passive: true });
    panel.addEventListener("touchcancel", handleTouchCancel, { passive: true });

    return () => {
      panel.removeEventListener("touchstart", handleTouchStart);
      panel.removeEventListener("touchmove", handleTouchMove);
      panel.removeEventListener("touchend", handleTouchEnd);
      panel.removeEventListener("touchcancel", handleTouchCancel);
      clearTimers();
      resetGesture();
    };
  }, [open, mounted]);

  if (!mounted) return null;

  const handleBackdropClick = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    onClose();
  };

  const setPanelNode = (node: HTMLElement | null) => {
    panelRef.current = node;
  };

  const sharedPanelClass = `w-full ${maxWidthClass} max-h-[85dvh] overflow-y-auto overscroll-contain pb-[calc(1.5rem+env(safe-area-inset-bottom))] ${panelClassName}`;
  const dragHandle = (
    <div
      data-sheet-handle="true"
      className="mx-auto -mt-2 flex w-24 items-center justify-center py-2.5 sm:hidden shrink-0 touch-none cursor-grab active:cursor-grabbing"
      aria-hidden="true"
    >
      <div
        ref={handlePillRef}
        className="h-1 w-10 rounded-full bg-zinc-500/45 transition-[width,background-color] duration-150 ease-out data-[dragging=true]:w-14 data-[dragging=true]:bg-emerald-400/80"
      />
    </div>
  );

  const panelMotionProps = reducedMotion
    ? {
        initial: false as const,
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { y: 36, opacity: 0 },
        animate: { y: 0, opacity: 1 },
        exit: { y: 36, opacity: 0 },
        transition: { duration: ENTRANCE_DURATION_S, ease: SHEET_EASE_ARRAY },
      };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="bottom-sheet-root"
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.2, ease: SHEET_EASE_ARRAY }}
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            ref={backdropRef}
            aria-hidden="true"
            onClick={handleBackdropClick}
            className={`absolute inset-0 ${backdropClassName}`}
          />
          <div
            ref={dragShellRef}
            className={`relative z-10 w-full ${maxWidthClass} flex flex-col justify-end sm:justify-center`}
            style={{ willChange: "transform" }}
          >
            {onSubmit ? (
              <motion.form
                ref={setPanelNode}
                role="dialog"
                aria-modal="true"
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                {...panelMotionProps}
                onClick={(e) => e.stopPropagation()}
                onSubmit={onSubmit}
                className={sharedPanelClass}
              >
                {dragHandle}
                {children}
              </motion.form>
            ) : (
              <motion.div
                ref={setPanelNode}
                role="dialog"
                aria-modal="true"
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                {...panelMotionProps}
                onClick={(e) => e.stopPropagation()}
                className={sharedPanelClass}
              >
                {dragHandle}
                {children}
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
