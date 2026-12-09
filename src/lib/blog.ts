import { connectDB } from "@/lib/db";
import { BlogPost } from "@/models/BlogPost";

/**
 * The four demo posts the blog shipped with (previously hardcoded in the
 * blog page). On the first read after the blog system ships, they are
 * seeded as real published posts — so the public blog keeps its content
 * and the admin can edit or delete them like any other post. Runs only
 * when the collection is empty, so it never duplicates or overwrites.
 */
const SEED_POSTS = [
  {
    title: "Summer 2025: The Trends Worth Your Money",
    slug: "summer-2025-the-trends-worth-your-money",
    tag: "Fashion",
    excerpt: "Light layers, bold sneakers and smart accessories — our edit of the season's best looks.",
    content: "Light layers, bold sneakers and smart accessories — our edit of the season's best looks.",
    image: "",
    isPublished: true,
    createdAt: new Date("2026-11-02T00:00:00Z"),
  },
  {
    title: "How to Pick Headphones That Actually Sound Good",
    slug: "how-to-pick-headphones-that-actually-sound-good",
    tag: "Electronics",
    excerpt: "Drivers, ANC and battery life explained in plain language before you spend a taka.",
    content: "Drivers, ANC and battery life explained in plain language before you spend a taka.",
    image: "",
    isPublished: true,
    createdAt: new Date("2026-10-24T00:00:00Z"),
  },
  {
    title: "A 5-Step Skincare Routine for Busy Mornings",
    slug: "a-5-step-skincare-routine-for-busy-mornings",
    tag: "Beauty",
    excerpt: "Cleanse, treat, moisturise, protect — the routine our beauty editors actually follow.",
    content: "Cleanse, treat, moisturise, protect — the routine our beauty editors actually follow.",
    image: "",
    isPublished: true,
    createdAt: new Date("2026-10-15T00:00:00Z"),
  },
  {
    title: "Home Gym Essentials Under ৳12,000",
    slug: "home-gym-essentials-under-12000",
    tag: "Fitness",
    excerpt: "Dumbbells, bands and a mat: everything you need to train at home without a big budget.",
    content: "Dumbbells, bands and a mat: everything you need to train at home without a big budget.",
    image: "",
    isPublished: true,
    createdAt: new Date("2026-10-05T00:00:00Z"),
  },
];

export async function ensureBlogSeed(): Promise<void> {
  await connectDB();
  const count = await BlogPost.countDocuments({});
  if (count === 0) {
    await BlogPost.insertMany(SEED_POSTS);
  }
}
