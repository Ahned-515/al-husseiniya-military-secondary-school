export function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidReportRange(start: unknown, end: unknown): start is string {
  if (!isValidDate(start) || !isValidDate(end) || start > end) return false;
  const days = (Date.parse(end + "T00:00:00.000Z") - Date.parse(start + "T00:00:00.000Z")) / 86_400_000 + 1;
  return days <= 366;
}

export function classKey(grade: string, className: string): string {
  return grade.trim() + "||" + className.trim();
}


export type LimitedBodyResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: "missing" | "too_large" };

export async function readBodyLimited(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number
): Promise<LimitedBodyResult> {
  if (!body || !Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    return { ok: false, reason: "missing" };
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return { ok: false, reason: "too_large" };
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}
