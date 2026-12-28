"use client";

import React from "react";
import { daysBetween, formatDate, todayKey } from "@/lib/dates";

export interface DueItem {
  dateKey: string;
  label: string;
  amount: number;
}

/** True when an instalment due on `dateKey` belongs to the selected aging card. */
function inBucket(filter: string, dateKey: string, today: string): boolean {
  if (filter === "all") return true;
  const d = daysBetween(today, dateKey);
  const ranges: Record<string, [number, number]> = {
    overdue: [-Infinity, -1],
    overdue1to30: [-30, -1],
    overdue31to60: [-60, -31],
    overdue61to90: [-90, -61],
    overdue90Plus: [-Infinity, -91],
    dueToday: [0, 0],
    next7Days: [1, 7],
    next15Days: [8, 15],
    next30Days: [16, 30],
    later: [31, Infinity],
  };
  const [from, to] = ranges[filter] || [-Infinity, Infinity];
  return d >= from && d <= to;
}

/** One row per unpaid instalment, oldest due date first. */
export function dueRows<T extends { dues?: DueItem[] }>(records: T[], filter: string, today: string = todayKey()) {
  return records
    .flatMap((rec) => (rec.dues || []).map((due) => ({ rec, due })))
    .filter(({ due }) => inBucket(filter, due.dateKey, today))
    .sort((a, b) => a.due.dateKey.localeCompare(b.due.dateKey));
}

const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN")}`;

export default function DateWiseCollection<
  T extends { _id: string; admissionId: string; studentName: string; mobileNumber: string; course: string; counsellor: string; dues?: DueItem[] }
>({
  records,
  filter,
  hideMobile,
  onPay,
  onWhatsApp,
  onFollowup,
  on360,
}: {
  records: T[];
  filter: string;
  hideMobile: boolean;
  onPay: (rec: T) => void;
  onWhatsApp: (rec: T) => void;
  onFollowup: (rec: T) => void;
  on360: (rec: T) => void;
}) {
  const today = todayKey();
  const rows = dueRows(records, filter, today);

  const byDate = new Map<string, typeof rows>();
  rows.forEach((row) => byDate.set(row.due.dateKey, [...(byDate.get(row.due.dateKey) || []), row]));

  if (rows.length === 0) {
    return <div className="py-12 text-center text-slate-400 font-medium text-xs">No fees to collect for the selected filters.</div>;
  }

  return (
    <div className="text-xs">
      <div className="px-6 py-3 font-bold text-slate-600">
        {byDate.size} date(s) • Total to collect:{" "}
        <span className="text-indigo-700 font-black">{inr(rows.reduce((s, r) => s + r.due.amount, 0))}</span>
      </div>

      {[...byDate].map(([dateKey, items]) => (
        <section key={dateKey}>
          <div
            className={`px-6 py-2 flex items-center justify-between border-y font-extrabold ${
              dateKey < today
                ? "bg-rose-50 border-rose-100 text-rose-700"
                : dateKey === today
                ? "bg-amber-50 border-amber-100 text-amber-800"
                : "bg-slate-50 border-slate-100 text-slate-700"
            }`}
          >
            <span>
              📅 {formatDate(dateKey)}
              {dateKey < today ? " • Overdue" : dateKey === today ? " • Today" : ""}
            </span>
            <span>
              {items.length} payment(s) • {inr(items.reduce((s, r) => s + r.due.amount, 0))}
            </span>
          </div>

          {items.map(({ rec, due }, i) => (
            <div key={`${rec._id}-${i}`} className="px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-50">
              <div className="min-w-[180px] flex-1">
                <span className="font-extrabold text-slate-900 block">{rec.studentName}</span>
                <span className="text-[10px] text-slate-400 block">
                  {rec.admissionId} • {hideMobile ? "••••••••••" : rec.mobileNumber}
                </span>
              </div>
              <div className="min-w-[160px] flex-1 text-slate-600">
                <span className="block font-bold">{rec.course}</span>
                <span className="text-[10px] text-slate-400 block">{rec.counsellor}</span>
              </div>
              <div className="w-32 text-right">
                <span className="font-black text-rose-600 block text-sm">{inr(due.amount)}</span>
                <span className="text-[10px] text-slate-400 block">{due.label}</span>
              </div>
              <div className="flex gap-1.5">
                <button onClick={() => onPay(rec)} className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-bold cursor-pointer">💳 Pay</button>
                <button onClick={() => onWhatsApp(rec)} className="px-2.5 py-1 bg-emerald-600 text-white border border-emerald-600 rounded-lg font-bold cursor-pointer">💬 WhatsApp</button>
                <button onClick={() => onFollowup(rec)} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg font-bold cursor-pointer">📝 Follow-up</button>
                <button onClick={() => on360(rec)} className="px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg font-bold cursor-pointer">👤 360</button>
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
