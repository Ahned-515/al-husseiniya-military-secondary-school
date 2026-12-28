import {
  classKey,
  isValidDate,
  isValidReportRange,
  MAX_ATTENDANCE_ROWS,
  MAX_REPORT_DAYS,
  MAX_ROSTER_SIZE
} from "./validation.ts";
import { assertEquals } from "jsr:@std/assert@1";

Deno.test("classKey trims both values", () => {
  assertEquals(classKey(" الصف الأول ", " 1/1 "), "الصف الأول||1/1");
});

Deno.test("isValidDate accepts a real ISO calendar date", () => {
  assertEquals(isValidDate("2026-12-28"), true);
});

Deno.test("isValidDate rejects impossible dates and alternate formats", () => {
  assertEquals(isValidDate("2026-02-30"), false);
  assertEquals(isValidDate("28-12-2026"), false);
});

Deno.test("report range accepts inclusive ranges up to the configured limit", () => {
  assertEquals(isValidReportRange("2026-01-01", "2026-01-01"), true);
  assertEquals(isValidReportRange("2026-01-01", "2027-01-02"), false);
});

Deno.test("report range rejects reversed and malformed dates", () => {
  assertEquals(isValidReportRange("2026-02-02", "2026-02-01"), false);
  assertEquals(isValidReportRange("bad", "2026-02-01"), false);
});

Deno.test("safety limits are explicit positive integers", () => {
  assertEquals(Number.isInteger(MAX_ROSTER_SIZE) && MAX_ROSTER_SIZE > 0, true);
  assertEquals(Number.isInteger(MAX_ATTENDANCE_ROWS) && MAX_ATTENDANCE_ROWS > 0, true);
  assertEquals(Number.isInteger(MAX_REPORT_DAYS) && MAX_REPORT_DAYS > 0, true);
});
