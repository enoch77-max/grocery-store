"use client";

import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";

export type AdminCustomerRow = {
  id: number;
  name: string;
  email: string;
  role: string;
  marketingOptIn: boolean;
  createdAt: string;
  orderCount: number;
  lifetimeCents: number;
};

function escapeCsv(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export function CustomerDirectory({ rows }: { rows: AdminCustomerRow[] }) {
  const [query, setQuery] = useState("");
  const [onlyMarketing, setOnlyMarketing] = useState(false);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (onlyMarketing && !row.marketingOptIn) return false;
      if (!term) return true;
      return `${row.name} ${row.email} ${row.role}`.toLowerCase().includes(term);
    });
  }, [onlyMarketing, query, rows]);

  function exportCsv() {
    const header = ["Name", "Email", "Role", "Orders", "Lifetime USD", "Marketing Opt-In", "Joined"];
    const lines = visible.map((row) =>
      [
        escapeCsv(row.name),
        escapeCsv(row.email),
        escapeCsv(row.role),
        String(row.orderCount),
        (row.lifetimeCents / 100).toFixed(2),
        row.marketingOptIn ? "yes" : "no",
        row.createdAt.slice(0, 10),
      ].join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fresco-customers${onlyMarketing ? "-marketing" : ""}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name or email…"
          className="h-10 min-w-[200px] flex-1 rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand"
          aria-label="Search customers"
        />
        <button
          type="button"
          onClick={() => setOnlyMarketing((v) => !v)}
          aria-pressed={onlyMarketing}
          className={`press h-10 rounded-xl px-3.5 text-[12px] font-bold ${
            onlyMarketing ? "bg-brand text-white" : "border border-line bg-white text-ink"
          }`}
        >
          Opted-in only
        </button>
        <button
          type="button"
          onClick={exportCsv}
          className="press h-10 rounded-xl bg-ink px-4 text-[12px] font-bold text-cream hover:bg-brand-deep"
        >
          Export CSV ({visible.length})
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <table className="w-full text-left text-[12px]">
          <thead className="bg-cream/70 text-[10px] uppercase tracking-[0.08em] text-ink-soft">
            <tr>
              <th className="px-3 py-2 font-bold">Customer</th>
              <th className="px-3 py-2 font-bold">Orders</th>
              <th className="px-3 py-2 font-bold">Lifetime</th>
              <th className="hidden px-3 py-2 font-bold sm:table-cell">Marketing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {visible.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-2">
                  <p className="font-bold leading-tight">{row.name}</p>
                  <p className="text-[10.5px] text-ink-soft">{row.email}</p>
                  {row.role !== "customer" ? (
                    <span className="mt-0.5 inline-flex rounded-full bg-brand-soft px-1.5 text-[9px] font-bold uppercase text-brand-deep">
                      {row.role}
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2 font-semibold">{row.orderCount}</td>
                <td className="px-3 py-2 font-semibold">{formatMoney(row.lifetimeCents)}</td>
                <td className="hidden px-3 py-2 text-ink-soft sm:table-cell">
                  {row.marketingOptIn ? "Opted in" : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
