import { z } from "zod";
import { HttpError, ValidationError } from "@/lib/api-errors";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(8, "Use at least 8 characters").max(128);
export const nameSchema = z.string().trim().min(2).max(120);
export const text = (max = 200) => z.string().max(max);
export const uuidSchema = z.string().uuid();
export const productIdSchema = z.number().int().positive();
export const quantitySchema = z.number().int().min(1).max(20);
export const cartTokenSchema = z.string().trim().min(6).max(128).regex(/^[A-Za-z0-9._:-]+$/);
export const itemSchema = z.object({ productId: productIdSchema, quantity: quantitySchema.optional() });
export const addressSchema = z.object({
  recipient: nameSchema,
  line1: z.string().trim().min(4).max(200),
  line2: text(200).optional(),
  city: z.string().trim().min(2).max(100),
  postcode: z.string().trim().min(3).max(20),
  label: text(30).optional(),
  phone: text(30).optional(),
  instructions: text(200).optional(),
  isDefault: z.boolean().optional(),
});
export const schemas = {
  login: z.object({ email: emailSchema, password: z.string().min(1).max(128), cartToken: cartTokenSchema.optional() }),
  register: z.object({ name: nameSchema, email: emailSchema, password: passwordSchema, phone: text(30).optional(), marketingOptIn: z.boolean().optional(), cartToken: cartTokenSchema.optional() }),
  forgot: z.object({ email: emailSchema }),
  reset: z.object({ token: z.string().min(32).max(128).regex(/^[a-f0-9]+$/), password: passwordSchema }),
  account: z.object({ name: nameSchema.optional(), email: emailSchema.optional(), phone: text(30).optional(), marketingOptIn: z.boolean().optional(), orderUpdatesEmail: z.boolean().optional(), orderUpdatesSms: z.boolean().optional(), notifyEmail: z.boolean().optional(), notifyWhatsapp: z.boolean().optional(), whatsappNumber: text(20).optional() }),
  password: z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }),
  deleteAccount: z.object({ password: z.string().min(1).max(128), confirm: z.string().optional() }),
  address: addressSchema,
  addressPatch: addressSchema.partial().extend({ id: z.number().int().positive(), setDefault: z.boolean().optional() }),
  saved: z.object({ slug: z.string().trim().min(1).max(150), action: z.enum(["add", "remove", "toggle"]).optional() }),
  cart: z.object({ productId: productIdSchema.optional(), quantity: z.number().int().min(0).max(20).optional(), items: z.array(itemSchema).min(1).max(200).optional(), cartToken: cartTokenSchema.optional(), baseline: z.array(itemSchema).max(200).optional() }).refine((b) => b.productId !== undefined || b.items !== undefined, "productId or items is required"),
  coupon: z.object({ code: z.string().trim().min(1).max(40), cartToken: cartTokenSchema.optional() }),
  order: z.object({ customerName: nameSchema, email: emailSchema, phone: text(30).optional(), address: z.string().trim().min(4).max(300), city: z.string().trim().min(2).max(100), postcode: z.string().trim().min(3).max(20), deliverySlot: text(60).optional(), paymentMethod: z.string().max(40).optional(), notes: text(400).optional(), checkoutId: z.string().min(8).max(100), cartToken: cartTokenSchema.optional() }),
  track: z.object({ orderNumber: z.string().trim().min(6).max(30), email: emailSchema }),
  paymentMethod: z.object({ gateway: z.enum(["stripe"]).optional(), gatewayCustomerToken: z.string().min(3).max(128), gatewayPaymentMethodToken: z.string().min(3).max(128), brand: text(30).optional(), last4: z.string().regex(/^\d{4}$/).optional(), expMonth: z.number().int().min(1).max(12).optional(), expYear: z.number().int().min(2020).max(2100).optional() }),
  list: z.object({ name: nameSchema, cadence: z.enum(["daily", "weekly", "monthly"]), localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), timezone: z.string().min(1).max(60), shortagePolicy: z.enum(["partial", "hold", "skip_item"]).default("partial"), paymentMethodId: z.number().int().positive(), items: z.array(itemSchema).min(1).max(200), consent: z.literal(true), anchorWeekday: z.number().int().min(0).max(6).optional(), anchorDay: z.number().int().min(1).max(31).optional(), addressLine1: z.string().min(4).max(200).optional(), addressCity: z.string().min(2).max(100).optional(), addressPostcode: z.string().min(3).max(20).optional() }),
  listAction: z.object({ action: z.enum(["pause", "resume", "cancel", "update"]), reason: text(300).optional(), name: nameSchema.optional(), cadence: z.enum(["daily", "weekly", "monthly"]).optional(), localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), timezone: z.string().min(1).max(60).optional(), shortagePolicy: z.enum(["partial", "hold", "skip_item"]).optional(), items: z.array(itemSchema).min(1).max(200).optional() }),
  delay: z.object({ until: z.string().datetime() }),
  resolve: z.object({ action: z.enum(["continue_partial", "wait", "cancel"]) }),
  override: z.object({ listId: z.number().int().positive(), runId: z.number().int().positive().optional(), action: z.enum(["pause", "resume", "cancel", "prioritize"]), priority: z.number().int().min(-100).max(100).optional(), reason: z.string().min(1).max(300) }),
  storeSettings: z.object({ storeOpen: z.boolean().optional(), announcement: text(90).optional(), supportEmail: emailSchema.optional(), deliveryFeeCents: z.number().int().min(0).max(50000).optional(), freeDeliveryThresholdCents: z.number().int().min(0).max(1000000).optional() }),
  // PATCH: every field is optional so a partial update is valid. Zod checks the
  // SHAPE here; the 1–3 day range and "at least one role" rules are business
  // rules the handler enforces with the documented 400 contract.
  recurringSettings: z.object({
    shortageLeadDays: z.number().int().optional(),
    alertRoles: z.array(z.string().max(40)).max(10).optional(),
  }),
  product: z.object({ id: z.number().int().positive().optional(), name: z.string().trim().min(2).max(120).optional(), brand: text(80).optional(), categorySlug: text(60).optional(), unit: text(60).optional(), priceCents: z.number().int().min(1).max(100000000).optional(), compareAtCents: z.number().int().min(0).max(100000000).nullable().optional(), imageUrl: z.string().max(500).optional(), description: text(5000).optional(), stock: z.number().int().min(0).max(100000).optional(), badge: text(40).optional(), isActive: z.boolean().optional(), popularity: z.number().int().min(0).max(100).optional() }),
  promo: z.object({ code: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_-]+$/), description: z.string().trim().min(3).max(120), kind: z.enum(["percent", "fixed", "delivery"]), percentOff: z.number().int().min(1).max(80).nullable().optional(), valueCents: z.number().int().min(100).max(100000).nullable().optional(), minSubtotalCents: z.number().int().min(0).max(1000000).default(0), active: z.boolean().optional() }),
  promoPatch: z.object({ id: z.number().int().positive(), active: z.boolean().optional(), description: z.string().trim().min(3).max(120).optional(), minSubtotalCents: z.number().int().min(0).max(1000000).optional() }),
  testHook: z.object({ action: z.string().max(50), outcome: z.enum(["success", "decline", "expired_card", "authentication_required", "network"]).optional(), productId: z.number().int().positive().optional(), stock: z.number().int().min(0).max(100000).optional(), listId: z.number().int().positive().optional(), listIds: z.array(z.number().int().positive()).max(100).optional(), nextRunAt: z.string().datetime().optional(), now: z.string().datetime().optional(), mode: z.string().max(30).optional(), params: z.record(z.string(), z.string()).optional(), email: emailSchema.optional(), role: z.string().max(30).optional() }),
};
export type InputFor<K extends keyof typeof schemas> = z.infer<(typeof schemas)[K]>;
/** Hard cap on an incoming JSON body (bytes). */
const MAX_BODY_BYTES = 64_000;

/**
 * Reads, size-limits and validates a JSON body BEFORE any business logic runs.
 *
 * Returns the parsed value on success and THROWS `ValidationError` /
 * `HttpError` on failure, so a route can never accidentally treat a rejected
 * body as valid. Wrappers convert those into safe JSON responses.
 */
export async function readJson<T = any>(
  request: Request,
  key: keyof typeof schemas,
): Promise<T> {
  const schema = schemas[key];
  if (!schema) throw new HttpError(500, "This endpoint is misconfigured.");

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    throw new HttpError(413, "That request is too large.", "BODY_TOO_LARGE");
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ValidationError({ _form: "Send valid JSON." }, "We couldn't read that request.", 400);
  }

  const result = schema.safeParse(value);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues.slice(0, 12)) {
      const name = String(issue.path[0] ?? "_form");
      fields[name] ??= issue.message;
    }
    throw new ValidationError(fields);
  }
  return result.data as T;
}