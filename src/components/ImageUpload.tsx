"use client";

import { useState } from "react";

interface ImageUploadProps {
  label: string;
  name: string;
  onUpload: (url: string) => void;
}

interface LibraryImage {
  url: string;
  public_id: string;
  width: number;
  height: number;
  format: string;
  created_at: string;
}

/** Small square thumbnail of a Cloudinary image (the full image is used when picked). */
const thumbUrl = (url: string) =>
  url.includes("/upload/")
    ? url.replace("/upload/", "/upload/w_240,h_240,c_fill,f_auto,q_auto/")
    : url;

/**
 * File input that uploads straight to Cloudinary and hands the hosted
 * URL back — mirrors the fashions project's UploadImage component:
 * FileReader.readAsDataURL -> POST /api/upload { image: base64 } ->
 * the response body IS the URL string.
 *
 * Plus a photo library: "Browse uploaded photos" lists every image
 * already on the store's Cloudinary account (newest first — scroll
 * through the grid, "Load more" for older ones), so a photo uploaded
 * once can be picked again instead of uploading it a second time.
 * Picking a photo calls onUpload with its URL, exactly like a fresh
 * upload. The library is fetched only when opened, and it is shared
 * by every upload box (product photos, hero slides, promo tiles,
 * categories, blog, sales, landing pages).
 */
export default function ImageUpload({ label, name, onUpload }: ImageUploadProps) {
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [showLibrary, setShowLibrary] = useState(false);
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [libraryError, setLibraryError] = useState("");

  const convertBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const fileReader = new FileReader();
      fileReader.readAsDataURL(file);
      fileReader.onload = () => resolve(fileReader.result as string);
      fileReader.onerror = (err) => reject(err);
    });

  const uploadImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const base64 = await convertBase64(files[0]);
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64 }),
      });
      if (!res.ok) throw new Error(await res.text());
      const imageUrl = await res.text();
      setUrl(imageUrl);
      setMessage("Image uploaded successfully!");
      onUpload(imageUrl);
    } catch {
      setError("Failed to upload image, please try again!");
    } finally {
      setLoading(false);
    }
  };

  const fetchLibrary = async (nextCursor: string | null) => {
    setLibraryError("");
    setLoadingLibrary(true);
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
      setLibraryError(e instanceof Error ? e.message : "Failed to load the photo library.");
    } finally {
      setLoadingLibrary(false);
    }
  };

  const openLibrary = () => {
    setShowLibrary(true);
    // Always reload from the top, so a photo uploaded just now shows up.
    fetchLibrary(null);
  };

  const pickFromLibrary = (imageUrl: string) => {
    setUrl(imageUrl);
    setMessage("Photo selected from your library.");
    setError("");
    setShowLibrary(false);
    onUpload(imageUrl);
  };

  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={uploadImage}
        name={name}
        id={name}
        className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-orange-500"
      />
      <button
        type="button"
        onClick={openLibrary}
        className="mt-2 rounded-full border px-4 py-2 text-xs font-bold hover:border-orange-600 hover:text-orange-600"
      >
        📷 Browse uploaded photos
      </button>
      {showLibrary && (
        <div className="mt-3 rounded-xl border border-zinc-100 p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">Your uploaded photos (newest first)</p>
            <button
              type="button"
              onClick={() => setShowLibrary(false)}
              className="text-xs font-bold text-zinc-500 hover:text-zinc-900"
            >
              Close ✕
            </button>
          </div>
          {loadingLibrary && images.length === 0 && (
            <p className="mt-3 text-sm text-zinc-500">Loading photos…</p>
          )}
          {libraryError && <p className="mt-3 text-sm text-red-600">{libraryError}</p>}
          {!loadingLibrary && !libraryError && images.length === 0 && (
            <p className="mt-3 text-sm text-zinc-500">
              No uploaded photos yet — upload one first, then pick it from here.
            </p>
          )}
          {images.length > 0 && (
            <>
              <div className="mt-3 grid max-h-80 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-5">
                {images.map((img) => (
                  <button
                    key={img.public_id}
                    type="button"
                    onClick={() => pickFromLibrary(img.url)}
                    title={img.public_id}
                    className="overflow-hidden rounded-lg border border-zinc-100 hover:border-orange-500 hover:ring-2 hover:ring-orange-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbUrl(img.url)} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
              {cursor && (
                <button
                  type="button"
                  onClick={() => fetchLibrary(cursor)}
                  disabled={loadingLibrary}
                  className="mt-3 w-full rounded-full border px-4 py-2 text-xs font-bold hover:border-orange-600 disabled:opacity-50"
                >
                  {loadingLibrary ? "Loading…" : "Load more photos"}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {loading && (
        <div className="mt-2 text-sm text-blue-600">
          <p>Uploading...</p>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {url && (
        <div className="mt-2">
          <p className="text-sm text-green-700">{message || "Image uploaded successfully!"}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="uploaded image" className="mt-1 max-h-48 w-auto rounded-lg border" />
        </div>
      )}
    </div>
  );
}
