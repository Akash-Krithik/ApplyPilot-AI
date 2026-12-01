"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { sendChatAction } from "./actions";

export interface ChatItem {
  id: string;
  role: "user" | "assistant";
  body: string;
  channel: "WEB" | "WHATSAPP";
}

const SUGGESTIONS = [
  "What jobs can I apply to?",
  "Find new jobs for me",
  "How many free applications do I have left?",
  "Show my applications",
];

/** Turn plain URLs into links; everything else stays text (no HTML injection). */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} className="break-all underline" target={p.includes("/dashboard") ? undefined : "_blank"} rel="noopener noreferrer">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function Chat({ initial }: { initial: ChatItem[] }) {
  const [items, setItems] = useState<ChatItem[]>(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => bottom.current?.scrollIntoView({ block: "end" }), [items, pending]);

  const send = (msg: string) => {
    const t = msg.trim();
    if (!t || pending) return;
    setError(null);
    setText("");
    setItems((xs) => [...xs, { id: `u${Date.now()}`, role: "user", body: t, channel: "WEB" }]);
    start(async () => {
      const res = await sendChatAction(t);
      if ("error" in res) setError(res.error);
      else setItems((xs) => [...xs, { id: `a${Date.now()}`, role: "assistant", body: res.reply, channel: "WEB" }]);
    });
  };

  return (
    <div className="flex h-[min(70vh,640px)] flex-col rounded-lg border border-current/10">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {items.length === 0 && (
          <div className="space-y-3 text-sm opacity-80">
            <p>Hi! I can find jobs you qualify for, tailor your resume, and keep track of your applications. Try:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-current/20 px-3 py-1 text-xs hover:bg-current/10">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {items.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                m.role === "user" ? "bg-current/10" : "border border-current/10"
              }`}
            >
              <Linkified text={m.body} />
              {m.channel === "WHATSAPP" && <span className="mt-1 block text-[10px] opacity-50">via WhatsApp</span>}
            </div>
          </div>
        ))}
        {pending && <p className="text-xs opacity-60">Thinking…</p>}
        <div ref={bottom} />
      </div>
      {error && <p className="border-t border-current/10 px-4 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <form
        className="flex gap-2 border-t border-current/10 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          id="chat-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask about jobs, your resume or applications…"
          maxLength={2000}
          className="min-w-0 flex-1 rounded-md border border-current/20 bg-transparent px-3 py-2 text-sm focus:border-current/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending || !text.trim()}
          className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
          style={{ background: "var(--foreground)", color: "var(--background)" }}
        >
          Send
        </button>
      </form>
    </div>
  );
}
