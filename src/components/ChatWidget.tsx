"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";

interface ChatMsg {
  id: string;
  sender: string;
  senderName: string;
  text: string;
  createdAt: string;
}

/**
 * Live chat — a floating button (bottom-right, above the mobile bottom
 * nav) that opens a chat panel with the store. Everyone sees the button,
 * but only logged-in customers can send messages: guests get a sign-in
 * prompt instead of the chat. Admin/staff accounts see nothing here
 * (they answer from Admin → Live Chat instead).
 * Polls every 8s while open; while closed it checks every 30s for unread
 * admin replies and shows the count on the button.
 */
export default function ChatWidget() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const isGuest = status !== "authenticated";
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const load = async (markRead: boolean) => {
    try {
      const res = await fetch(`/api/chat/messages${markRead ? "?markRead=1" : ""}`);
      const d = await res.json();
      if (res.ok && Array.isArray(d.messages)) setMessages(d.messages);
      if (typeof d.unread === "number") setUnread(d.unread);
    } catch {
      /* offline for a moment — the next poll retries */
    }
  };

  // Poll: fast while the panel is open, slow while closed (unread badge).
  useEffect(() => {
    if (status !== "authenticated" || role === "admin" || role === "administration") return;
    load(open);
    const t = setInterval(() => load(open), open ? 8000 : 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, role, open]);

  // Keep the latest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  // Admin/staff answer from Admin → Live Chat, so they get no button here.
  // Everyone else (logged-in customers AND guests) sees it.
  if (role === "admin" || role === "administration") return null;

  const send = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setText("");
    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
      });
      const d = await res.json();
      if (res.ok && d.message) setMessages((prev) => [...prev, d.message]);
      else load(true);
    } catch {
      load(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Chat with us"
        className="fixed bottom-24 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-orange-600 text-2xl text-white shadow-lg hover:bg-orange-700 md:bottom-6 md:right-6"
      >
        {open ? "✕" : "💬"}
        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed bottom-40 right-4 z-50 flex h-[28rem] max-h-[70vh] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-zinc-100 bg-white shadow-2xl md:bottom-24 md:right-6">
          <div className="flex items-center justify-between bg-zinc-900 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-bold">💬 Chat with us</p>
              <p className="text-xs text-zinc-400">We usually reply within a few hours</p>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full px-2 py-1 text-lg hover:bg-zinc-700">
              ✕
            </button>
          </div>

          {isGuest ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-zinc-50 px-6 py-8 text-center">
              <p className="text-4xl">🔒</p>
              <p className="font-bold text-zinc-900">Log in to chat with us</p>
              <p className="text-sm text-zinc-500">
                Please sign in to send messages to the store — we&apos;ll reply here.
              </p>
              <Link
                href={`/login?callbackUrl=${encodeURIComponent(pathname ?? "/")}`}
                className="rounded-full bg-orange-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
              >
                Sign In
              </Link>
            </div>
          ) : (
            <>
              <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto bg-zinc-50 px-3 py-3">
                {messages.length === 0 ? (
                  <p className="py-10 text-center text-sm text-zinc-500">
                    Hi! Ask us anything about an order, a product or delivery — we&apos;ll reply here.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`flex ${m.sender === "customer" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                          m.sender === "customer" ? "bg-orange-600 text-white" : "bg-white text-zinc-800 shadow-sm"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        <p className={`mt-1 text-right text-[10px] ${m.sender === "customer" ? "text-orange-200" : "text-zinc-400"}`}>
                          {new Date(m.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2 border-t p-3">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") send();
                  }}
                  placeholder="Type your message…"
                  className="w-full rounded-full border px-4 py-2 text-sm outline-none focus:border-orange-500"
                />
                <button
                  onClick={send}
                  disabled={sending || !text.trim()}
                  className="shrink-0 rounded-full bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
