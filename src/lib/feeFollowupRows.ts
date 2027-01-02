import { buildFeeSchedule } from "@/lib/feeSchedule";
import { toDateKey, todayKey } from "@/lib/dates";

export interface FeeFollowupRow {
  _id: string;
  admissionId: string;
  fullName: string;
  mobileNumber: string;
  counsellor: string;
  counsellorId?: string;
  brand: string;
  course: string;
  batch: string;
  /** Agreed fee and full balance of the student */
  totalFee: number;
  remainingBalance: number;
  /** Overdue + due today, or the next instalment when nothing is due yet */
  amountDueNow: number;
  /** Day the row should be worked on: the scheduled follow-up if there is one, else the fee date */
  followupDueDate: string;
  /** Real due date of the instalment */
  feesDueDate: string;
  dueAmount: number;
  label: string;
  /** Remark from the latest fee follow-up, empty when none was logged */
  lastRemark: string;
}

/**
 * Unpaid instalments of one student for the Follow-ups page, from the shared fee schedule
 * (so amounts and dates agree with Pending Collection).
 * `adm` comes from GET /api/admissions, which adds paidAmountPaise and computedFinalFeePaise.
 *
 * A scheduled follow-up covers everything already due. When nothing is due yet it covers the next
 * instalment, unless that follow-up is in the past (it was about money that has since been paid).
 */
export function feeFollowupRows(adm: any, today: string = todayKey()): FeeFollowupRow[] {
  const schedule = buildFeeSchedule(
    adm,
    {
      totalPaid: (Number(adm.paidAmountPaise) || 0) / 100,
      totalFee: adm.computedFinalFeePaise !== undefined ? (Number(adm.computedFinalFeePaise) || 0) / 100 : undefined,
    },
    today
  );
  const next = schedule.nextDue;
  if (!next) return [];

  const followupKey = toDateKey(adm.nextFollowupDate) || toDateKey(adm.ptpDate);

  return schedule.items
    .filter((item) => item.dueAmount > 0)
    .map((item) => {
      let workOn = item.dueDateKey;
      if (followupKey) {
        if (item.dueDateKey <= today) workOn = followupKey > item.dueDateKey ? followupKey : item.dueDateKey;
        else if (item === next && followupKey >= today) workOn = followupKey;
      }
      return {
        _id: String(adm._id),
        admissionId: adm.admissionId || "ADM-N/A",
        fullName: adm.fullName || "Unnamed Student",
        mobileNumber: adm.mobileNumber || "N/A",
        counsellor: adm.counsellor || "Unassigned",
        counsellorId: adm.counsellorId ? String(adm.counsellorId) : undefined,
        brand: (adm.brand || adm.targetBrand || "").trim(),
        course: adm.course || "Program",
        batch: String(adm.batch || "").trim(),
        totalFee: schedule.totalFee,
        remainingBalance: schedule.outstanding,
        amountDueNow: schedule.amountDueNow > 0 ? schedule.amountDueNow : next.dueAmount,
        followupDueDate: workOn,
        feesDueDate: item.dueDateKey,
        dueAmount: item.dueAmount,
        label: item.label,
        lastRemark: String(adm.lastFollowupNotes || "").trim(),
      };
    });
}
