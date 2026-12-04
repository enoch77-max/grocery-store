"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StarIcon } from "@/components/icons";
import { useSession } from "@/components/session-provider";

type Review = {
  id: number;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
  author: string;
};

type Payload = {
  reviews: Review[];
  total: number;
  average: number | null;
  signedIn: boolean;
  canReview: boolean;
  mine: { rating: number; title: string; body: string } | null;
};

function Stars({ value, className = "h-3 w-3" }: { value: number; className?: string }) {
  return (
    <div className="flex items-center gap-0.5 text-amber" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon key={star} className={`${className} ${star <= Math.round(value) ? "" : "text-line"}`} />
      ))}
    </div>
  );
}

function when(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Product reviews.
 *
 * Only customers who actually bought the product can write one (enforced by the
 * API), so every row shown here is a real purchase. The panel is honest about
 * the empty state instead of inventing quotes: buyers get the form, everyone
 * else gets the reason they cannot post yet.
 */
export function ProductReviews({ slug }: { slug: string }) {
  const { user } = useSession();
  const [data, setData] = useState<Payload | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/products/${slug}/reviews`, { cache: "no-store" });
      const payload = (await response.json()) as Payload;
      setData(payload);
      if (payload.mine) {
        setRating(payload.mine.rating);
        setTitle(payload.mine.title);
        setBody(payload.mine.body);
      }
    } catch {
      setData(null);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (body.trim().length < 10) {
      setError("Tell us a little more — at least 10 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/products/${slug}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, title, body }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "We couldn't save that review.");
        return;
      }
      setMessage("Thanks — your review is live.");
      setOpen(false);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const reviews = data?.reviews ?? [];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Stars value={data?.average ?? 0} />
          <span className="text-[11px] font-bold text-ink">
            {data?.average ? data.average.toFixed(1) : "—"}
          </span>
          <span className="text-[10.5px] text-ink-soft">
            {data?.total ? `${data.total} written review${data.total === 1 ? "" : "s"}` : "No written reviews yet"}
          </span>
        </div>
        {data?.canReview || data?.mine ? (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="press rounded-full border border-line px-2.5 py-1 text-[10.5px] font-bold text-ink hover:border-brand hover:text-brand"
          >
            {data.mine ? "Edit your review" : "Write a review"}
          </button>
        ) : null}
      </div>

      {!data ? (
        <p className="rounded-xl border border-line/70 bg-cream/40 p-2.5 text-[11px] text-ink-soft">
          Loading reviews…
        </p>
      ) : null}

      {open ? (
        <form onSubmit={submit} className="rounded-xl border border-line/70 bg-cream/40 p-2.5">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
                aria-pressed={rating === star}
                onClick={() => setRating(star)}
                className="press p-0.5"
              >
                <StarIcon className={`h-5 w-5 ${star <= rating ? "text-amber" : "text-line"}`} />
              </button>
            ))}
          </div>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={80}
            placeholder="Headline (optional)"
            className="mt-2 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11.5px] outline-none focus:border-brand"
          />
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={1200}
            rows={3}
            placeholder="How was the quality, freshness and packaging?"
            className="mt-1.5 w-full rounded-lg border border-line bg-white p-2.5 text-[11.5px] outline-none focus:border-brand"
          />
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-[9.5px] text-ink-soft">Posted as {user?.name ?? "you"} · verified purchase</span>
            <button
              type="submit"
              disabled={busy}
              className="press h-8 rounded-full bg-ink px-3 text-[11px] font-bold text-cream hover:bg-brand-deep disabled:opacity-60"
            >
              {busy ? "Saving…" : data?.mine ? "Update review" : "Post review"}
            </button>
          </div>
          {error ? <p className="mt-1.5 text-[10.5px] font-semibold text-clay">{error}</p> : null}
        </form>
      ) : null}

      {message ? <p className="text-[10.5px] font-semibold text-brand">{message}</p> : null}

      {reviews.length ? (
        <div className="max-h-[280px] space-y-2 overflow-y-auto pr-0.5">
          {reviews.map((review) => (
            <div key={review.id} className="rounded-xl border border-line/70 bg-cream/40 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-[11px] font-bold text-ink">
                  {review.title || "Verified purchase"}
                </p>
                <Stars value={review.rating} className="h-2.5 w-2.5" />
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">{review.body}</p>
              <p className="mt-1 text-[9.5px] font-semibold text-ink-soft">
                {review.author}
                {review.verifiedPurchase ? " · verified purchase" : ""} · {when(review.createdAt)}
              </p>
            </div>
          ))}
        </div>
      ) : data && data.total === 0 ? (
        <p className="rounded-xl border border-line/70 bg-cream/40 p-2.5 text-[11px] leading-relaxed text-ink-soft">
          No written reviews for this product yet.{" "}
          {!data.signedIn ? (
            <>
              <Link href="/login" className="font-bold text-brand hover:underline">
                Sign in
              </Link>{" "}
              to review the products you have bought.
            </>
          ) : data.canReview ? (
            "You have bought this — be the first to review it."
          ) : (
            "Reviews open once this product is in one of your orders."
          )}
        </p>
      ) : null}
    </div>
  );
}
