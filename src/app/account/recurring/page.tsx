"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AccountGate, AccountShell } from "@/components/account-shell";
import { useRecurring } from "@/features/recurring/hooks/use-recurring";
import { EmptyState, Notice, RecurringSkeleton } from "@/features/recurring/ui/primitives";
import { RecurringListCard, TimelineRow } from "@/features/recurring/ui/list-card";
import { DelaySheet } from "@/features/recurring/ui/delay-sheet";
import { EMPTY_LISTS, friendlyDate, friendlyError, friendlyTime } from "@/features/recurring/ui/copy";
import { seedBundles } from "@/features/catalog/data/bundles";
import { formatMoney } from "@/lib/format";
import { ArrowRightIcon, CalendarIcon, CheckIcon, PlusIcon, RefreshIcon } from "@/components/icons";

export default function RecurringListsPage() {
  return (
    <AccountGate>
      <AccountShell>
        <RecurringHome />
      </AccountShell>
    </AccountGate>
  );
}

function RecurringHome() {
  const { data, loading, busy, timeline, itemsFor, runsFor, actions, reload } = useRecurring();
  const [delayFor, setDelayFor] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeLists = data.lists.filter((list) => list.status !== "cancelled");
  const runningLists = activeLists.filter((list) => list.status === "active");
  const nextPlan = useMemo(
    () =>
      [...runningLists].sort((a, b) => {
        const at = a.nextRunAt ? new Date(a.nextRunAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bt = b.nextRunAt ? new Date(b.nextRunAt).getTime() : Number.MAX_SAFE_INTEGER;
        return at - bt;
      })[0] ?? null,
    [runningLists],
  );
  const nextPlanItems = nextPlan ? itemsFor(nextPlan.id) : [];
  const nextPlanTotal = nextPlanItems.reduce(
    (sum, item) => sum + (item.priceCents ?? item.priceAtCreationCents) * item.quantity,
    0,
  );

  const withNotice = async (run: Promise<{ ok: boolean }>, message: string) => {
    const result = await run;
    setNotice(result.ok ? message : friendlyError("We couldn't do that just now — nothing has changed."));
    window.setTimeout(() => setNotice(null), 4000);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] font-semibold leading-tight tracking-tight">
            Grocery rhythm
          </h1>
          <p className="mt-0.5 text-[12px] leading-relaxed text-ink-soft">
            Repeat the essentials. Review every order before it is placed.
          </p>
        </div>
        <Link
          href="/account/recurring/new"
          className="press flex h-10 shrink-0 items-center gap-1 rounded-full bg-brand-deep px-4 text-[12.5px] font-bold text-white hover:bg-brand"
        >
          <PlusIcon className="h-4 w-4" strokeWidth={2.4} /> New plan
        </Link>
      </div>

      {notice ? <Notice>{notice}</Notice> : null}
      {!data.gateway.configured ? (
        <Notice tone="warn">
          Automatic card charging isn&apos;t switched on for this store yet. You can still build and save
          lists — nothing will be charged.
        </Notice>
      ) : null}

      {!loading && nextPlan ? (
        <section className="rounded-2xl border border-brand/20 bg-brand-soft/40 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-deep">
              <CalendarIcon className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-brand">
                Next planned delivery
              </p>
              <p className="mt-0.5 text-[14px] font-extrabold text-ink">
                {nextPlan.nextRunAt ? `${friendlyDate(nextPlan.nextRunAt)} · ` : ""}
                {friendlyTime(nextPlan.localTime)}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-ink-soft">
                {nextPlan.name} · {nextPlanItems.length} product{nextPlanItems.length === 1 ? "" : "s"} ·{" "}
                {formatMoney(nextPlanTotal)}
              </p>
            </div>
            <Link
              href={`/account/recurring/${nextPlan.id}`}
              className="press inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-cream hover:bg-brand"
            >
              Review plan <ArrowRightIcon className="h-3 w-3" />
            </Link>
          </div>
        </section>
      ) : null}

      {loading ? (
        <RecurringSkeleton rows={2} />
      ) : activeLists.length === 0 ? (
        <EmptyState
          emoji="🔁"
          title={EMPTY_LISTS.title}
          body={EMPTY_LISTS.body}
          action={
            <Link
              href="/account/recurring/new"
              className="press flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[12.5px] font-bold text-white"
            >
              Create my first list <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {activeLists.map((list) => {
            const runs = runsFor(list.id);
            const nextRun =
              runs.find((run) => run.state === "held") ??
              runs.find((run) => run.state === "scheduled") ??
              runs[0];
            return (
              <RecurringListCard
                key={list.id}
                list={list}
                items={itemsFor(list.id)}
                nextRun={nextRun}
                busy={busy}
                onSkip={() =>
                  void withNotice(
                    actions.skip(list.id),
                    "Skipped the next delivery — back to normal after that.",
                  )
                }
                onResume={() =>
                  void withNotice(actions.resume(list.id), "Resumed. We'll deliver as usual next time.")
                }
                onPause={() => void withNotice(actions.pause(list.id), "Paused. Everything stays saved.")}
                onDelay={() => setDelayFor(list.id)}
              />
            );
          })}
        </div>
      )}

      {!loading && timeline.length ? (
        <section className="rounded-2xl border border-line/80 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <RefreshIcon className="h-3.5 w-3.5 text-brand" strokeWidth={2.2} /> Upcoming deliveries
            </h2>
            <button
              type="button"
              onClick={() => void reload()}
              className="press text-[11px] font-bold text-brand hover:underline"
            >
              Refresh
            </button>
          </div>
          <ol className="relative mt-3 border-l border-line/70 pl-0">
            {timeline.map((run) => {
              const list = data.lists.find((entry) => entry.id === run.listId);
              return (
                <TimelineRow
                  key={run.id}
                  run={run}
                  list={list}
                  onResolve={(action) =>
                    void withNotice(
                      actions.resolve(run.listId, run.id, action),
                      action === "continue_partial"
                        ? "We'll send the rest — thank you!"
                        : action === "wait"
                          ? "We'll try again next time."
                          : "Skipped this one. Your list is safe.",
                    )
                  }
                  onSkip={
                    list ? () => void withNotice(actions.skip(list.id), "Skipped that delivery.") : undefined
                  }
                  onDelay={list ? () => setDelayFor(list.id) : undefined}
                />
              );
            })}
          </ol>
        </section>
      ) : null}

      <section className="rounded-2xl border border-line/80 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] font-extrabold text-ink">Start from a bundle</p>
          <Link href="/offers#bundles" className="text-[10.5px] font-bold text-brand hover:underline">
            View bundles
          </Link>
        </div>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
          {seedBundles.slice(0, 3).map((bundle) => (
            <Link
              key={bundle.slug}
              href={`/account/recurring/new?name=${encodeURIComponent(bundle.title)}`}
              className="flex items-center gap-2 rounded-xl border border-line/60 p-2 text-left transition hover:border-brand/30 hover:bg-cream/50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bundle.imageUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10.5px] font-bold text-ink">{bundle.title}</span>
                <span className="text-[9.5px] text-ink-soft">
                  {bundle.itemSlugs.length} items · edit before saving
                </span>
              </span>
              <PlusIcon className="h-3 w-3 shrink-0 text-brand" />
            </Link>
          ))}
        </div>
        <p className="mt-2 text-[9.5px] text-ink-soft">
          Plan estimates use current item prices. One-off bundle discounts do not recur.
        </p>
      </section>

      <p className="flex items-start gap-1.5 px-1 text-[10px] leading-relaxed text-ink-soft">
        <CheckIcon className="mt-0.5 h-3 w-3 shrink-0 text-brand" /> Plans never charge unexpectedly. You stay
        in control of every delivery.
      </p>

      <DelaySheet
        open={delayFor !== null}
        busy={busy?.startsWith("delay:") ?? false}
        currentNext={data.lists.find((list) => list.id === delayFor)?.nextRunAt ?? null}
        onClose={() => setDelayFor(null)}
        onConfirm={(date) => {
          if (delayFor === null) return;
          void withNotice(actions.delay(delayFor, date), "Moved. We'll deliver on the day you picked.");
          setDelayFor(null);
        }}
      />
    </div>
  );
}
