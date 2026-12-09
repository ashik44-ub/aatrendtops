import Link from "next/link";
import { ensureBlogSeed } from "@/lib/blog";
import { BlogPost } from "@/models/BlogPost";
import { toPlain } from "@/lib/utils";

export const dynamic = "force-dynamic";

function formatDate(d: Date | string): string {
  try {
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

/**
 * Public blog list — published posts only, newest first. The four demo
 * posts the blog shipped with are seeded as real posts on first load,
 * so the page keeps its content until the admin writes their own.
 */
export default async function BlogPage() {
  await ensureBlogSeed();
  const posts = toPlain(
    await BlogPost.find({ isPublished: true }).sort({ createdAt: -1 }).lean()
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-4xl font-black">aatrend Blog</h1>
      <p className="mt-2 text-zinc-500">Style guides, buying advice and new arrivals.</p>
      {posts.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-zinc-200 bg-white p-10 text-center text-zinc-500">
          No posts yet — check back soon.
        </p>
      ) : (
        <div className="mt-8 space-y-5">
          {posts.map((p) => (
            <article key={p.slug as string} className="overflow-hidden rounded-2xl border border-zinc-100 bg-white shadow-sm">
              {p.image ? (
                <Link href={`/blog/${p.slug}`} className="block">
                  <img src={p.image as string} alt={p.title as string} className="h-56 w-full object-cover" />
                </Link>
              ) : null}
              <div className="p-6">
                {p.tag ? (
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">{p.tag as string}</span>
                ) : null}
                <h2 className="mt-3 text-xl font-bold">
                  <Link href={`/blog/${p.slug}`} className="hover:text-orange-600">
                    {p.title as string}
                  </Link>
                </h2>
                <p className="mt-1 text-sm text-zinc-500">{formatDate(p.createdAt as unknown as Date)}</p>
                <p className="mt-2 text-zinc-600">{p.excerpt as string}</p>
                <Link href={`/blog/${p.slug}`} className="mt-3 inline-block text-sm font-bold text-orange-600 hover:underline">
                  Read more →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
