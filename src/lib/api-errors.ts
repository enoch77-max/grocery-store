/**
 * Single error convention for every API route.
 *
 * Handlers THROW typed errors; they never hand back a raw `Response` that a
 * wrapper must remember to pass through. Wrappers funnel everything into
 * `handleApiError`, which is fail-closed: an unrecognised error becomes a 500
 * with a generic message, never a stack trace, SQL fragment or secret.
 */

/** Invalid request body / query. Carries per-field messages for the UI. */
export class ValidationError extends Error {
  readonly fields: Record<string, string>;
  readonly status: number;
  constructor(fields: Record<string, string>, message = "Please check the highlighted fields", status = 422) {
    super(message);
    this.name = "ValidationError";
    this.fields = fields;
    this.status = status;
  }
}

/** Authentication or authorisation failure. */
export class AuthError extends Error {
  readonly status: number;
  constructor(status = 401, message = status === 403 ? "You don't have access to that." : "Please sign in") {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

/** A safe, user-visible failure with an explicit status. */
export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

/** Cross-site request (CSRF) rejection. */
export function originRejected() {
  return new HttpError(403, "This request must come from this site.", "ORIGIN_REJECTED");
}

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** Shapes any thrown value into a safe JSON response. Never leaks internals. */
export function handleApiError(error: unknown, scope = "api"): Response {
  if (error instanceof ValidationError) {
    return Response.json(
      { ok: false, error: error.message, errors: error.fields, fields: error.fields },
      { status: error.status, headers: NO_STORE },
    );
  }
  if (error instanceof AuthError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status, headers: NO_STORE });
  }
  if (error instanceof HttpError) {
    return Response.json(
      { ok: false, error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status, headers: NO_STORE },
    );
  }
  // Anything else is an internal fault: log the class name only.
  console.error(`${scope} failed`, error instanceof Error ? error.name : "UnknownError");
  return Response.json(
    { ok: false, error: "Something went wrong on our side. Please try again." },
    { status: 500, headers: NO_STORE },
  );
}
