"use client";

import { useEffect, useState } from "react";
import ImageUpload from "@/components/ImageUpload";
import LoadingSpinner from "@/components/LoadingSpinner";

const input =
  "w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-orange-500";

interface LibraryImage {
  url: string;
  public_id: string;
  width: number;
  height: number;
  format: string;
  created_at: string;
}

interface UsageRef {
  where: string;
  name: string;
}

/** Small square thumbnail of a Cloudinary image (the full image is used when picked). */
const thumbUrl = (url: string) =>
  url.includes("/upload/")
    ? url.replace("/upload/", "/upload/w_400,h_400,c_fill,f_auto,q_auto/")
    : url;

/** The display name of an image: the last segment of its public_id. */
const displayName = (publicId: string) => publicId.split("/").pop() ?? publicId;

export default function AdminMediaPage() {
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

  // A delete/rename the store refused because the photo is in use —
  // the admin can still force it after seeing where it is used.
  const [pending, setPending] = useState<{
    type: "delete" | "rename";
    img: LibraryImage;
    newName?: string;
    usedBy: UsageRef[];
  } | null>(null);

  const load = async (nextCursor: string | null) => {
    setError("");
    if (nextCursor) setLoadingMore(true);
    else setLoading(true);
    try {
      const qs = nextCursor ? `?cursor=${encodeURIComponent(nextCursor)}` : "";
      const res = await fetch(`/api/admin/media${qs}`);
      const data = (await res.json().catch(() => ({}))) as {
        images?: LibraryImage[];
        next_cursor?: string | null;
        error?: string;
      };
      if (!res.ok) throw new Error(data?.error ?? "Failed to load the photo library.");
      setImages((prev) => (nextCursor ? [...prev, ...(data.images ?? [])] : (data.images ?? [])));
      setCursor(data.next_cursor ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load the photo library.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyLink = async (img: LibraryImage) => {
    try {
      await navigator.clipboard.writeText(img.url);
      setCopiedId(img.public_id);
      setTimeout(() => setCopiedId((c) => (c === img.public_id ? null : c)), 2000);
    } catch {
      setError("Could not copy the link — copy it from the address bar instead.");
    }
  };

  const doDelete = async (img: LibraryImage, force: boolean) => {
    setBusy(true);
    setError("");
    try {
      const qs = new URLSearchParams({ public_id: img.public_id, url: img.url });
      if (force) qs.set("force", "1");
      const res = await fetch(`/api/admin/media?${qs.toString()}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        usedBy?: UsageRef[];
      };
      if (res.status === 409 && data.usedBy) {
        setPending({ type: "delete", img, usedBy: data.usedBy });
        return;
      }
      if (!res.ok) throw new Error(data?.error ?? "Failed to delete the photo.");
      setImages((prev) => prev.filter((i) => i.public_id !== img.public_id));
      setPending(null);
      setDeletingId(null);
      setMsg(`Deleted "${displayName(img.public_id)}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete the photo.");
    } finally {
      setBusy(false);
    }
  };

  const doRename = async (img: LibraryImage, newName: string, force: boolean) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from_public_id: img.public_id,
          name: newName,
          url: img.url,
          force,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        public_id?: string;
        url?: string;
        error?: string;
        usedBy?: UsageRef[];
      };
      if (res.status === 409 && data.usedBy) {
        setPending({ type: "rename", img, newName, usedBy: data.usedBy });
        return;
      }
      if (!res.ok || !data.public_id || !data.url) {
        throw new Error(data?.error ?? "Failed to rename the photo.");
      }
      setImages((prev) =>
        prev.map((i) =>
          i.public_id === img.public_id
            ? { ...i, public_id: data.public_id as string, url: data.url as string }
            : i
        )
      );
      setPending(null);
      setRenamingId(null);
      setMsg(`Renamed to "${displayName(data.public_id)}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to rename the photo.");
    } finally {
      setBusy(false);
    }
  };

  const filtered = search.trim()
    ? images.filter((i) => displayName(i.public_id).toLowerCase().includes(search.trim().toLowerCase()))
    : images;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black">🖼️ Media Library</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Every photo uploaded to the store — view, rename, copy the link, or delete.
          Photos are stored on Cloudinary. {images.length > 0 && `${images.length} shown so far.`}
        </p>
      </div>

      {msg && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700">{msg}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{error}</p>}

      {/* In-use warning: deleting/renaming a live photo breaks the places that use it. */}
      {pending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-black text-amber-800">
            ⚠️ “{displayName(pending.img.public_id)}” is used on the store:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-800">
            {pending.usedBy.map((u, i) => (
              <li key={i}>
                {u.where}: <b>{u.name}</b>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-amber-800">
            {pending.type === "delete"
              ? "Deleting it will break the photo on those places."
              : "Renaming changes its link, so those places will lose the photo until you pick the renamed photo there again."}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                pending.type === "delete"
                  ? doDelete(pending.img, true)
                  : doRename(pending.img, pending.newName ?? "", true)
              }
              className="rounded-full bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {pending.type === "delete" ? "Delete anyway" : "Rename anyway"}
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="rounded-full border bg-white px-4 py-2 text-xs font-bold hover:border-orange-600"
            >
              Keep it
            </button>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm">
        <ImageUpload
          label="Upload a new photo (goes to Cloudinary)"
          name="media-library-upload"
          onUpload={() => {
            // The new photo lands at the top of the library — reload it.
            load(null);
          }}
        />
      </section>

      <section className="rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Search by photo name…"
          className={input}
        />
        {loading ? (
          <LoadingSpinner />
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">
            {images.length === 0
              ? "No uploaded photos yet — upload one above, then it shows up here."
              : "No photos match that name."}
          </p>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {filtered.map((img) => {
                const name = displayName(img.public_id);
                const isRenaming = renamingId === img.public_id;
                const isDeleting = deletingId === img.public_id;
                return (
                  <div key={img.public_id} className="overflow-hidden rounded-xl border border-zinc-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl(img.url)}
                      alt={name}
                      className="aspect-square w-full object-cover"
                      loading="lazy"
                    />
                    <div className="p-3">
                      {isRenaming ? (
                        <div className="space-y-2">
                          <input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className={input}
                            placeholder="New name (letters & numbers)"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy || !renameValue.trim()}
                              onClick={() => doRename(img, renameValue, false)}
                              className="rounded-full bg-orange-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
                            >
                              Save name
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              className="rounded-full border px-3 py-1.5 text-xs font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="truncate text-sm font-bold" title={img.public_id}>
                            {name}
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-500">
                            {img.width}×{img.height} · {img.format?.toUpperCase()}
                            {img.created_at
                              ? ` · ${new Date(img.created_at).toLocaleDateString()}`
                              : ""}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyLink(img)}
                              className="rounded-full border px-3 py-1.5 text-xs font-bold hover:border-orange-600"
                            >
                              {copiedId === img.public_id ? "✓ Copied!" : "🔗 Copy link"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(img.public_id);
                                setRenameValue(name);
                                setMsg("");
                              }}
                              className="rounded-full border px-3 py-1.5 text-xs font-bold hover:border-orange-600"
                            >
                              ✏️ Rename
                            </button>
                            {isDeleting ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => doDelete(img, false)}
                                  className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  Yes, delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingId(null)}
                                  className="rounded-full border px-3 py-1.5 text-xs font-bold"
                                >
                                  Keep
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeletingId(img.public_id);
                                  setMsg("");
                                }}
                                className="rounded-full border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                              >
                                🗑️ Delete
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {cursor && (
              <button
                type="button"
                onClick={() => load(cursor)}
                disabled={loadingMore}
                className="mt-5 w-full rounded-full border px-4 py-2.5 text-sm font-bold hover:border-orange-600 disabled:opacity-50"
              >
                {loadingMore ? "Loading…" : "Load more photos"}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
