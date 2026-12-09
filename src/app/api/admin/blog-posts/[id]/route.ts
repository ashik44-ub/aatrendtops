import { NextResponse } from "next/server";
import { requireSection } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { BlogPost } from "@/models/BlogPost";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

function clean(s: unknown): string {
  return String(s ?? "").trim();
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await requireSection("blog"))) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    const { id } = await params;
    const body = await req.json();
    await connectDB();
    const post = await BlogPost.findById(id);
    if (!post) return NextResponse.json({ error: "Blog post not found." }, { status: 404 });
    const patch: Record<string, unknown> = {};
    if (body.title !== undefined) {
      const title = clean(body.title);
      if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
      patch.title = title;
    }
    if (body.slug !== undefined) {
      const slug = slugify(clean(body.slug) || clean(body.title) || post.title);
      if (!slug) return NextResponse.json({ error: "Link (slug) is required." }, { status: 400 });
      if (slug !== post.slug) {
        const clash = await BlogPost.findOne({ slug });
        if (clash) {
          return NextResponse.json({ error: "A blog post with this link already exists." }, { status: 409 });
        }
        patch.slug = slug;
      }
    }
    if (body.tag !== undefined) patch.tag = clean(body.tag);
    if (body.excerpt !== undefined) patch.excerpt = clean(body.excerpt);
    if (body.content !== undefined) patch.content = clean(body.content);
    if (body.image !== undefined) patch.image = clean(body.image);
    if (body.isPublished !== undefined) patch.isPublished = body.isPublished === true;

    const updated = await BlogPost.findByIdAndUpdate(id, patch, { new: true });
    return NextResponse.json({ ok: true, post: updated });
  } catch (e) {
    console.error("admin blog-post update error", e);
    return NextResponse.json({ error: "Failed to update blog post." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await requireSection("blog"))) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    const { id } = await params;
    await connectDB();
    await BlogPost.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("admin blog-post delete error", e);
    return NextResponse.json({ error: "Failed to delete blog post." }, { status: 500 });
  }
}
