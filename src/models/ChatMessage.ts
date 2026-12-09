import mongoose, { Schema, type Document, type Model } from "mongoose";

/**
 * Live chat between a logged-in customer and the store (admin / staff with
 * the Live Chat section). One conversation per customer, keyed by their
 * account email — the customer only ever sees their own thread, the admin
 * sees every thread.
 */
export interface IChatMessage extends Document {
  userEmail: string;
  userName: string;
  sender: "customer" | "admin";
  senderName: string;
  text: string;
  readByAdmin: boolean;
  readByCustomer: boolean;
  createdAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    userEmail: { type: String, required: true, lowercase: true, index: true },
    userName: { type: String, default: "" },
    sender: { type: String, enum: ["customer", "admin"], required: true },
    senderName: { type: String, default: "" },
    text: { type: String, required: true, maxlength: 2000 },
    readByAdmin: { type: Boolean, default: false },
    readByCustomer: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const ChatMessage: Model<IChatMessage> =
  mongoose.models.ChatMessage ??
  mongoose.model<IChatMessage>("ChatMessage", ChatMessageSchema);
