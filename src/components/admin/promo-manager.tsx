"use client";

import { useState } from "react";
import { useSession } from "@/components/session-provider";
import { formatMoney } from "@/lib/format";

export type AdminPromo = {
  id: number;
  code: string;
  description: string;
  kind: string;
  percentOff: number | null;
  valueCents: number | null;
  minSubtotalCents: number;
  active: boolean;
};

export function PromoManager({ initialPromos }: { initialPromos: AdminPromo[] }) {
  const { authFetch } = useSession();
  const [promos, setPromos] = useState(initialPromos);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<"percent" | "fixed" | "delivery">("percent");
  const [amount, setAmount] = useState("15");
  const [minSpend, setMinSpend] = useState("50");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function createPromo(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        description: description.trim(),
        kind,
        percentOff: kind === "percent" ? Math.round(Number(amount) || 0) : null,
        valueCents: kind === "fixed" ? Math.round((Number(amount) || 0) * 100) : null,
        minSubtotalCents: Math.max(0, Math.round((Number(minSpend) || 0) * 100)),
        active: true,
      };
      const response = await authFetch("/api/admin/promos", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string; data?: { promo: AdminPromo } };
      if (!response.ok || !data.ok || !data.data?.promo) throw new Error(data.error ?? "Could not create promo");
      setPromos((prev) => [...prev, data.data!.promo]);
      setCode("");
      setDescription("");
      setMessage(`Promo ${data.data.promo.code} is now live.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create promo");
    } finally {
      setBusy(false);
    }
  }

  async function togglePromo(promo: AdminPromo) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await authFetch("/api/admin/promos", {
        method: "PATCH",
        body: JSON.stringify({ id: promo.id, active: !promo.active }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string; data?: { promo: AdminPromo } };
      if (!response.ok || !data.ok || !data.data?.promo) throw new Error(data.error ?? "Update failed");
      setPromos((prev) => prev.map((item) => (item.id === promo.id ? data.data!.promo : item)));
      setMessage(`${promo.code} ${!promo.active ? "activated" : "paused"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function removePromo(promo: AdminPromo) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await authFetch(`/api/admin/promos?id=${promo.id}`, { method: "DELETE" });
      const data = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error ?? "Delete failed");
      setPromos((prev) => prev.filter((item) => item.id !== promo.id));
      setMessage(`${promo.code} deleted.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {message ? (
        <p className="rounded-xl bg-brand-soft/60 px-3 py-2 text-[12px] font-semibold text-brand-deep">
          {message}
        </p>
      ) : null}

      <section className="rounded-2xl border border-line bg-white p-4">
        <h2 className="text-[13px] font-bold">Create seasonal promo code</h2>
        <p className="mt-0.5 text-[11px] text-ink-soft">
          Active codes appear immediately on /offers and apply server-side in every cart.
        </p>
        <form onSubmit={createPromo} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="CYBER20"
            required
            maxLength={24}
            className="h-10 rounded-xl border border-line bg-cream/40 px-3 text-[13px] font-bold uppercase outline-none focus:border-brand focus:bg-white"
            aria-label="Promo code"
          />
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="20% off carts over $75"
            required
            maxLength={120}
            className="h-10 rounded-xl border border-line bg-cream/40 px-3 text-[13px] outline-none focus:border-brand focus:bg-white lg:col-span-2"
            aria-label="Promo description"
          />
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as "percent" | "fixed" | "delivery")}
            className="h-10 rounded-xl border border-line bg-cream/40 px-2.5 text-[13px] font-semibold outline-none focus:border-brand focus:bg-white"
            aria-label="Discount type"
          >
            <option value="percent">% off</option>
            <option value="fixed">$ off</option>
            <option value="delivery">Free delivery</option>
          </select>
          <input
            value={kind === "delivery" ? "0" : amount}
            onChange={(event) => setAmount(event.target.value)}
            disabled={kind === "delivery"}
            inputMode="decimal"
            placeholder={kind === "percent" ? "15 (%)" : "10 ($)"}
            className="h-10 rounded-xl border border-line bg-cream/40 px-3 text-[13px] outline-none focus:border-brand focus:bg-white disabled:opacity-50"
            aria-label="Discount value"
          />
          <input
            value={minSpend}
            onChange={(event) => setMinSpend(event.target.value)}
            inputMode="decimal"
            placeholder="Min $ (e.g. 50)"
            className="h-10 rounded-xl border border-line bg-cream/40 px-3 text-[13px] outline-none focus:border-brand focus:bg-white"
            aria-label="Minimum spend"
          />
          <button
            type="submit"
            disabled={busy}
            className="press h-10 rounded-full bg-brand px-4 text-[12.5px] font-bold text-white hover:bg-brand-deep disabled:opacity-60 sm:col-span-2 lg:col-span-6"
          >
            {busy ? "Saving…" : "Launch promo code"}
          </button>
        </form>
      </section>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-cream/70 text-[10px] uppercase tracking-[0.08em] text-ink-soft">
            <tr>
              <th className="px-3 py-2 font-bold">Code</th>
              <th className="px-3 py-2 font-bold">Discount</th>
              <th className="hidden px-3 py-2 font-bold sm:table-cell">Min spend</th>
              <th className="px-3 py-2 font-bold">Live</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {promos.map((promo) => (
              <tr key={promo.id} className={promo.active ? "" : "bg-cream/40"}>
                <td className="px-3 py-2.5">
                  <p className="font-mono text-[13px] font-extrabold text-ink">{promo.code}</p>
                  <p className="text-[11px] text-ink-soft">{promo.description}</p>
                </td>
                <td className="px-3 py-2.5 font-bold text-brand-deep">
                  {promo.kind === "percent"
                    ? `${promo.percentOff ?? 0}% off`
                    : promo.kind === "delivery"
                      ? "Free delivery"
                      : formatMoney(promo.valueCents ?? 0)}
                </td>
                <td className="hidden px-3 py-2.5 text-ink-soft sm:table-cell">
                  {promo.minSubtotalCents > 0 ? formatMoney(promo.minSubtotalCents) : "None"}
                </td>
                <td className="px-3 py-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void togglePromo(promo)}
                    className={`press h-7 w-12 rounded-full text-[10px] font-bold ${
                      promo.active ? "bg-brand text-white" : "bg-cream-deep text-ink-soft"
                    }`}
                    aria-pressed={promo.active}
                  >
                    {promo.active ? "On" : "Off"}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removePromo(promo)}
                    className="press rounded-full border border-line px-3 py-1 text-[11px] font-bold text-ink-soft hover:border-clay hover:text-clay"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
