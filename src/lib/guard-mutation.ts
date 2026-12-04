import { handleApiError, originRejected } from "@/lib/api-errors";
import { originAllowed } from "@/lib/request-context";

/**
 * Routes that authenticate by a verified provider signature instead of an
 * Origin header — Stripe calls these server-to-server and sends no browser
 * Origin, so a CSRF/origin check would reject every legitimate webhook.
 */
const SIGNATURE_AUTHENTICATED = new Set(["/api/stripe/webhook"]);

/**
 * The single entry point for every state-changing route.
 *
 * Wrapping is mandatory and does two jobs:
 *  1. Reject cross-site requests (CSRF). Same-origin, configured site origins
 *     and the request's own host are allowed; a `null` or foreign Origin is not.
 *  2. Convert anything the handler throws into a safe JSON response, so an
 *     unexpected error can never leak a stack trace, SQL or a secret — and can
 *     never be mistaken for success.
 *
 * GET handlers are intentionally not wrapped: they must stay cacheable and free
 * of Origin requirements for same-origin navigation and prefetch.
 */
export function guardMutation<Args extends unknown[], R>(
  handler: (...args: Args) => Promise<Response>,
  scope = "api",
): (...args: Args) => Promise<Response> {
  return async function guarded(...args: Args): Promise<Response> {
    const request = args[0] as Request;
    try {
      const path = new URL(request.url).pathname;
      if (!SIGNATURE_AUTHENTICATED.has(path) && !originAllowed(request)) {
        throw originRejected();
      }
      return await handler(...args);
    } catch (error) {
      return handleApiError(error, scope);
    }
  };
}
