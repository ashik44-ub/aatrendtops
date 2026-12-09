import mongoose, { Schema, type Document, type Model } from "mongoose";

/**
 * Blog posts, managed from Admin → Blog. The public list is /blog and
 * each post has its own page at /blog/<slug>. Drafts (isPublished=false)
 * are hidden from the public site. The slug is the post's link — changing
 * it breaks the old link.
 */
export interface IBlogPost extends Document {
  title: string;
  slug: string;
  tag: string;
  excerpt: string;
  content: string;
  image: string;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BlogPostSchema = new Schema<IBlogPost>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    tag: { type: String, default: "", trim: true },
    excerpt: { type: String, default: "" },
    content: { type: String, default: "" },
    image: { type: String, default: "" },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const BlogPost: Model<IBlogPost> =
  mongoose.models.BlogPost ?? mongoose.model<IBlogPost>("BlogPost", BlogPostSchema);
