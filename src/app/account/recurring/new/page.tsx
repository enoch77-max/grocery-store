"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AccountGate, AccountShell } from "@/components/account-shell";
import { useRecurring } from "@/features/recurring/hooks/use-recurring";
import { ListForm } from "@/features/recurring/ui/list-form";
import { RecurringSkeleton } from "@/features/recurring/ui/primitives";
import { ChevronLeftIcon } from "@/components/icons";

export default function NewRecurringListPage() {
  return (
    <AccountGate>
      <AccountShell>
        <Suspense fallback={<RecurringSkeleton rows={3} />}>
          <NewList />
        </Suspense>
      </AccountShell>
    </AccountGate>
  );
}

function NewList() {
  const { data, loading } = useRecurring();
  const params = useSearchParams();
  const initialName = params.get("name")?.trim() || undefined;

  return (
    <div className="space-y-3">
      <Link
        href="/account/recurring"
        className="press inline-flex items-center gap-1 text-[11.5px] font-bold text-ink-soft hover:text-brand"
      >
        <ChevronLeftIcon className="h-3.5 w-3.5" /> Grocery rhythm
      </Link>
      <div>
        <h1 className="font-display text-[22px] font-semibold leading-tight tracking-tight">
          New grocery plan
        </h1>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
          Pick your regulars once. We&apos;ll bring them on the day and time you choose.
        </p>
      </div>

      {loading ? (
        <RecurringSkeleton rows={3} />
      ) : (
        <ListForm mode="create" gateway={data.gateway} initialName={initialName} />
      )}
    </div>
  );
}
