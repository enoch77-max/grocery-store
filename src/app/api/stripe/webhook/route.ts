import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, paymentMethods, recurringRuns, stripeEvents } from "@/db/schema";
import { logFailure } from "@/lib/safe-log";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook not configured" }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 1000000) return Response.json({ error: "Payload too large" }, { status: 413 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Missing signature" }, { status: 400 });
  let event: Stripe.Event;
  try {
    event = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder").webhooks.constructEvent(raw, signature, secret);
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }
  try {
    await db.transaction(async (tx) => {
      const inserted = await tx.insert(stripeEvents).values({ id: event.id, type: event.type, payload: raw }).onConflictDoNothing().returning({ id: stripeEvents.id });
      if (!inserted.length) return;
      const object = event.data.object as { id?: string; payment_intent?: string };
      if (event.type === "payment_method.detached" || event.type === "payment_method.updated") {
        if (object.id) await tx.delete(paymentMethods).where(eq(paymentMethods.gatewayPaymentMethodToken, object.id));
      }
      if (event.type === "payment_intent.payment_failed") {
        await tx.update(recurringRuns).set({ failureCode: "bank_rejected", failureMessage: "The bank rejected this payment.", updatedAt: new Date() }).where(eq(recurringRuns.chargeToken, object.id ?? ""));
      }
      if (["charge.refunded", "charge.dispute.created", "payment_method.detached", "payment_intent.payment_failed"].includes(event.type)) {
        await tx.insert(auditLogs).values({ actorId: null, action: `stripe.${event.type}`, entity: "payment", entityId: object.payment_intent ?? object.id ?? event.id, detail: `Verified Stripe event ${event.id}; review in the Stripe dashboard.` });
      }
    });
    return Response.json({ received: true });
  } catch {
    logFailure("stripe webhook failed", new Error("transaction failed"));
    return Response.json({ error: "Retry delivery" }, { status: 500 });
  }
}
