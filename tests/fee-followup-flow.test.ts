import { test, describe, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

register(
  pathToFileURL(path.resolve(process.cwd(), "scripts", "alias-loader.mjs")).href,
  pathToFileURL(process.cwd() + "/")
);
process.env.DISABLE_CRON = "true";
process.env.FIELD_ENCRYPTION_KEY = "c".repeat(64);

let currentUser: any = null;
mock.module(pathToFileURL(path.resolve(process.cwd(), "src/lib/helper.ts")).href, {
  namedExports: {
    getUserFromCookies: async () => currentUser,
    canDeleteFinancialRecords: () => true,
    escapeRegex: (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  },
});
mock.module(pathToFileURL(path.resolve(process.cwd(), "src/lib/auth.ts")).href, {
  namedExports: { getAuthenticatedUser: async () => currentUser, getUserFromCookies: async () => currentUser },
});

// WhatsApp is never really called: requests are recorded and answered here
const sent: any[] = [];
let whatsappReply: { status: number; body: any } = { status: 200, body: { status: "success", hasError: false } };
globalThis.fetch = (async (_url: any, init: any) => {
  sent.push(JSON.parse(init.body));
  return new Response(JSON.stringify(whatsappReply.body), { status: whatsappReply.status });
}) as any;

describe("Fee follow-up flow", () => {
  let mongod: MongoMemoryServer;
  let admissionRoute: any, reminderRoute: any, pendingRoute: any, dates: any;
  const user = (role: string, brandScope = "All Brands") => ({ _id: new mongoose.Types.ObjectId(), name: "Test User", role, brandScope });
  const admissions = () => mongoose.connection.db!.collection("admissions");
  const call = async (handler: any, method: string, body?: any, params?: any) => {
    const req = new Request("http://localhost/api", { method, ...(body ? { body: JSON.stringify(body) } : {}) });
    const res = await handler(req, { params: Promise.resolve(params || {}) });
    return { status: res.status, json: await res.json() };
  };
  const addStudent = async (fields: any = {}) => {
    const today = dates.todayKey();
    const doc = {
      fullName: "Riya Test", admissionId: `ADM${Math.random()}`, mobileNumber: "9000000001", brand: "BRAND A", course: "CAD",
      finalFee: 30000, remainingBalance: 25000, registrationAmount: 0, hasEmi: true, admissionDate: dates.dateKeyToDate(today),
      customEmiPlan: [
        { amount: 10000, dueDate: dates.dateKeyToDate(dates.addDaysKey(today, 40)), isPaid: false },
        { amount: 10000, dueDate: dates.dateKeyToDate(dates.addDaysKey(today, -5)), isPaid: false },
        { amount: 10000, dueDate: dates.dateKeyToDate(dates.addDaysKey(today, 5)), isPaid: false },
      ],
      ...fields,
    };
    return (await admissions().insertOne(doc)).insertedId;
  };
  const followup = (extra: any = {}) => ({
    lastFollowupNotes: "[PTP] will pay",
    nextFollowupDate: "2027-01-05T00:00:00.000Z",
    ptpDate: "2027-01-04T00:00:00.000Z",
    ptpAmount: 5000,
    feeFollowup: { status: "PTP (Promised to Pay)", ptpDate: "2027-01-04T00:00:00.000Z", ptpAmount: 5000, remarks: "will pay", nextFollowupTime: "4:30 PM" },
    ...extra,
  });

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri("fee_followup_test");
    process.env.MSG91_AUTHKEY = "test-key";
    dates = await import("../src/lib/dates");
    admissionRoute = await import("../src/app/api/admissions/[id]/route");
    reminderRoute = await import("../src/app/api/notifications/whatsapp-fee-reminder/route");
    pendingRoute = await import("../src/app/api/pending-collection/route");
    await (await import("../src/lib/db")).default();
  });
  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  test("a finance user saves a follow-up; fees, plan and balance stay the same", async () => {
    const id = await addStudent();
    const before = await admissions().findOne({ _id: id });
    currentUser = user("finance manager");
    const res = await call(admissionRoute.PUT, "PUT", followup(), { id: String(id) });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const doc: any = await admissions().findOne({ _id: id });
    assert.equal(doc.feeFollowups.length, 1);
    assert.equal(doc.feeFollowups[0].ptpAmount, 5000);
    assert.equal(doc.feeFollowups[0].ptpAmountPaise, 500000);
    assert.equal(doc.feeFollowups[0].nextFollowupTime, "4:30 PM");
    assert.equal(doc.ptpAmount, 5000);
    assert.equal(doc.remainingBalance, 25000);
    assert.equal(doc.finalFee, 30000);
    assert.deepEqual(doc.customEmiPlan, before!.customEmiPlan);
  });

  test("an unanswered call is added to history and keeps the earlier promise", async () => {
    const id = await addStudent();
    currentUser = user("counsellor");
    await call(admissionRoute.PUT, "PUT", followup(), { id: String(id) });
    const { ptpDate, ptpAmount, ...rest } = followup({ feeFollowup: { status: "Call Unanswered / RNR", remarks: "no answer" } });
    assert.equal((await call(admissionRoute.PUT, "PUT", rest, { id: String(id) })).status, 200);
    const doc: any = await admissions().findOne({ _id: id });
    assert.equal(doc.feeFollowups.length, 2);
    assert.equal(doc.ptpAmount, 5000);
  });

  test("other brands, marketing and fee edits smuggled into a follow-up are refused", async () => {
    const id = await addStudent();
    currentUser = user("sales executive", "BRAND B");
    assert.equal((await call(admissionRoute.PUT, "PUT", followup(), { id: String(id) })).status, 403);
    currentUser = user("marketing executive");
    assert.equal((await call(admissionRoute.PUT, "PUT", followup(), { id: String(id) })).status, 403);
    currentUser = user("finance manager");
    assert.equal((await call(admissionRoute.PUT, "PUT", followup({ finalFee: 1 }), { id: String(id) })).status, 403);
    assert.equal(((await admissions().findOne({ _id: id })) as any).finalFee, 30000);
  });

  test("a non-fee edit by a manager keeps the stored balance", async () => {
    const id = await addStudent();
    currentUser = user("admin");
    const res = await call(admissionRoute.PUT, "PUT", { city: "Pune" }, { id: String(id) });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(((await admissions().findOne({ _id: id })) as any).remainingBalance, 25000);
  });

  test("pending collection returns every unpaid instalment in date order, adding up to the balance", async () => {
    await admissions().deleteMany({});
    const id = await addStudent();
    await mongoose.connection.db!.collection("payments").insertOne({ admissionId: id, amountReceived: 4000, amountReceivedPaise: 400000, paymentDate: new Date() });
    currentUser = user("admin");
    const res = await call(pendingRoute.GET, "GET");
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const [rec] = res.json.data.records;
    const today = dates.todayKey();
    assert.deepEqual(rec.dues.map((d: any) => [d.dateKey, d.amount]), [
      [dates.addDaysKey(today, -5), 6000],
      [dates.addDaysKey(today, 5), 10000],
      [dates.addDaysKey(today, 40), 10000],
    ]);
    assert.equal(rec.remainingBalance, 26000);
  });

  test("Follow-ups page shows the same dues as Pending Collection, and places them by follow-up date", async () => {
    const { feeFollowupRows } = await import("../src/lib/feeFollowupRows");
    const today = dates.todayKey();
    const at = (n: number) => dates.addDaysKey(today, n);
    const adm = {
      _id: "a1", admissionDate: at(-60), paidAmountPaise: 400000, computedFinalFeePaise: 3000000,
      // Stored flags are stale on purpose: only real payments count
      customEmiPlan: [
        { amount: 10000, dueDate: at(40), isPaid: true },
        { amount: 10000, dueDate: at(-5), isPaid: false },
        { amount: 10000, dueDate: at(5), isPaid: false },
      ],
    };
    const view = (extra: any = {}) => feeFollowupRows({ ...adm, ...extra }, today).map((r) => [r.feesDueDate, r.followupDueDate, r.dueAmount]);
    assert.deepEqual(view(), [[at(-5), at(-5), 6000], [at(5), at(5), 10000], [at(40), at(40), 10000]]);
    // A new follow-up moves what is already due, not later instalments
    assert.deepEqual(view({ nextFollowupDate: at(2) }).map((r) => r[1]), [at(2), at(5), at(40)]);
    // Overdue money paid: the old follow-up must not make the next instalment look overdue
    assert.deepEqual(view({ nextFollowupDate: at(-1), paidAmountPaise: 1000000 }).map((r) => r[1]), [at(5), at(40)]);
    // The latest remark travels with every row
    assert.equal(feeFollowupRows({ ...adm, lastFollowupNotes: " [PTP] will pay " }, today)[0].lastRemark, "[PTP] will pay");
    // Fully paid: nothing to follow up
    assert.deepEqual(view({ paidAmountPaise: 3000000 }), []);
    // No custom plan: due 30 days after admission, not "today"
    assert.deepEqual(view({ customEmiPlan: [], paidAmountPaise: 0 }), [[at(-30), at(-30), 30000]]);
  });

  test("a WhatsApp reminder is sent for the earliest unpaid instalment and recorded", async () => {
    const id = await addStudent();
    currentUser = user("counsellor");
    sent.length = 0;
    const res = await call(reminderRoute.POST, "POST", { admissionId: String(id) });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const to = sent[0].payload.template.to_and_components[0];
    assert.deepEqual(to.to, ["919000000001"]);
    assert.equal(to.components.body_2.value, dates.formatDate(dates.addDaysKey(dates.todayKey(), -5)));
    const doc: any = await admissions().findOne({ _id: id });
    assert.ok(doc.lastEmiReminderSentAt);
    assert.equal(doc.customEmiPlan[1].lastReminderStatus, "Sent");
    const again = await call(reminderRoute.POST, "POST", { admissionId: String(id), skipIfSentToday: true });
    assert.equal(again.json.skipped, true);
    assert.equal(sent.length, 1, "bulk send does not message the same student twice in a day");
  });

  test("a rejected or unconfigured WhatsApp send is reported as a failure", async () => {
    const id = await addStudent();
    currentUser = user("admin");
    whatsappReply = { status: 200, body: { status: "fail", hasError: true, errors: "Invalid template" } };
    const rejected = await call(reminderRoute.POST, "POST", { admissionId: String(id) });
    assert.equal(rejected.status, 502);
    assert.equal(rejected.json.message, "Invalid template");
    assert.equal(((await admissions().findOne({ _id: id })) as any).lastEmiReminderSentAt, undefined);
    process.env.MSG91_AUTHKEY = "";
    assert.equal((await call(reminderRoute.POST, "POST", { admissionId: String(id) })).status, 503);
    process.env.MSG91_AUTHKEY = "test-key";
    currentUser = null;
    assert.equal((await call(reminderRoute.POST, "POST", { admissionId: String(id) })).status, 401);
  });
});
