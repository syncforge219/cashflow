import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register(
  pathToFileURL(path.resolve(process.cwd(), "scripts", "alias-loader.mjs")).href,
  pathToFileURL(process.cwd() + "/")
);

const row = { fullName: "Anam Nasar", mobileNumber: "+91 98765-43210", course: "MBA in Interior design", batch: "Jan 2027", feesDueDate: "2027-01-20", dueAmount: 20000, remainingBalance: 140000 };

test("fee filters: dates, course, batch, student, mobile and amounts", async () => {
  const { matchesFeeFilters, EMPTY_FEE_FILTERS, activeFeeFilterCount } = await import("../src/lib/feeFilters");
  const f = (patch: any) => matchesFeeFilters(row, { ...EMPTY_FEE_FILTERS, ...patch });
  assert.equal(f({}), true);
  assert.equal(f({ from: "2027-01-01", till: "2027-01-30" }), true);
  assert.equal(f({ from: "2027-01-20", till: "2027-01-20" }), true, "both ends are included");
  assert.equal(f({ from: "2027-01-21" }), false);
  assert.equal(f({ till: "2027-01-19" }), false);
  assert.equal(f({ course: "mba in interior design" }), true);
  assert.equal(f({ course: "MDIAD" }), false);
  assert.equal(f({ batch: "Feb 2027" }), false);
  assert.equal(f({ student: " anam " }), true);
  assert.equal(f({ mobile: "98765 432" }), true);
  assert.equal(f({ mobile: "11111" }), false);
  assert.equal(f({ amountMin: "20000", amountMax: "20000" }), true);
  assert.equal(f({ amountMin: "20001" }), false);
  assert.equal(f({ dueMax: "100000" }), false);
  assert.equal(activeFeeFilterCount({ ...EMPTY_FEE_FILTERS, from: "2027-01-01", till: "2027-01-30", student: "a" }), 2);
});

test("fee filters: date presets", async () => {
  const { dateRangeFor } = await import("../src/lib/feeFilters");
  assert.deepEqual(dateRangeFor("month", "2027-01-02"), { from: "2027-01-01", till: "2027-01-31" });
  assert.deepEqual(dateRangeFor("nextMonth", "2027-01-31"), { from: "2027-02-01", till: "2027-02-28" });
  assert.deepEqual(dateRangeFor("next7", "2026-12-29"), { from: "2026-12-29", till: "2027-01-04" });
  assert.deepEqual(dateRangeFor("all"), { from: "", till: "" });
  assert.equal(dateRangeFor("custom"), null);
});
