import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/db";
import Admission from "@/models/Admission";
import { getUserFromCookies } from "@/lib/helper";
import { canLogFeeFollowup, isOutsideBrandScope } from "@/lib/feeFollowup";
import { getStudentBalance } from "@/lib/studentBalanceService";
import { buildFeeSchedule } from "@/lib/feeSchedule";
import { dateKeyToDate, toDateKey, todayKey } from "@/lib/dates";
import { getMsg91AuthKey, sendWhatsAppEmiReminder } from "@/lib/msg91";

const fail = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });

/**
 * Sends one student the WhatsApp fee reminder for their earliest unpaid instalment.
 * Phone number and due date come from the database, never from the browser.
 * skipIfSentToday (bulk sends): a student already reminded today is not messaged again.
 */
export async function POST(req: Request) {
  try {
    await dbConnect();
    const user = await getUserFromCookies();
    if (!user) return fail("Unauthorized", 401);
    if (!canLogFeeFollowup(user.role)) return fail("Your role cannot send fee reminders.", 403);

    const { admissionId, skipIfSentToday } = await req.json();
    if (!mongoose.Types.ObjectId.isValid(String(admissionId || ""))) return fail("Invalid student.", 400);

    const admission: any = await Admission.findById(admissionId).lean();
    if (!admission) return fail("Student record not found", 404);
    if (isOutsideBrandScope(user.role, user.brandScope, admission.brand)) {
      return fail("Access denied for this brand student", 403);
    }

    const today = todayKey();
    if (skipIfSentToday && toDateKey(admission.lastEmiReminderSentAt) === today) {
      return NextResponse.json({ success: true, skipped: true, message: "Already reminded today" });
    }

    const balance = await getStudentBalance(admission._id);
    const next = buildFeeSchedule(admission, { totalPaid: balance.totalPaid, totalFee: balance.finalFee }, today).nextDue;
    if (!next) return fail("This student has no pending fees.", 400);
    if (!String(admission.mobileNumber || "").trim()) return fail("This student has no mobile number.", 400);
    if (!getMsg91AuthKey()) return fail("WhatsApp is not set up: MSG91_AUTHKEY is missing.", 503);

    const result: any = await sendWhatsAppEmiReminder({
      studentName: admission.fullName || "Student",
      mobileNumber: admission.mobileNumber,
      courseName: admission.course || "Course",
      amountDue: next.dueAmount,
      dueDate: dateKeyToDate(next.dueDateKey),
    });
    // MSG91 can answer HTTP 200 with an error in the body
    const rejected = result.data?.hasError === true || ["fail", "error"].includes(result.data?.status) || result.data?.type === "error";
    if (!result.success || rejected) {
      const reason = result.error || result.data?.errors || result.data?.message;
      return fail(typeof reason === "string" && reason ? reason : "WhatsApp did not accept the message.", 502);
    }

    const now = new Date();
    const set: Record<string, unknown> = { lastEmiReminderSentAt: now };
    if (next.planIndex !== undefined) {
      set[`customEmiPlan.${next.planIndex}.reminderSentAt`] = now;
      set[`customEmiPlan.${next.planIndex}.lastReminderStatus`] = "Sent";
    }
    await Admission.updateOne({ _id: admission._id }, { $set: set });

    return NextResponse.json({ success: true, message: "WhatsApp reminder sent" });
  } catch (error: any) {
    console.error("Error in POST /api/notifications/whatsapp-fee-reminder:", error);
    return fail(error.message || "Failed to send WhatsApp reminder", 500);
  }
}
