"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CATEGORIES, FASHION_SUBCATEGORIES, colorHex } from "@/lib/categories";
import { stripHtml } from "@/lib/html";
import ImageUpload from "@/components/ImageUpload";

// The rich text editor (TinyMCE) needs the browser, so it loads client-only
// in its own chunk — it never touches the server render. (next/dynamic with
// ssr:false is only allowed in a Client Component; this file is one.)
const RichTextEditor = dynamic(() => import("@/components/RichTextEditor"), {
  ssr: false,
  loading: () => (
    <textarea
      rows={4}
      readOnly
      value=""
      placeholder="Loading editor…"
      className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-orange-500"
    />
  ),
});

interface Initial {
  _id?: string;
  name?: string;
  description?: string;
  shortDescription?: string;
  price?: number;
  comparePrice?: number;
  priceTo?: number;
  category?: string;
  subcategory?: string;
  brand?: string;
  images?: string[];
  stock?: number;
  sizes?: string;
  colors?: string;
  /** Per-colour price overrides (a colour with no override costs the main price). */
  colorPrices?: { name: string; price: number }[];
  status?: string;
  badge?: string;
  dealEndsAt?: string;
  featured?: boolean;
  bestSeller?: boolean;
  isNewArrival?: boolean;
  onSale?: boolean;
  isHidden?: boolean;
  points?: number;
  /** Manually entered SKU. Empty = the product page shows an auto-generated one (NT- + slug). */
  sku?: string;
  specifications?: string;
}

function parseColors(input: string) {
  return input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const [name, hex] = entry.split(":").map((x) => x.trim());
      return { name, hex: hex || colorHex(name) };
    });
}

function toDateTimeLocal(v?: string) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ProductForm({ initial, isEdit }: { initial?: Initial; isEdit?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    shortDescription: initial?.shortDescription ?? "",
    price: String(initial?.price ?? ""),
    comparePrice: String(initial?.comparePrice ?? ""),
    priceTo: String(initial?.priceTo ?? ""),
    category: initial?.category ?? "Fashion",
    subcategory: initial?.subcategory ?? "",
    brand: initial?.brand ?? "",
    images: initial?.images ?? [],
    stock: String(initial?.stock ?? 0),
    sizes: initial?.sizes ?? "",
    colors: initial?.colors ?? "",
    status: initial?.status ?? "in_stock",
    badge: initial?.badge ?? "",
    dealEndsAt: toDateTimeLocal(initial?.dealEndsAt),
    featured: initial?.featured ?? false,
    bestSeller: initial?.bestSeller ?? false,
    isNewArrival: initial?.isNewArrival ?? true,
    onSale: initial?.onSale ?? false,
    isHidden: initial?.isHidden ?? false,
    points: String(initial?.points ?? ""),
    sku: initial?.sku ?? "",
    specifications: initial?.specifications ?? "",
  });
  // Per-colour price overrides, keyed by colour name. A colour with no
  // override costs the main price (the input then shows the main price).
  const [colorPrices, setColorPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries((initial?.colorPrices ?? []).map((c) => [c.name, String(c.price)]))
  );
  // The colour list, deduped by name (the text field can repeat a name).
  const colorList = (() => {
    const seen = new Set<string>();
    return parseColors(form.colors).filter((c) => {
      if (seen.has(c.name)) return false;
      seen.add(c.name);
      return true;
    });
  })();

  // Category dropdowns come from the admin-managed Category collection
  // (Admin → Categories), NOT the built-in lists: a category added in
  // admin (e.g. AHIK, Gadgets) must be pickable here. The built-in lists
  // are only the fallback when the fetch fails or the admin has none yet
  // (e.g. a staff account without the categories section — the API then
  // answers 401). The product's current value is always kept in the list
  // so editing an older product never loses its category.
  const [dbCats, setDbCats] = useState<{ main: string[]; sub: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/admin/categories")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d || !Array.isArray(d.categories)) return;
        const names = (group: string) =>
          (d.categories as { name?: string; group?: string; active?: boolean }[])
            .filter((c) => c.group === group && c.active !== false && c.name)
            .map((c) => c.name as string);
        setDbCats({ main: names("category"), sub: names("subcategory") });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const mainCats = (() => {
    const list = dbCats && dbCats.main.length > 0 ? [...dbCats.main] : [...CATEGORIES];
    if (form.category && !list.includes(form.category)) list.push(form.category);
    return list;
  })();
  const subCats = (() => {
    const list = dbCats && dbCats.sub.length > 0 ? [...dbCats.sub] : [...FASHION_SUBCATEGORIES];
    if (form.subcategory && !list.includes(form.subcategory)) list.push(form.subcategory);
    return list;
  })();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    // The editor stores HTML — "required" means it must have real text.
    if (!stripHtml(form.description).trim()) {
      setError("Description is required.");
      return;
    }
    setBusy(true);
    const splitList = (v: string) =>
      v
        .split(/[,|]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (/^[a-z]+$/i.test(s) ? s.toUpperCase() : s))
        .filter((s, i, a) => a.indexOf(s) === i);
    const variants = [
      ...splitList(form.sizes).map((value) => ({ type: "size", value })),
      ...form.colors.split(/[,|]/).map((s) => s.trim()).filter(Boolean).map((value) => ({ type: "color", value: value.split(":")[0].trim() })),
    ];
    const colors = parseColors(form.colors);
    const sizes = splitList(form.sizes);
    // Per-colour prices: only colours whose price differs from the main
    // price are stored — the rest follow the main price automatically.
    const colorPriceOverrides = colorList
      .map((c) => ({
        name: c.name,
        price: Math.max(0, Math.round(Number(colorPrices[c.name] ?? form.price) || 0)),
      }))
      .filter((cp) => cp.price > 0 && cp.price !== Number(form.price));
    const specifications = form.specifications
      .split("\n")
      .map((l) => l.split(":"))
      .filter((p) => p[0]?.trim() && p[1]?.trim())
      .map(([label, ...rest]) => ({ label: label.trim(), value: rest.join(":").trim() }));
    const body = {
      name: form.name,
      description: form.description,
      shortDescription: form.shortDescription,
      price: Number(form.price),
      comparePrice: form.comparePrice ? Number(form.comparePrice) : undefined,
      priceTo: form.priceTo ? Number(form.priceTo) : undefined,
      category: form.category,
      subcategory: form.subcategory || undefined,
      brand: form.brand.trim() || undefined,
      sku: form.sku.trim() || undefined,
      images: form.images.filter(Boolean),
      stock: Number(form.stock),
      points: form.points ? Math.max(0, Math.floor(Number(form.points))) : 0,
      variants,
      colors,
      colorPrices: colorPriceOverrides,
      sizes,
      status: form.status,
      badge: form.badge || null,
      dealEndsAt: form.dealEndsAt ? new Date(form.dealEndsAt).toISOString() : undefined,
      featured: form.featured,
      bestSeller: form.bestSeller,
      isNewArrival: form.isNewArrival,
      onSale: form.onSale,
      isHidden: form.isHidden,
      specifications,
    };
    const url = isEdit ? `/api/admin/products/${initial?._id}` : "/api/admin/products";
    const res = await fetch(url, {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to save product.");
      return;
    }
    router.push("/admin/products");
    router.refresh();
  };

  const input = "w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-orange-500";
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-zinc-100 bg-white p-6 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Name *</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Category *</label>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={input}>
            {mainCats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Price (৳) *</label>
          <input required type="number" step="1" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Points earned per unit — customer gets this many points when they buy one</label>
          <input type="number" step="1" min={0} value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} placeholder="0" className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Compare price (৳) — for discount badge</label>
          <input type="number" step="1" min={0} value={form.comparePrice} onChange={(e) => setForm({ ...form, comparePrice: e.target.value })} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Price to (৳) — range end, e.g. ৳11,760 – ৳11,880</label>
          <input type="number" step="1" min={0} value={form.priceTo} onChange={(e) => setForm({ ...form, priceTo: e.target.value })} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Stock</label>
          <input type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Short description</label>
          <input value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className={input} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Brand</label>
          <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="e.g. Nike, Adidas" className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">SKU — type your own code (empty = auto, e.g. NT-JACKET)</label>
          <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="e.g. AT-1001" className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Sub-category (fashion shop tiles)</label>
          <select value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} className={input}>
            <option value="">— None —</option>
            {subCats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Status</label>
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={input}>
            <option value="in_stock">In Stock</option>
            <option value="pre_order">Pre Order</option>
            <option value="sold_out">Sold Out</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Badge</label>
          <select value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} className={input}>
            <option value="">— None —</option>
            <option value="sale">Sale</option>
            <option value="hot">Hot</option>
            <option value="new">New</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Deal ends (countdown on sale items)</label>
          <input type="datetime-local" value={form.dealEndsAt} onChange={(e) => setForm({ ...form, dealEndsAt: e.target.value })} className={input} />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Description *</label>
        <RichTextEditor
          value={form.description}
          onChange={(html) => setForm({ ...form, description: html })}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Product photos — upload, or paste an image URL</label>
        {form.images.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-3">
            {form.images.map((url, i) => (
              <div key={`${url}-${i}`} className="relative">
                <img src={url} alt={`Product photo ${i + 1}`} className="h-20 w-20 rounded-lg border object-cover" />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, images: form.images.filter((_, j) => j !== i) })}
                  aria-label="Remove photo"
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white shadow"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input
            defaultValue=""
            placeholder="…or paste an image URL and press Enter"
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const url = (e.target as HTMLInputElement).value.trim();
              if (url && !form.images.includes(url)) setForm({ ...form, images: [...form.images, url] });
              (e.target as HTMLInputElement).value = "";
            }}
            className={input}
          />
        </div>
        <p className="mt-1 text-xs text-zinc-500">The first photo is the main image. Uploads go to Cloudinary.</p>
      </div>
      <ImageUpload
        label="Upload a product photo (goes to Cloudinary)"
        name="product-image"
        onUpload={(url) => {
          if (!form.images.includes(url)) setForm({ ...form, images: [...form.images, url] });
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Sizes (comma separated, e.g. S, M, L, XL)</label>
          <input value={form.sizes} onChange={(e) => setForm({ ...form, sizes: e.target.value })} className={input} />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Colors (comma separated, e.g. Black, Blue:#3b82f6)</label>
          <input value={form.colors} onChange={(e) => setForm({ ...form, colors: e.target.value })} className={input} />
        </div>
      </div>
      {colorList.length > 0 && (
        <div>
          <label className="mb-1 block text-sm font-medium">Price per color (৳) — a color left at the main price costs the main price</label>
          <div className="space-y-2">
            {colorList.map((c) => (
              <div key={c.name} className="flex items-center gap-3">
                <span
                  className="h-6 w-6 shrink-0 rounded-full border border-zinc-200"
                  style={{ backgroundColor: c.hex || colorHex(c.name) }}
                  title={c.name}
                />
                <span className="w-28 shrink-0 truncate text-sm font-medium">{c.name}</span>
                <input
                  type="number"
                  step="1"
                  min={0}
                  value={colorPrices[c.name] ?? form.price}
                  onChange={(e) => {
                    const v = e.target.value;
                    setColorPrices((prev) => {
                      const next = { ...prev };
                      if (v === "" || Number(v) === Number(form.price)) delete next[c.name];
                      else next[c.name] = v;
                      return next;
                    });
                  }}
                  aria-label={`Price for ${c.name}`}
                  className={input}
                />
              </div>
            ))}
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            The main price above is the default — change a color&apos;s price only when it differs.
          </p>
        </div>
      )}
      <div>
        <label className="mb-1 block text-sm font-medium">Specifications (one per line, Label: Value)</label>
        <textarea rows={3} value={form.specifications} onChange={(e) => setForm({ ...form, specifications: e.target.value })} placeholder={"Material: 100% Cotton\nWeight: 250g"} className={input} />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {(
          [
            ["featured", "Featured (homepage hero)"],
            ["bestSeller", "Best Seller"],
            ["isNewArrival", "New Arrival"],
            ["onSale", "On Sale"],
            ["isHidden", "Hidden (customers can't see it)"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />
            {label}
          </label>
        ))}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="rounded-full bg-orange-600 px-8 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50">
        {busy ? "Saving..." : isEdit ? "Save Changes" : "Create Product"}
      </button>
    </form>
  );
}
