import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IReview {
  userName: string;
  rating: number;
  title?: string;
  comment: string;
  createdAt: Date;
}

export interface IVariant {
  type: "size" | "color";
  value: string;
}

export interface IColor {
  name: string;
  hex: string;
}

export type ProductStatus = "in_stock" | "pre_order" | "sold_out";
export type ProductBadge = "sale" | "hot" | "new" | null;

export interface IProduct extends Document {
  name: string;
  slug: string;
  /** Manually entered SKU (Admin → Products). Empty = auto-generated from the slug on the product page. */
  sku?: string;
  description: string;
  shortDescription?: string;
  price: number;
  comparePrice?: number;
  priceTo?: number;
  category: string;
  subcategory?: string;
  brand?: string;
  images: string[];
  stock: number;
  variants: IVariant[];
  colors: IColor[];
  /** Per-colour price overrides (Admin → Products). A colour with no
      override costs `price`. */
  colorPrices: { name: string; price: number }[];
  sizes: string[];
  status: ProductStatus;
  badge: ProductBadge;
  dealEndsAt?: Date;
  rating: number;
  reviewCount: number;
  reviews: IReview[];
  featured: boolean;
  bestSeller: boolean;
  isNewArrival: boolean;
  onSale: boolean;
  /** Hidden by the admin — customers can't see it anywhere (shop, home, search, product page, orders). Admin still sees it. */
  isHidden: boolean;
  /** Points the customer earns per unit when this product is ordered (admin-set, 1 point = ৳1). */
  points: number;
  sold: number;
  specifications: { label: string; value: string }[];
  createdAt: Date;
  updatedAt: Date;
}

const ReviewSchema = new Schema<IReview>(
  {
    userName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String },
    comment: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ProductSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    sku: { type: String, trim: true, default: "" },
    description: { type: String, required: true },
    shortDescription: { type: String },
    price: { type: Number, required: true },
    comparePrice: { type: Number },
    priceTo: { type: Number },
    category: { type: String, required: true, index: true },
    subcategory: { type: String, index: true },
    brand: { type: String, index: true },
    images: { type: [String], default: [] },
    stock: { type: Number, default: 0 },
    variants: {
      type: [{ type: { type: String, enum: ["size", "color"] }, value: String }],
      default: [],
    },
    colors: {
      type: [{ name: String, hex: String }],
      default: [],
    },
    colorPrices: {
      type: [{ name: String, price: Number }],
      default: [],
    },
    sizes: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["in_stock", "pre_order", "sold_out"],
      default: "in_stock",
    },
    badge: {
      type: String,
      enum: ["sale", "hot", "new", null],
      default: null,
    },
    dealEndsAt: { type: Date },
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    reviews: { type: [ReviewSchema], default: [] },
    featured: { type: Boolean, default: false },
    bestSeller: { type: Boolean, default: false },
    isNewArrival: { type: Boolean, default: false },
    onSale: { type: Boolean, default: false },
    isHidden: { type: Boolean, default: false },
    points: { type: Number, default: 0 },
    sold: { type: Number, default: 0 },
    specifications: {
      type: [{ label: String, value: String }],
      default: [],
    },
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", description: "text", category: "text" });

export const Product: Model<IProduct> =
  mongoose.models.Product ?? mongoose.model<IProduct>("Product", ProductSchema);

/**
 * Customers must never see a product the admin hid. Spread into every
 * public product query (find, findOne, countDocuments) — or use as the
 * first $match stage in aggregations.
 */
export const VISIBLE_PRODUCT_FILTER = { isHidden: { $ne: true } };

export { CATEGORIES, FASHION_SUBCATEGORIES, BRANDS, APPAREL_SIZES, colorHex } from "@/lib/categories";
