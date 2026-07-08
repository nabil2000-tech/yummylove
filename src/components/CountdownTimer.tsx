import { useEffect, useState } from "react";

export default function CountdownTimer({ targetIso }: { targetIso?: string }) {
  // Default target: 5 days from first mount, persisted in localStorage so countdown is real
  const [target] = useState<number>(() => {
    if (targetIso) return new Date(targetIso).getTime();
    const stored = localStorage.getItem("flashSaleTarget");
    if (stored) {
      const t = Number(stored);
      if (t > Date.now()) return t;
    }
    const t = Date.now() + 5 * 24 * 60 * 60 * 1000;
    localStorage.setItem("flashSaleTarget", String(t));
    return t;
  });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, target - now);
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);

  const Cell = ({ v, l }: { v: number; l: string }) => (
    <div className="flex flex-col items-center bg-black rounded-xl px-3 md:px-4 py-2 min-w-[58px] md:min-w-[72px] shadow-lg border border-white/10">
      <span className="font-display font-bold text-2xl md:text-3xl text-white tabular-nums">
        {String(v).padStart(2, "0")}
      </span>
      <span className="text-[10px] uppercase tracking-wider text-pink-300">{l}</span>
    </div>
  );

  return (
    <div className="flex gap-2 md:gap-3 justify-center bg-black/80 p-3 rounded-2xl inline-flex mx-auto">
      <Cell v={d} l="Days" />
      <Cell v={h} l="Hours" />
      <Cell v={m} l="Min" />
      <Cell v={s} l="Sec" />
    </div>
  );
}
