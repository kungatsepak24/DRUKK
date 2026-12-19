"use client";

import { useEffect, useState } from "react";

type Msg = { id: string; at: number; channel: "sms" | "email"; to: string; subject?: string; body: string; code?: string; link?: string };

export default function OutboxView() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/dev/outbox")
        .then((r) => r.json())
        .then((m: Msg[]) => alive && setMsgs(m))
        .catch(() => {});
    load();
    const id = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return (
    <main className="dr-room dr-room-umber min-h-screen px-6 pb-24 pt-32 md:px-[8vw]" data-tone="dark">
      <p className="text-[0.6rem] uppercase tracking-[0.45em] text-gold-light">Development only</p>
      <h1 className="font-royal mt-4 text-5xl uppercase italic text-ivory">Outbox</h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-ivory/60">Until an SMS and an email provider are set in .env.local, every code and email the site would send appears here instead. This page does not exist in production.</p>
      <ul className="mt-12 space-y-4">
        {msgs.length === 0 && <li className="text-ivory/50">Nothing sent yet.</li>}
        {msgs.map((m) => (
          <li key={m.id} className="border border-ivory/10 bg-black/20 p-5">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[0.62rem] uppercase tracking-[0.28em] text-ivory/50">
              <span className="text-gold-light">{m.channel}</span>
              <span>{m.to}</span>
              <span>{new Date(m.at).toLocaleTimeString()}</span>
            </div>
            {m.code && <p className="font-royal mt-3 text-4xl tracking-[0.2em] text-gold-light">{m.code}</p>}
            {m.subject && <p className="font-serif mt-3 text-xl text-ivory">{m.subject}</p>}
            {m.link && (
              <a href={m.link} className="dr-link mt-2 inline-block break-all text-sm text-gold-light">
                {m.link}
              </a>
            )}
            <pre className="mt-3 whitespace-pre-wrap font-sans text-[0.8rem] leading-relaxed text-ivory/60">{m.body}</pre>
          </li>
        ))}
      </ul>
    </main>
  );
}
