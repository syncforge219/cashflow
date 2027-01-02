"use client";

import React, { useState } from "react";
import { DATE_OPTIONS, EMPTY_FEE_FILTERS, FeeFilters, activeFeeFilterCount, dateRangeFor } from "@/lib/feeFilters";

const field = "w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white outline-none focus:border-orange-500";
const label = "block text-[11px] font-bold text-slate-700 mb-1";

/** "Filter Report" panel for Follow-ups > Fees: instalment dates, course, batch, student and amounts. */
export default function FeeFilterPanel({
  filters,
  onChange,
  courses,
  batches,
}: {
  filters: FeeFilters;
  onChange: (next: FeeFilters) => void;
  courses: string[];
  batches: string[];
}) {
  const [open, setOpen] = useState(false);
  const active = activeFeeFilterCount(filters);
  const set = (patch: Partial<FeeFilters>) => onChange({ ...filters, ...patch });

  const range = (minKey: "amountMin" | "dueMin", maxKey: "amountMax" | "dueMax") => (
    <div className="flex items-center">
      <input type="number" min="0" inputMode="numeric" value={filters[minKey]} onChange={(e) => set({ [minKey]: e.target.value })} className={`${field} rounded-r-none`} aria-label="From amount" />
      <span className="px-2 py-1.5 text-[11px] font-bold text-slate-500 bg-slate-100 border-y border-slate-300">to</span>
      <input type="number" min="0" inputMode="numeric" value={filters[maxKey]} onChange={(e) => set({ [maxKey]: e.target.value })} className={`${field} rounded-l-none`} aria-label="To amount" />
    </div>
  );

  return (
    <div className="bg-white border-b border-slate-200 shrink-0">
      <div className="flex items-center justify-between bg-orange-600 text-white text-xs font-extrabold">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex-1 text-left px-6 py-2 hover:bg-orange-700 cursor-pointer"
        >
          {open ? "−" : "+"} Filter Report{active > 0 ? ` (${active} applied)` : ""}
        </button>
        {active > 0 && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FEE_FILTERS)}
            className="mr-4 px-2.5 py-0.5 rounded-full bg-white/20 hover:bg-white/30 cursor-pointer"
          >
            ✕ Clear filters
          </button>
        )}
      </div>

      {open && (
        <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3">
          <div>
            <label className={label} htmlFor="fee-date-option">Date Option</label>
            <select
              id="fee-date-option"
              value={filters.dateOption}
              onChange={(e) => {
                const dateOption = e.target.value as FeeFilters["dateOption"];
                set({ dateOption, ...(dateRangeFor(dateOption) || {}) });
              }}
              className={field}
            >
              {DATE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="fee-from">Installment From Date</label>
            <input id="fee-from" type="date" value={filters.from} max={filters.till || undefined} onChange={(e) => set({ from: e.target.value, dateOption: "custom" })} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="fee-till">Installment Till Date</label>
            <input id="fee-till" type="date" value={filters.till} min={filters.from || undefined} onChange={(e) => set({ till: e.target.value, dateOption: "custom" })} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="fee-course">Course</label>
            <select id="fee-course" value={filters.course} onChange={(e) => set({ course: e.target.value })} className={field}>
              <option value="">All courses</option>
              {courses.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="fee-batch">Admission Batch</label>
            <select id="fee-batch" value={filters.batch} onChange={(e) => set({ batch: e.target.value })} className={field}>
              <option value="">All batches</option>
              {batches.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="fee-student">Student Name</label>
            <input id="fee-student" type="text" value={filters.student} onChange={(e) => set({ student: e.target.value })} className={field} />
          </div>
          <div>
            <label className={label} htmlFor="fee-mobile">Mobile Number</label>
            <input id="fee-mobile" type="text" inputMode="numeric" value={filters.mobile} onChange={(e) => set({ mobile: e.target.value })} className={field} />
          </div>
          <div>
            <span className={label}>Installment Amount</span>
            {range("amountMin", "amountMax")}
          </div>
          <div>
            <span className={label}>OverAll Due Amount</span>
            {range("dueMin", "dueMax")}
          </div>
        </div>
      )}
    </div>
  );
}
