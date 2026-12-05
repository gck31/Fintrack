"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function ModesRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/cards?tab=vault");
  }, [router]);

  return (
    <div className="obsidian-card rounded-2xl p-6 text-center space-y-2 text-xs text-zinc-400">
      <p>Redirecting to Wallet (Vouchers &amp; Cash)...</p>
      <Link href="/cards?tab=vault" className="text-emerald-400 font-semibold underline">
        Open Vouchers &amp; Cash
      </Link>
    </div>
  );
}
