"use client";

import { useEffect, useRef } from "react";

interface BackLayerEntry {
  token: symbol;
  id?: string;
  priority: number;
  onClose: () => void;
}

const backStack: BackLayerEntry[] = [];

/**
 * Push a close handler onto the global LIFO back-stack.
 * Entries with higher `priority` always pop before lower-priority entries;
 * entries with the same `priority` pop strictly LIFO (last pushed, first popped).
 * Returns an idempotent unregister function.
 */
export function pushBackLayer(
  onClose: () => void,
  id?: string,
  priority = 0
): () => void {
  const token = Symbol(id ?? "back-layer");
  backStack.push({ token, id, priority, onClose });

  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    const idx = backStack.findIndex((entry) => entry.token === token);
    if (idx !== -1) {
      backStack.splice(idx, 1);
    }
  };
}

/**
 * Pop and invoke the topmost active back-layer.
 * Removes the entry before calling `onClose` so exceptions cannot corrupt the stack.
 */
export function popTopBackLayer(): boolean {
  if (backStack.length === 0) return false;

  let bestIdx = 0;
  let bestPriority = backStack[0].priority;
  for (let i = 1; i < backStack.length; i += 1) {
    if (backStack[i].priority >= bestPriority) {
      bestPriority = backStack[i].priority;
      bestIdx = i;
    }
  }

  const [entry] = backStack.splice(bestIdx, 1);
  entry.onClose();
  return true;
}

export function hasActiveBackLayer(): boolean {
  return backStack.length > 0;
}

export function getBackLayerCount(): number {
  return backStack.length;
}

export function peekBackLayerId(): string | undefined {
  if (backStack.length === 0) return undefined;
  let best = backStack[0];
  for (let i = 1; i < backStack.length; i += 1) {
    if (backStack[i].priority >= best.priority) {
      best = backStack[i];
    }
  }
  return best.id;
}

export function clearBackStack(): void {
  backStack.length = 0;
}

/**
 * Registers an active overlay, sheet, popover, or mobile stage on the global back-stack.
 * Keeps `onClose` fresh via ref inside an effect so re-renders never jump stack order.
 * Change `id` only when a multi-step stage transitions and should re-arm on the stack.
 */
export function useBackLayer(
  active: boolean,
  onClose: () => void,
  id?: string,
  priority = 0
): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!active) return;
    return pushBackLayer(() => onCloseRef.current(), id, priority);
  }, [active, id, priority]);
}
