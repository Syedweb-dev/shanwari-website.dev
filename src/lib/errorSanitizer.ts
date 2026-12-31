/**
 * Sanitizes database/PostgREST error messages so internal schema details
 * (UUID syntax hints, PGRST codes, table/column names) are never exposed
 * directly to end users. (Security Audit Fix M6)
 */
export function sanitizeDbError(
  rawMessage: string | undefined | null,
  fallback = "Request could not be completed. Please try again."
): string {
  if (!rawMessage) return fallback;
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("pgrst") ||
    lower.includes("invalid input syntax") ||
    lower.includes("violates foreign key") ||
    lower.includes("relation ") ||
    lower.includes("column ") ||
    lower.includes("function ") ||
    lower.includes("schema cache")
  ) {
    return fallback;
  }

  return rawMessage;
}
