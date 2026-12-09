import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureBlogSeed } from "@/lib/blog";
import { BlogPost } from "@/models/BlogPost";
import { toPlain } from "@/lib/utils";
import { splitParagraphs } from "@/lib/pages";

export const dynamic = "force-dynamic";

/** Per-post SEO — title, description, Open Graph (article), canonical. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    await ensureBlogSeed();
    const post = await BlogPost.findOne({ slug, isPublished: true }).lean();
    if (!post) return { title: "Post not found" };
    const p = post as unknown as Record<string, unknown>;
    const title = String(p.title ?? "Blog");
    const excerpt = String(p.excerpt ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 155);
    const image = typeof p.image === "string" ? p.image : undefined;
    const description = excerpt || `${title} — aatrend blog.`;
    const published = p.createdAt ? new Date(p.createdAt as string) : null;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url: `/blog/${slug}`,
        siteName: "aatrend",
        type: "article",
        publishedTime:
          published && !Number.isNaN(published.getTime())
            ? published.toISOString()
            : undefined,
        images: image ? [{ url: image, alt: title }] : undefined,
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: image ? [image] : undefined,
      },
      alternates: { canonical: `/blog/${slug}` },
    };
  } catch {
    return {};
  }
}

function formatDate(d: Date | string): string {
  try {
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

/** Single blog post — /blog/<slug>. Drafts and unknown slugs are 404. */
export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await ensureBlogSeed();
  const post = toPlain(
    await BlogPost.findOne({ slug, isPublished: true }).lean()
  );
  if (!post) notFound();

  const paragraphs = splitParagraphs((post.content as string) || (post.excerpt as string) || "");

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/blog" className="text-sm font-bold text-orange-600 hover:underline">
        ← Back to Blog
      </Link>
      {post.tag ? (
        <p className="mt-6">
          <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">{post.tag as string}</span>
        </p>
      ) : null}
      <h1 className="mt-3 text-3xl font-black leading-tight md:text-4xl">{post.title as string}</h1>
      <p className="mt-2 text-sm text-zinc-500">{formatDate(post.createdAt as unknown as Date)}</p>
      {post.image ? (
        <img src={post.image as string} alt={post.title as string} className="mt-6 h-80 w-full rounded-2xl object-cover" />
      ) : null}
      <div className="mt-6 space-y-4 text-zinc-700 leading-relaxed">
        {paragraphs.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>
      <div className="mt-10 border-t border-zinc-100 pt-6">
        <Link href="/shop" className="rounded-full bg-orange-600 px-6 py-3 text-sm font-bold text-white hover:bg-orange-700">
          Shop Now →
        </Link>
      </div>
    </div>
  );
}
