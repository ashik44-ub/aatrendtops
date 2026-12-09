"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getShopMeta, type ShopMeta } from "@/lib/shopMeta";
import { useShopTransition } from "@/components/ShopTransition";

/**
 * Sale banner above the shop grid. Shows only when the URL carries a live
 * sale (?sale=summer|flash|black-friday) — the live sales are fetched once
 * from /api/shop/facets and kept, so the banner never disappears and
 * reappears while the user filters; its visibility follows the URL
 * instantly.
 */
export default function ShopSaleBanner() {
  const { navigate } = useShopTransition();
  const sp = useSearchParams();
  const sale = sp.get("sale") ?? "";
  const [liveSales, setLiveSales] = useState<ShopMeta["liveSales"] | null>(null);

  useEffect(() => {
    getShopMeta().then((m) => {
      if (m) setLiveSales(m.liveSales);
    });
  }, []);

  const info = liveSales?.find((s) => s.key === sale) ?? null;
  if (!info) return null;

  return (
    <div
      className={`mt-4 rounded-2xl p-5 text-white shadow-sm ${
        info.key === "black-friday"
          ? "bg-gradient-to-r from-zinc-900 via-zinc-800 to-zinc-900"
          : info.key === "flash"
            ? "bg-gradient-to-r from-orange-500 via-red-500 to-rose-500"
            : "bg-gradient-to-r from-amber-400 via-yellow-400 to-teal-500"
      }`}
    >
      <p className="text-sm font-black uppercase tracking-widest">
        {info.key === "black-friday" ? "🖤" : info.key === "flash" ? "⚡" : "☀️"} {info.title}
      </p>
      <p className="mt-1 text-xl font-black">{info.discountText}</p>
      <Link
        href="/shop"
        scroll={false}
        onClick={(e) => {
          e.preventDefault();
          navigate("/shop");
        }}
        className="mt-2 inline-block text-xs font-bold text-white/90 underline"
      >
        ← View all products
      </Link>
    </div>
  );
}
