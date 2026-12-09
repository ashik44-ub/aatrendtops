"use client";

import { useEffect, useState } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";
import ImageUpload from "@/components/ImageUpload";

const input = "w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-orange-500";

interface BlogPost {
  _id: string;
  title: string;
  slug: string;
  tag: string;
  excerpt: string;
  content: string;
  image: string;
  isPublished: boolean;
  createdAt: string;
}

interface BlogPostForm {
  title: string;
  slug: string;
  tag: string;
  excerpt: string;
  content: string;
  image: string;
  isPublished: boolean;
}

const EMPTY: BlogPostForm = {
  title: "",
  slug: "",
  tag: "",
  excerpt: "",
  content: "",
  image: "",
  isPublished: true,
};

function toSlug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatDate(d: string): string {
  try {
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

/**
 * Admin → Blog: write, edit, publish/unpublish and delete blog posts.
 * Published posts appear on /blog with their own page at /blog/<slug>;
 * drafts stay hidden until published. The four demo posts the blog
 * shipped with are seeded as real posts on first load, so they can be
 * edited or deleted here like any other post.
 */
export default function AdminBlogPage() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<BlogPostForm>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/blog-posts");
      const data = await res.json();
      setPosts(Array.isArray(data.posts) ? data.posts : []);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const set = (patch: Partial<BlogPostForm>) => setForm((f) => ({ ...f, ...patch }));

  const startNew = () => {
    setForm(EMPTY);
    setEditing(null);
    setSlugTouched(false);
    setMsg("");
  };

  const startEdit = (p: BlogPost) => {
    setForm({
      title: p.title,
      slug: p.slug,
      tag: p.tag,
      excerpt: p.excerpt,
      content: p.content,
      image: p.image,
      isPublished: p.isPublished,
    });
    setEditing(p._id);
    setSlugTouched(true);
    setMsg("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancel = () => {
    startNew();
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    const url = editing ? `/api/admin/blog-posts/${editing}` : "/api/admin/blog-posts";
    const res = await fetch(url, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setMsg(data.error ?? "Failed to save.");
      return;
    }
    setMsg(editing ? "Blog post updated." : "Blog post published — it is live on /blog right away.");
    cancel();
    load();
  };

  const remove = async (id: string, title: string) => {
    if (!confirm(`Delete blog post "${title}"? Its page will stop working.`)) return;
    await fetch(`/api/admin/blog-posts/${id}`, { method: "DELETE" });
    load();
  };

  const togglePublished = async (p: BlogPost) => {
    await fetch(`/api/admin/blog-posts/${p._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !p.isPublished }),
    });
    load();
  };

  const copyLink = async (slug: string) => {
    const url = `${window.location.origin}/blog/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(slug);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      // Clipboard unavailable — the link is shown next to the button.
    }
  };

  if (loading) return <LoadingSpinner label="Loading blog posts..." />;

  return (
    <div>
      <h1 className="text-2xl font-black">📝 Blog</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Write posts for /blog. Published posts get their own page at /blog/&lt;link&gt; — drafts stay hidden until you publish them.
      </p>

      {msg && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>
      )}

      <form onSubmit={save} className="mt-6 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">{editing ? "Edit post" : "New post"}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Title *</label>
            <input
              value={form.title}
              onChange={(e) => {
                const title = e.target.value;
                set({ title, slug: slugTouched ? form.slug : toSlug(title) });
              }}
              className={input}
              placeholder="e.g. Winter fashion essentials"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Link (slug) — the post URL</label>
            <input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set({ slug: toSlug(e.target.value) });
              }}
              className={input}
              placeholder="winter-fashion-essentials"
            />
            <p className="mt-1 text-xs text-zinc-500">/blog/{form.slug || "your-link"} — changing it breaks the old link.</p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Tag / Category</label>
            <input
              value={form.tag}
              onChange={(e) => set({ tag: e.target.value })}
              className={input}
              placeholder="e.g. Fashion"
            />
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => set({ isPublished: e.target.checked })}
                className="h-4 w-4 accent-orange-600"
              />
              Published (show on /blog)
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium">Short excerpt — shown on the blog list</label>
            <input
              value={form.excerpt}
              onChange={(e) => set({ excerpt: e.target.value })}
              className={input}
              placeholder="One or two lines that make people want to read more."
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium">Cover image</label>
            <ImageUpload
              label=""
              name="blog-cover"
              onUpload={(url) => set({ image: url })}
            />
            {form.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.image} alt="" className="mt-2 h-40 w-full rounded-lg object-cover" />
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium">Content *</label>
            <textarea
              value={form.content}
              onChange={(e) => set({ content: e.target.value })}
              className={`${input} min-h-64`}
              placeholder="Write the post here. A blank line starts a new paragraph."
              required
            />
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : editing ? "Update post" : "Publish post"}
          </button>
          {editing && (
            <button
              type="button"
              onClick={cancel}
              className="rounded-lg border border-zinc-200 bg-white px-5 py-2.5 text-sm font-semibold hover:border-orange-600"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-8">
        <h2 className="text-lg font-bold">All posts ({posts.length})</h2>
        {posts.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500">
            No posts yet — write your first one above.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {posts.map((p) => (
              <div key={p._id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-100 bg-white p-4 shadow-sm">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt="" className="h-14 w-14 rounded-lg object-cover" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-zinc-100 text-xl">📝</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.title}</p>
                  <p className="text-xs text-zinc-500">
                    {p.tag ? `${p.tag} · ` : ""}{formatDate(p.createdAt)} · /blog/{p.slug}
                  </p>
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold ${p.isPublished ? "bg-emerald-100 text-emerald-700" : "bg-zinc-100 text-zinc-500"}`}>
                    {p.isPublished ? "Published" : "Draft"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => togglePublished(p)}
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold hover:border-orange-600"
                  >
                    {p.isPublished ? "Unpublish" : "Publish"}
                  </button>
                  <button
                    onClick={() => copyLink(p.slug)}
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold hover:border-orange-600"
                  >
                    {copied === p.slug ? "Copied ✓" : "Copy link"}
                  </button>
                  <a
                    href={`/blog/${p.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold hover:border-orange-600"
                  >
                    View
                  </a>
                  <button
                    onClick={() => startEdit(p)}
                    className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-600"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => remove(p._id, p.title)}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
