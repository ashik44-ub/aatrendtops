import { NextResponse } from "next/server";
import { getStaffSession } from "@/lib/auth";
import {
  deleteImageFromCloudinary,
  isCloudinaryConfigured,
  renameImageInCloudinary,
} from "@/lib/cloudinary";
import { connectDB } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { BlogPost } from "@/models/BlogPost";
import { Category } from "@/models/Category";
import { Product } from "@/models/Product";
import { SiteSettings } from "@/models/SiteSettings";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/media?cursor=... — staff only (admin / administration).
 *
 * Lists the images already uploaded to the store's Cloudinary account,
 * newest first, 50 per page — the photo library behind the "Browse
 * uploaded photos" picker in every admin image-upload box and the
 * Media Library gallery page. Pass the returned next_cursor as
 * ?cursor= to load the next page.
 *
 * Returns { images: [{ url, public_id, width, height, format,
 * created_at }], next_cursor }.
 *
 * DELETE /api/admin/media?public_id=...&url=...[&force=1] — staff only.
 * Deletes the image from Cloudinary. Unless force=1, it first checks
 * whether the image is used anywhere on the store (products,
 * categories, blog posts, hero slides, promo tiles) and refuses with
 * 409 { usedBy } when it is — deleting a live product photo would
 * break that product's image.
 *
 * POST /api/admin/media { from_public_id, name, url?, force? } — staff
 * only. Renames the image (its public_id — the name shown in the
 * gallery). The folder part is kept, only the last segment changes,
 * slugified to letters/numbers/dashes. Renaming changes the image URL,
 * so the same usage check applies (409 { usedBy } unless force).
 * Returns { public_id, url } of the renamed image.
 *
 * Uses the Cloudinary Admin API (list) and the signed Upload API
 * (delete / rename) with plain fetch — no extra dependency. The api
 * secret stays server-side; the browser only ever sees public image
 * URLs. When Cloudinary is not configured, 503.
 */

interface UsageRef {
  where: string;
  name: string;
}

/** Where on the store an image URL is used (products, categories, ...). */
async function findImageUsage(url: string): Promise<UsageRef[]> {
  const usedBy: UsageRef[] = [];
  await connectDB();
  const [products, categories, posts, settings] = await Promise.all([
    Product.find({ images: url }, { name: 1 }).lean().limit(5),
    Category.find({ image: url }, { name: 1 }).lean().limit(5),
    BlogPost.find({ image: url }, { title: 1 }).lean().limit(5),
    SiteSettings.findOne({ key: "site" }).lean(),
  ]);
  for (const p of products) usedBy.push({ where: "Product", name: p.name });
  for (const c of categories) usedBy.push({ where: "Category", name: c.name });
  for (const b of posts) usedBy.push({ where: "Blog post", name: b.title });
  for (const s of settings?.heroSlides ?? []) {
    if (s.image === url) usedBy.push({ where: "Hero slide", name: s.title });
  }
  for (const t of settings?.promoTiles ?? []) {
    if (t.image === url) usedBy.push({ where: "Promo tile", name: t.title });
  }
  return usedBy.slice(0, 10);
}

function cloudinaryNotConfigured() {
  return NextResponse.json(
    {
      error:
        "Photo library is not set up yet. The store owner needs to add the Cloudinary details (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) in the server settings.",
    },
    { status: 503 }
  );
}

export async function GET(req: Request) {
  try {
    if (!(await getStaffSession())) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (!isCloudinaryConfigured()) return cloudinaryNotConfigured();

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
    const apiKey = process.env.CLOUDINARY_API_KEY!;
    const apiSecret = process.env.CLOUDINARY_API_SECRET!;

    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor") ?? "";
    const params = new URLSearchParams({
      resource_type: "image",
      type: "upload",
      max_results: "50",
      direction: "desc",
    });
    if (cursor) params.set("next_cursor", cursor);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/resources/image?${params.toString()}`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
        },
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      resources?: {
        secure_url?: string;
        public_id?: string;
        width?: number;
        height?: number;
        format?: string;
        created_at?: string;
      }[];
      next_cursor?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      return NextResponse.json(
        { error: data?.error?.message ?? "Failed to load the photo library." },
        { status: 502 }
      );
    }

    const images = (Array.isArray(data.resources) ? data.resources : [])
      .filter((r) => typeof r.secure_url === "string" && typeof r.public_id === "string")
      .map((r) => ({
        url: r.secure_url as string,
        public_id: r.public_id as string,
        width: r.width ?? 0,
        height: r.height ?? 0,
        format: r.format ?? "",
        created_at: r.created_at ?? "",
      }));
    return NextResponse.json({
      images,
      next_cursor: data.next_cursor ?? null,
    });
  } catch (e) {
    console.error("admin media list error", e);
    return NextResponse.json(
      { error: "Failed to load the photo library." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    if (!(await getStaffSession())) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (!isCloudinaryConfigured()) return cloudinaryNotConfigured();

    const { searchParams } = new URL(req.url);
    const publicId = searchParams.get("public_id") ?? "";
    const url = searchParams.get("url") ?? "";
    const force = searchParams.get("force") === "1";
    if (!publicId) {
      return NextResponse.json({ error: "public_id is required." }, { status: 400 });
    }

    if (url && !force) {
      const usedBy = await findImageUsage(url);
      if (usedBy.length > 0) {
        return NextResponse.json(
          { error: "This photo is used on the store.", usedBy },
          { status: 409 }
        );
      }
    }

    await deleteImageFromCloudinary(publicId);
    return NextResponse.json({ deleted: true });
  } catch (e) {
    console.error("admin media delete error", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to delete the photo." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    if (!(await getStaffSession())) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (!isCloudinaryConfigured()) return cloudinaryNotConfigured();

    const body = (await req.json().catch(() => ({}))) as {
      from_public_id?: unknown;
      name?: unknown;
      url?: unknown;
      force?: unknown;
    };
    const fromPublicId = String(body.from_public_id ?? "").trim();
    const rawName = String(body.name ?? "").trim();
    const url = String(body.url ?? "").trim();
    const force = body.force === true;
    if (!fromPublicId || !rawName) {
      return NextResponse.json(
        { error: "Current photo and a new name are required." },
        { status: 400 }
      );
    }

    // Keep the folder, rename only the last segment.
    const clean = slugify(rawName);
    if (!clean) {
      return NextResponse.json(
        { error: "Please use letters or numbers for the new name." },
        { status: 400 }
      );
    }
    const parts = fromPublicId.split("/");
    const folder = parts.slice(0, -1).join("/");
    const toPublicId = folder ? `${folder}/${clean}` : clean;
    if (toPublicId === fromPublicId) {
      return NextResponse.json(
        { error: "The new name is the same as the current name." },
        { status: 400 }
      );
    }

    if (url && !force) {
      const usedBy = await findImageUsage(url);
      if (usedBy.length > 0) {
        return NextResponse.json(
          {
            error:
              "This photo is used on the store — renaming changes its link, so those places would lose the photo.",
            usedBy,
          },
          { status: 409 }
        );
      }
    }

    const renamed = await renameImageInCloudinary(fromPublicId, toPublicId);
    return NextResponse.json({ public_id: renamed.public_id, url: renamed.secure_url });
  } catch (e) {
    console.error("admin media rename error", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to rename the photo." },
      { status: 400 }
    );
  }
}
