import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore: Node runs the test directly and needs the .ts extension
import { isFollowupOnlyUpdate, canLogFeeFollowup, isOutsideBrandScope } from "../src/lib/feeFollowup.ts";

test("only pure follow-up requests use the follow-up path", () => {
  assert.equal(isFollowupOnlyUpdate({ feeFollowup: {}, nextFollowupDate: "x" }), true);
  assert.equal(isFollowupOnlyUpdate({ feeFollowup: {}, finalFee: 0 }), false);
  assert.equal(isFollowupOnlyUpdate({ nextFollowupDate: "x" }), false);
});

test("collection roles may log follow-ups, marketing may not", () => {
  for (const role of ["sales executive", "crm-advisor", "cfo", "finance manager", "director", "counsellor"]) {
    assert.equal(canLogFeeFollowup(role), true, role);
  }
  assert.equal(canLogFeeFollowup("marketing manager"), false);
  assert.equal(canLogFeeFollowup("student"), false);
});

test("brand-restricted users stay within their brands", () => {
  assert.equal(isOutsideBrandScope("sales", "Alpha", "Beta"), true);
  assert.equal(isOutsideBrandScope("sales", "Alpha, Beta", "beta"), false);
  assert.equal(isOutsideBrandScope("cfo", "Alpha", "Beta"), false);
  assert.equal(isOutsideBrandScope("manager", "All Brands", "Beta"), false);
});
