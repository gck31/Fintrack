import type { CSSProperties } from "react";
import type { TagColorRecord } from "./db";

export const TAG_COLOR_SWATCHES = [
  { name: "Emerald", hex: "#10B981" },
  { name: "Amber", hex: "#FBBF24" },
  { name: "Gold", hex: "#F59E0B" },
  { name: "Orange", hex: "#FB923C" },
  { name: "Rose", hex: "#FB7185" },
  { name: "Sky", hex: "#38BDF8" },
  { name: "Indigo", hex: "#818CF8" },
  { name: "Violet", hex: "#A78BFA" },
  { name: "Cyan", hex: "#22D3EE" },
  { name: "Slate", hex: "#94A3B8" },
] as const;

export const DEFAULT_TAG_COLORS: Record<string, string> = {
  "sbi cashback cc": "#10B981",
  amex: "#38BDF8",
  "hdfc regalia gold": "#F59E0B",
  "swiggy hdfc": "#FB923C",
  "indian upi": "#818CF8",
  "hdfc upi": "#6366F1",
  "indusind upi": "#A78BFA",
  "uni gold x": "#FBBF24",
  "indusind cc": "#FB7185",
  upi: "#818CF8",
  cash: "#94A3B8",
  amazonpay: "#FBBF24",
  payzapp: "#A78BFA",
  mobikwik: "#22D3EE",
};

export function buildTagColorMap(records: TagColorRecord[]): Map<string, TagColorRecord> {
  const map = new Map<string, TagColorRecord>();
  for (const r of records) {
    if (r.is_deleted === 0) {
      map.set(r.tag_name.trim().toLowerCase(), r);
    }
  }
  return map;
}

export function getTagColorHex(
  tagMap: Map<string, TagColorRecord>,
  tagName: string,
  fallback = "#94A3B8"
): string {
  const key = tagName.trim().toLowerCase();
  const found = tagMap.get(key);
  if (found?.color_hex) return found.color_hex;
  if (DEFAULT_TAG_COLORS[key]) return DEFAULT_TAG_COLORS[key];
  if (key.includes("upi")) return DEFAULT_TAG_COLORS.upi;
  return fallback;
}

export function getTagPillStyle(hex: string): CSSProperties {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex : "#94A3B8";
  return {
    backgroundColor: `${clean}1F`,
    borderColor: `${clean}55`,
    color: clean,
  };
}
