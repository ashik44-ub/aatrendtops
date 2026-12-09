"use client";

import { useEffect, useRef, useState } from "react";
import LoadingSpinner from "@/components/LoadingSpinner";

interface Conversation {
  userEmail: string;
  userName: string;
  lastText: string;
  lastSender: string;
  lastAt: string;
  unread: number;
}

interface ChatMsg {
  id: string;
  sender: string;
  senderName: string;
  text: string;
  createdAt: string;
}

/**
 * Admin → Live Chat: every customer's chat thread in one inbox. Pick a
 * conversation on the left, reply on the right. Staff (administration)
 * users see this page only when the admin gave them the Live Chat section
 * in Admin → Users & Roles.
 */
export default function AdminLiveChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);

  // Conversation list, refreshed so a new customer message appears.
  useEffect(() => {
    const load = () => {
      fetch("/api/chat/messages?list=1")
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.conversations)) setConversations(d.conversations);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    };
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  // Selected thread, refreshed while open (opening marks it read).
  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    const load = () => {
      fetch(`/api/chat/messages?user=${encodeURIComponent(selected)}`)
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.messages)) setMessages(d.messages);
        })
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [selected]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, selected]);

  const send = async () => {
    const value = text.trim();
    if (!value || !selected || sending) return;
    setSending(true);
    setText("");
    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value, userEmail: selected }),
      });
      const d = await res.json();
      if (res.ok && d.message) setMessages((prev) => [...prev, d.message]);
    } catch {
      /* the next poll picks the message up if it went through */
    } finally {
      setSending(false);
    }
  };

  const current = conversations.find((c) => c.userEmail === selected);

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <h1 className="text-2xl font-black">💬 Live Chat</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Messages from logged-in customers. Reply here — the customer sees it in the chat button on the store.
      </p>

      {conversations.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-zinc-100 bg-white p-10 text-center shadow-sm">
          <p className="text-lg font-bold">No chats yet</p>
          <p className="mt-1 text-sm text-zinc-500">
            When a logged-in customer writes from the chat button on the store, their conversation shows up here.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
          {/* Conversation list */}
          <div className={`space-y-2 ${selected ? "hidden lg:block" : ""}`}>
            {conversations.map((c) => (
              <button
                key={c.userEmail}
                onClick={() => setSelected(c.userEmail)}
                className={`w-full rounded-2xl border p-4 text-left shadow-sm ${
                  selected === c.userEmail ? "border-orange-500 bg-orange-50" : "border-zinc-100 bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold">{c.userName || c.userEmail}</p>
                  {c.unread > 0 && (
                    <span className="shrink-0 rounded-full bg-orange-600 px-2 py-0.5 text-xs font-bold text-white">
                      {c.unread}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-zinc-500">{c.userEmail}</p>
                <p className="mt-1 truncate text-sm text-zinc-600">
                  {c.lastSender === "admin" ? "You: " : ""}
                  {c.lastText}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">{c.lastAt ? new Date(c.lastAt).toLocaleString() : ""}</p>
              </button>
            ))}
          </div>

          {/* Thread */}
          <div className={`flex h-[32rem] flex-col overflow-hidden rounded-2xl border border-zinc-100 bg-white shadow-sm ${selected ? "" : "hidden lg:flex"}`}>
            {selected ? (
              <>
                <div className="flex items-center justify-between border-b px-4 py-3">
                  <div>
                    <p className="text-sm font-bold">{current?.userName || selected}</p>
                    <p className="text-xs text-zinc-500">{selected}</p>
                  </div>
                  <button onClick={() => setSelected(null)} className="rounded-full border px-3 py-1 text-xs font-bold lg:hidden">
                    ← All chats
                  </button>
                </div>
                <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto bg-zinc-50 px-3 py-3">
                  {messages.length === 0 ? (
                    <p className="py-10 text-center text-sm text-zinc-500">No messages in this conversation yet.</p>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className={`flex ${m.sender === "admin" ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                            m.sender === "admin" ? "bg-orange-600 text-white" : "bg-white text-zinc-800 shadow-sm"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.text}</p>
                          <p className={`mt-1 text-right text-[10px] ${m.sender === "admin" ? "text-orange-200" : "text-zinc-400"}`}>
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
                    placeholder="Reply to the customer…"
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
            ) : (
              <p className="m-auto text-sm text-zinc-500">Pick a conversation on the left to read and reply.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
