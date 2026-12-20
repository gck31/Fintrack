"use client";

import React, { useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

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
  const touchRef = useRef({ startX: 0, startY: 0, startedAtTop: false });

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      startedAtTop: e.currentTarget.scrollTop <= 2,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const st = touchRef.current;
    if (!st.startedAtTop || e.currentTarget.scrollTop > 2) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const deltaY = t.clientY - st.startY;
    const deltaX = Math.abs(t.clientX - st.startX);
    if (deltaY > 65 && deltaY > deltaX * 1.2) {
      if (typeof navigator !== "undefined") {
        navigator.vibrate?.(10);
      }
      onClose();
    }
  };

  if (!mounted) return null;

  const sharedPanelClass = `w-full ${maxWidthClass} max-h-[85dvh] overflow-y-auto overscroll-contain pb-[calc(1.5rem+env(safe-area-inset-bottom))] ${panelClassName}`;
  const dragHandle = (
    <div
      className="mx-auto h-1 w-10 rounded-full bg-white/20 sm:hidden shrink-0"
      aria-hidden="true"
    />
  );

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="bottom-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className={`fixed inset-0 z-[70] ${backdropClassName} flex items-end sm:items-center justify-center p-0 sm:p-4`}
        >
          {onSubmit ? (
            <motion.form
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              aria-labelledby={ariaLabelledBy}
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={onSubmit}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className={sharedPanelClass}
            >
              {dragHandle}
              {children}
            </motion.form>
          ) : (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              aria-labelledby={ariaLabelledBy}
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className={sharedPanelClass}
            >
              {dragHandle}
              {children}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
