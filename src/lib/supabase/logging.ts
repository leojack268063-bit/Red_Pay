type SupabaseErrorDetails = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

export function logSupabaseError(context: string, error: unknown) {
  const details = (error && typeof error === "object" ? error : {}) as SupabaseErrorDetails;
  const message = details.message ?? String(error);
  const errorInfo = {
    code: details.code,
    message,
    details: details.details,
    hint: details.hint,
  };

  console.error(`[Supabase] ${context}`, errorInfo);

  const missingColumn =
    message.match(/column\s+["']?([\w.]+)["']?\s+does not exist/i)?.[1] ??
    message.match(/could not find the ['"]([^'"]+)['"] column/i)?.[1];

  if (missingColumn || details.code === "42703" || details.code === "PGRST204") {
    console.error(`[Supabase] Missing or unavailable column in ${context}`, {
      column: missingColumn ?? "unknown",
      code: details.code,
      message,
    });
  }
}
