import { addDaysKey, addMonthsKey, monthBoundsKey, todayKey } from "@/lib/dates";

/** Filters of the "Filter Report" panel on Follow-ups > Fees. Empty string means "not set". */
export interface FeeFilters {
  dateOption: "all" | "today" | "next7" | "month" | "nextMonth" | "custom";
  /** Instalment due date range, YYYY-MM-DD, both ends included */
  from: string;
  till: string;
  course: string;
  batch: string;
  student: string;
  mobile: string;
  amountMin: string;
  amountMax: string;
  dueMin: string;
  dueMax: string;
}

export const EMPTY_FEE_FILTERS: FeeFilters = {
  dateOption: "all", from: "", till: "", course: "", batch: "", student: "", mobile: "",
  amountMin: "", amountMax: "", dueMin: "", dueMax: "",
};

export const DATE_OPTIONS: { value: FeeFilters["dateOption"]; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "today", label: "Today" },
  { value: "next7", label: "Next 7 days" },
  { value: "month", label: "This month" },
  { value: "nextMonth", label: "Next month" },
  { value: "custom", label: "Custom" },
];

/** From/till dates of a preset. "custom" keeps whatever the user typed. */
export function dateRangeFor(option: FeeFilters["dateOption"], today: string = todayKey()): { from: string; till: string } | null {
  if (option === "all") return { from: "", till: "" };
  if (option === "today") return { from: today, till: today };
  if (option === "next7") return { from: today, till: addDaysKey(today, 6) };
  if (option === "month") {
    const { first, last } = monthBoundsKey(today);
    return { from: first, till: last };
  }
  if (option === "nextMonth") {
    const { first, last } = monthBoundsKey(addMonthsKey(monthBoundsKey(today).first, 1));
    return { from: first, till: last };
  }
  return null;
}

export interface FeeFilterRow {
  fullName: string;
  mobileNumber: string;
  course: string;
  batch: string;
  feesDueDate: string;
  dueAmount: number;
  remainingBalance: number;
}

const inRange = (value: number, min: string, max: string) =>
  (min.trim() === "" || value >= Number(min)) && (max.trim() === "" || value <= Number(max));

export function matchesFeeFilters(row: FeeFilterRow, f: FeeFilters): boolean {
  if (f.from && row.feesDueDate < f.from) return false;
  if (f.till && row.feesDueDate > f.till) return false;
  if (f.course && row.course.toLowerCase() !== f.course.toLowerCase()) return false;
  if (f.batch && row.batch.toLowerCase() !== f.batch.toLowerCase()) return false;
  if (f.student.trim() && !row.fullName.toLowerCase().includes(f.student.trim().toLowerCase())) return false;
  const digits = f.mobile.replace(/\D/g, "");
  if (digits && !row.mobileNumber.replace(/\D/g, "").includes(digits)) return false;
  if (!inRange(row.dueAmount, f.amountMin, f.amountMax)) return false;
  if (!inRange(row.remainingBalance, f.dueMin, f.dueMax)) return false;
  return true;
}

/** How many filters are narrowing the list (a date range counts once). */
export function activeFeeFilterCount(f: FeeFilters): number {
  return [
    f.from || f.till, f.course, f.batch, f.student.trim(), f.mobile.trim(),
    f.amountMin.trim() || f.amountMax.trim(), f.dueMin.trim() || f.dueMax.trim(),
  ].filter(Boolean).length;
}
