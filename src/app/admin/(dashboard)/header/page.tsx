"use client";

import { useEffect, useState } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";

const input = "w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-orange-500";

const PAGE_PRESETS = [
  { label: "Home", href: "/" },
  { label: "Shop (All Products)", href: "/shop" },
  { label: "New Arrivals", href: "/shop?sort=newest" },
  { label: "Best Sellers", href: "/shop?sort=popular" },
  { label: "Categories", href: "/#categories" },
  { label: "About Us", href: "/about" },
  { label: "Contact Us", href: "/contact" },
  { label: "Terms & Conditions", href: "/terms" },
  { label: "Blog", href: "/blog" },
  { label: "Track My Order", href: "/orders" },
  { label: "Wishlist", href: "/wishlist" },
  { label: "Cart", href: "/cart" },
  { label: "Compare", href: "/compare" },
  { label: "Sign In", href: "/login" },
  { label: "Create Account", href: "/register" },
  { label: "Dashboard", href: "/account" },
  { label: "My Orders", href: "/account/orders" },
  { label: "Custom link…", href: "custom" },
];

const DEFAULT_LINKS = [
  { label: "Home", href: "/" },
  { label: "Shop", href: "/shop" },
  { label: "New Arrivals", href: "/shop?sort=newest" },
  { label: "Best Sellers", href: "/shop?sort=popular" },
  { label: "Categories", href: "/#categories" },
  { label: "About", href: "/about" },
  { label: "Blog", href: "/blog" },
  { label: "Contact", href: "/contact" },
];

interface HeaderLink {
  label: string;
  href: string;
}

/**
 * Admin → Header: manage the navigation links shown in the store header
 * (desktop menu + mobile menu). Add, remove, rename and reorder links;
 * pick a store page from the list or type a custom link. Saving applies
 * to the live store right away. When no links are saved, the header
 * shows the default links.
 */
export default function AdminHeaderPage() {
  const [links, setLinks] = useState<HeaderLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      const data = await res.json();
      const saved = (data.settings?.headerLinks ?? []) as HeaderLink[];
      setLinks(saved.length > 0 ? saved : DEFAULT_LINKS);
    } catch {
      setLinks(DEFAULT_LINKS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const patch = (i: number, p: Partial<HeaderLink>) =>
    setLinks((prev) => prev.map((l, j) => (j === i ? { ...l, ...p } : l)));

  const presetValue = (link: HeaderLink) =>
    PAGE_PRESETS.some((p) => p.href === link.href && p.href !== "custom") ? link.href : "custom";

  const onPreset = (i: number, value: string) => {
    if (value === "custom") {
      patch(i, { href: "" });
      return;
    }
    const preset = PAGE_PRESETS.find((p) => p.href === value);
    patch(i, { href: value, label: preset && preset.label !== "Custom link…" ? preset.label : links[i].label });
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= links.length) return;
    setLinks((prev) => {
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const remove = (i: number) => setLinks((prev) => prev.filter((_, j) => j !== i));

  const save = async () => {
    setSaving(true);
    setMsg("");
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ headerLinks: links }),
    });
    const data = await res.json();
    setSaving(false);
    setMsg(res.ok ? "Header links saved — the live header updates right away." : (data.error ?? "Failed to save."));
  };

  const reset = () => {
    setLinks(DEFAULT_LINKS);
    setMsg("");
  };

  if (loading) return <LoadingSpinner label="Loading header links..." />;

  return (
    <div>
      <h1 className="text-2xl font-black">🧭 Header</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Manage the pages shown in the header menu (desktop + mobile). Pick a store page from the list or type a custom link, then Save — the live header updates right away.
      </p>

      {msg && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>
      )}

      <div className="mt-6 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">Navigation links ({links.length}/12)</h2>
        <div className="mt-4 space-y-3">
          {links.map((link, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-100 bg-zinc-50 p-3">
              <span className="w-6 text-center text-sm font-bold text-zinc-400">{i + 1}</span>
              <select
                value={presetValue(link)}
                onChange={(e) => onPreset(i, e.target.value)}
                className="rounded-lg border bg-white px-2 py-2 text-sm"
              >
                {PAGE_PRESETS.map((p) => (
                  <option key={p.href} value={p.href}>
                    {p.label}
                  </option>
                ))}
              </select>
              <input
                value={link.label}
                onChange={(e) => patch(i, { label: e.target.value })}
                className={`${input} min-w-32 flex-1`}
                placeholder="Label — e.g. Shop"
              />
              <input
                value={link.href}
                onChange={(e) => patch(i, { href: e.target.value })}
                className={`${input} min-w-40 flex-1`}
                placeholder="Link — e.g. /shop"
              />
              <div className="flex gap-1">
                <button
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  title="Move up"
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm font-bold disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  onClick={() => move(i, 1)}
                  disabled={i === links.length - 1}
                  title="Move down"
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm font-bold disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  onClick={() => remove(i)}
                  title="Remove"
                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm font-bold text-red-600"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
          {links.length === 0 && (
            <p className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-sm text-zinc-500">
              No links — the header will show the default links. Add one below.
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={() => links.length < 12 && setLinks((prev) => [...prev, { label: "", href: "/shop" }])}
            disabled={links.length >= 12}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-bold hover:border-orange-600 disabled:opacity-50"
          >
            + Add link
          </button>
          <button
            onClick={reset}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-bold hover:border-orange-600"
          >
            Reset to default
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-orange-600 px-6 py-2 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save header links"}
          </button>
        </div>
      </div>
    </div>
  );
}
