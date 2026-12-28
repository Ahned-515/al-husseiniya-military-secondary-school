import { assertEquals } from "jsr:@std/assert@1";
import { classKey, isValidDate, isValidReportRange } from "./validation.ts";

Deno.test("validates real ISO calendar dates", () => {
  assertEquals(isValidDate("2026-12-28"), true);
  assertEquals(isValidDate("2026-02-30"), false);
  assertEquals(isValidDate("28-12-2026"), false);
});

Deno.test("limits report ranges to 366 inclusive days", () => {
  assertEquals(isValidReportRange("2026-01-01", "2026-01-01"), true);
  assertEquals(isValidReportRange("2026-01-01", "2027-01-01"), true);
  assertEquals(isValidReportRange("2026-01-01", "2027-01-02"), false);
  assertEquals(isValidReportRange("2026-02-02", "2026-02-01"), false);
});

Deno.test("normalizes class authorization keys", () => {
  assertEquals(classKey(" الصف الأول ", " 1/1 "), "الصف الأول||1/1");
});
