"use client";

import React, { useMemo } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Palette, X } from "lucide-react";
import {
  saveTagColorLocal,
  type ExpenseRecord,
  type PaymentModeRecord,
  type TagColorRecord,
} from "@/lib/db";
import {
  TAG_COLOR_SWATCHES,
  buildTagColorMap,
  getTagColorHex,
  getTagPillStyle,
} from "@/lib/colors";
import { syncWithServer } from "@/lib/sync";

interface TagColorModalProps {
  open: boolean;
  onClose: () => void;
  paymentModes: PaymentModeRecord[];
  expenses: ExpenseRecord[];
  tagColors: TagColorRecord[];
  onUpdated: () => Promise<void>;
}

interface TagDescriptor {
  tagName: string;
  tagType: "mode" | "remark";
}

export function TagColorModal({
  open,
  onClose,
  paymentModes,
  expenses,
  tagColors,
  onUpdated,
}: TagColorModalProps) {
  const tagMap = useMemo(() => buildTagColorMap(tagColors), [tagColors]);

  const { modeTags, remarkTags } = useMemo(() => {
    const modeSeen = new Map<string, TagDescriptor>();
    for (const pm of paymentModes) {
      const name = pm.name.trim();
      if (name && !modeSeen.has(name.toLowerCase())) {
        modeSeen.set(name.toLowerCase(), { tagName: name, tagType: "mode" });
      }
    }
    for (const exp of expenses) {
      const name = exp.mode.trim();
      if (name && !modeSeen.has(name.toLowerCase())) {
        modeSeen.set(name.toLowerCase(), { tagName: name, tagType: "mode" });
      }
    }
    if (!modeSeen.has("upi")) {
      modeSeen.set("upi", { tagName: "UPI", tagType: "mode" });
    }

    const remarkSeen = new Map<string, TagDescriptor>();
    for (const exp of expenses) {
      const rem = exp.remarks.trim();
      if (rem && !remarkSeen.has(rem.toLowerCase())) {
        remarkSeen.set(rem.toLowerCase(), { tagName: rem, tagType: "remark" });
      }
    }
    for (const tc of tagColors) {
      const name = tc.tag_name.trim();
      if (!name) continue;
      if (tc.tag_type === "remark" && !remarkSeen.has(name.toLowerCase())) {
        remarkSeen.set(name.toLowerCase(), { tagName: name, tagType: "remark" });
      }
    }

    return {
      modeTags: Array.from(modeSeen.values()),
      remarkTags: Array.from(remarkSeen.values()),
    };
  }, [paymentModes, expenses, tagColors]);

  const handleSelectColor = async (tag: TagDescriptor, hex: string) => {
    const existing = tagMap.get(tag.tagName.toLowerCase());
    await saveTagColorLocal(tag.tagName, tag.tagType, hex, existing);
    await onUpdated();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
  };

  const renderGroup = (title: string, items: TagDescriptor[]) => (
    <div className="space-y-2.5">
      <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">{title}</h4>
      <div className="space-y-2">
        {items.map((tag) => {
          const currentHex = getTagColorHex(tagMap, tag.tagName);
          const pillStyle = getTagPillStyle(currentHex);

          return (
            <div
              key={`${tag.tagType}-${tag.tagName}`}
              className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  style={pillStyle}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold truncate"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentHex }}
                  />
                  {tag.tagName}
                </span>
                <span className="text-[10px] font-mono text-zinc-500 uppercase">
                  {currentHex}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {TAG_COLOR_SWATCHES.map((sw) => {
                  const selected = currentHex.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.name}
                      onClick={() => handleSelectColor(tag, sw.hex)}
                      style={{ backgroundColor: sw.hex }}
                      className={`h-6 w-6 rounded-full flex items-center justify-center transition ${
                        selected
                          ? "ring-2 ring-white ring-offset-2 ring-offset-[#0D0D0F] scale-110"
                          : "opacity-80 hover:opacity-100 hover:scale-105"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3 text-black stroke-[3]" />}
                    </button>
                  );
                })}

                <label
                  title="Pick custom hex color"
                  className="relative h-6 w-6 rounded-full border border-white/25 bg-gradient-to-tr from-emerald-400 via-amber-400 to-rose-400 cursor-pointer overflow-hidden flex items-center justify-center ml-0.5"
                >
                  <input
                    type="color"
                    value={currentHex}
                    onChange={(e) => handleSelectColor(tag, e.target.value.toUpperCase())}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    aria-label={`Custom color for ${tag.tagName}`}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85dvh] overflow-y-auto overscroll-contain obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <Palette className="h-4 w-4 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Customize Tag Colors</h3>
                  <p className="text-xs text-zinc-400">
                    Changes save offline immediately and sync to SQLite over Wi-Fi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close tag colors"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {renderGroup("Payment Modes", modeTags)}
            {remarkTags.length > 0 && renderGroup("Wallets & Remarks", remarkTags)}

            <div className="flex justify-end pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
