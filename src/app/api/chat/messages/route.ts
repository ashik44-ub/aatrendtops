import { NextResponse } from "next/server";
import { getAuthContext, requireSection } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { ChatMessage } from "@/models/ChatMessage";
import { User } from "@/models/User";

export const dynamic = "force-dynamic";

const toPlain = (m: Record<string, unknown>) => ({
  id: String(m._id),
  userEmail: m.userEmail as string,
  userName: (m.userName as string) || "",
  sender: m.sender as string,
  senderName: (m.senderName as string) || "",
  text: m.text as string,
  createdAt: m.createdAt ? new Date(m.createdAt as string).toISOString() : "",
});

function displayName(email: string, name?: string | null): string {
  const n = (name ?? "").trim();
  if (n) return n;
  return email.split("@")[0] || email;
}

/**
 * GET — three shapes, by who is asking:
 * - customer: their own thread (?markRead=1 marks the admin's replies read).
 * - admin / staff with the Live Chat section: ?list=1 gives every
 *   conversation (latest message + unread count each); ?user=<email> gives
 *   that thread and marks the customer's messages read.
 */
export async function GET(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    await connectDB();
    const url = new URL(req.url);
    const isStaff = await requireSection("live-chat");

    if (isStaff) {
      if (url.searchParams.get("list") === "1") {
        const rows = await ChatMessage.aggregate([
          { $sort: { createdAt: -1 } },
          {
            $group: {
              _id: "$userEmail",
              userName: { $first: "$userName" },
              lastText: { $first: "$text" },
              lastSender: { $first: "$sender" },
              lastAt: { $first: "$createdAt" },
              unread: {
                $sum: { $cond: [{ $and: [{ $eq: ["$sender", "customer"] }, { $eq: ["$readByAdmin", false] }] }, 1, 0] },
              },
            },
          },
          { $sort: { lastAt: -1 } },
        ]);
        return NextResponse.json({
          conversations: rows.map((r) => ({
            userEmail: r._id as string,
            userName: (r.userName as string) || "",
            lastText: r.lastText as string,
            lastSender: r.lastSender as string,
            lastAt: r.lastAt ? new Date(r.lastAt as string).toISOString() : "",
            unread: r.unread as number,
          })),
        });
      }
      const userEmail = (url.searchParams.get("user") ?? "").toLowerCase().trim();
      if (!userEmail) return NextResponse.json({ error: "Customer email is required." }, { status: 400 });
      const messages = await ChatMessage.find({ userEmail }).sort({ createdAt: 1 }).limit(200).lean();
      await ChatMessage.updateMany(
        { userEmail, sender: "customer", readByAdmin: false },
        { $set: { readByAdmin: true } }
      );
      return NextResponse.json({ messages: messages.map((m) => toPlain(m as unknown as Record<string, unknown>)) });
    }

    // Customer: only their own thread, keyed by the signed-in email.
    const email = ctx.email.toLowerCase();
    const messages = await ChatMessage.find({ userEmail: email }).sort({ createdAt: 1 }).limit(200).lean();
    if (url.searchParams.get("markRead") === "1") {
      await ChatMessage.updateMany(
        { userEmail: email, sender: "admin", readByCustomer: false },
        { $set: { readByCustomer: true } }
      );
    }
    const unread = await ChatMessage.countDocuments({ userEmail: email, sender: "admin", readByCustomer: false });
    return NextResponse.json({ messages: messages.map((m) => toPlain(m as unknown as Record<string, unknown>)), unread });
  } catch (e) {
    console.error("chat get error", e);
    return NextResponse.json({ error: "Failed to load chat." }, { status: 500 });
  }
}

/**
 * POST { text, userEmail? } — customer sends to their own thread; admin /
 * staff with the Live Chat section sends to the given customer's thread.
 */
export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const text = String(body.text ?? "").trim().slice(0, 2000);
    if (!text) return NextResponse.json({ error: "Write a message first." }, { status: 400 });
    await connectDB();

    const staff = await requireSection("live-chat");
    if (staff) {
      const userEmail = String(body.userEmail ?? "").toLowerCase().trim();
      if (!userEmail) return NextResponse.json({ error: "Customer email is required." }, { status: 400 });
      const target = await User.findOne({ email: userEmail }).select("name").lean();
      const msg = await ChatMessage.create({
        userEmail,
        userName: displayName(userEmail, (target as { name?: string } | null)?.name),
        sender: "admin",
        senderName: "aatrend Support",
        text,
        readByAdmin: true,
        readByCustomer: false,
      });
      return NextResponse.json({ message: toPlain(msg.toObject() as unknown as Record<string, unknown>) });
    }

    const email = ctx.email.toLowerCase();
    const me = await User.findOne({ email }).select("name").lean();
    const msg = await ChatMessage.create({
      userEmail: email,
      userName: displayName(email, (me as { name?: string } | null)?.name ?? (ctx.session?.user?.name as string | undefined)),
      sender: "customer",
      senderName: displayName(email, (me as { name?: string } | null)?.name ?? (ctx.session?.user?.name as string | undefined)),
      text,
      readByAdmin: false,
      readByCustomer: true,
    });
    return NextResponse.json({ message: toPlain(msg.toObject() as unknown as Record<string, unknown>) });
  } catch (e) {
    console.error("chat post error", e);
    return NextResponse.json({ error: "Failed to send message." }, { status: 500 });
  }
}
