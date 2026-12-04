/** Never log raw errors: DB/query errors can contain tokens, hashes or personal data. */
export function logFailure(scope: string, error: unknown) {
  console.error(scope, error instanceof Error ? error.name : "UnknownError");
}
