export const MAX_ROSTER_SIZE = 500;
export const MAX_ATTENDANCE_ROWS = 10_000;
export const MAX_REPORT_DAYS = 366;

export function classKey(grade: string, className: string): string {
  return grade.trim() + "||" + className.trim();
}

export function isValidDate(value: string): boolean {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidReportRange(start: string, end: string): boolean {
  if (!isValidDate(start) || !isValidDate(end) || start > end) return false;
  const days = (Date.parse(end + "T00:00:00.000Z") - Date.parse(start + "T00:00:00.000Z")) / 86_400_000 + 1;
  return days <= MAX_REPORT_DAYS;
}
