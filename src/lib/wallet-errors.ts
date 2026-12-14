/** A wallet error that only means the user said no (closed the popup, cancelled a signature). */
export function isUserRejection(e: unknown): boolean {
  const err = e as { message?: string; error?: { code?: number; message?: string } } | null;
  const text = `${err?.message ?? ""} ${err?.error?.message ?? ""}`;
  return err?.error?.code === 4001 || /reject|denied|declin|cancel|closed/i.test(text);
}
