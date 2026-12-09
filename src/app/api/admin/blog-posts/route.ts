import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { BlogPost } from "@/models/BlogPost";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

function clean(s: unknown): string {
  return String(s ?? "").trim();
}

export async function GET() {
  try {
    if (!(await requireSection("blog"))) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    await connectDB();
    const posts = await BlogPost.find({}).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ posts });
  } catch (e) {
    console.error("admin blog-posts list error", e);
    return NextResponse.json({ error: "Failed to load blog posts." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    if (!(await requireSection("blog"))) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    const body = await req.json();
    const title = clean(body.title);
    if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
    const slug = slugify(clean(body.slug) || title);
    if (!slug) return NextResponse.json({ error: "Link (slug) is required." }, { status: 400 });
    await connectDB();
    const existing = await BlogPost.findOne({ slug });
    if (existing) {
      return NextResponse.json({ error: "A blog post with this link already exists." }, { status: 409 });
    }
    const post = await BlogPost.create({
      title,
      slug,
      tag: clean(body.tag),
      excerpt: clean(body.excerpt),
      content: clean(body.content),
      image: clean(body.image),
      isPublished: body.isPublished !== false,
    });
    return NextResponse.json({ ok: true, post });
  } catch (e) {
    console.error("admin blog-post create error", e);
    return NextResponse.json({ error: "Failed to create blog post." }, { status: 500 });
  }
}
