"use client";

import React, { useState, useEffect, useMemo } from "react";
import Sidebar from "@/components/Sidebar";
import ManagerSidebar from "@/components/ManagerSidebar";
import CounsellorSidebar from "@/components/CounsellorSidebar";
import TeacherSidebar from "@/components/TeacherSidebar";
import CrmSidebar from "@/components/CrmSidebar";
import AddFollowupModal from "@/components/AddFollowupModal";
import FeeFollowupModal from "@/components/FeeFollowupModal";
import DateWiseCollection, { DueItem, dueRows } from "@/components/DateWiseCollection";
import Student360Modal from "@/components/Student360Modal";
import PaymentReceiptModal from "@/components/PaymentReceiptModal";
import ProfileDisplay from "@/components/ProfileDisplay";
import { useUser } from "@/app/component/context/user-context";
import { formatDate, todayKey } from "@/lib/dates";

// Aging cards, in display order. Keys match the buckets returned by /api/pending-collection.
const BUCKET_CARDS: { key: string; filter: string; label: string; active: string; idle: string; accent: string }[] = [
  { key: "totalPending", filter: "all", label: "Total Pending", active: "bg-slate-900 text-white border-slate-900", idle: "bg-white border-slate-200", accent: "text-indigo-600" },
  { key: "overdueTotal", filter: "overdue", label: "Total Overdue", active: "bg-rose-600 text-white border-rose-600", idle: "bg-rose-50/50 border-rose-200/80", accent: "text-rose-700" },
  { key: "overdue1to30", filter: "overdue1to30", label: "1–30 Days Late", active: "bg-orange-500 text-white border-orange-500", idle: "bg-white border-slate-200", accent: "text-orange-600" },
  { key: "overdue31to60", filter: "overdue31to60", label: "31–60 Days Late", active: "bg-orange-600 text-white border-orange-600", idle: "bg-white border-slate-200", accent: "text-orange-700" },
  { key: "overdue61to90", filter: "overdue61to90", label: "61–90 Days Late", active: "bg-red-600 text-white border-red-600", idle: "bg-white border-slate-200", accent: "text-red-600" },
  { key: "overdue90Plus", filter: "overdue90Plus", label: "90+ Days Late", active: "bg-red-800 text-white border-red-800", idle: "bg-white border-slate-200", accent: "text-red-700" },
  { key: "dueToday", filter: "dueToday", label: "Due Today", active: "bg-amber-500 text-white border-amber-500", idle: "bg-amber-50/50 border-amber-200/80", accent: "text-amber-700" },
  { key: "next7Days", filter: "next7Days", label: "Next 7 Days", active: "bg-indigo-600 text-white border-indigo-600", idle: "bg-white border-slate-200", accent: "text-indigo-600" },
  { key: "next15Days", filter: "next15Days", label: "In 8–15 Days", active: "bg-purple-600 text-white border-purple-600", idle: "bg-white border-slate-200", accent: "text-purple-600" },
  { key: "next30Days", filter: "next30Days", label: "In 16–30 Days", active: "bg-blue-600 text-white border-blue-600", idle: "bg-white border-slate-200", accent: "text-blue-600" },
  { key: "later", filter: "later", label: "After 30 Days", active: "bg-slate-600 text-white border-slate-600", idle: "bg-white border-slate-200", accent: "text-slate-600" },
];

interface PendingRecord {
  _id: string;
  admissionId: string;
  studentName: string;
  mobileNumber: string;
  email: string;
  brand: string;
  branch: string;
  course: string;
  batch: string;
  counsellor: string;
  companyAssigned: string;
  agreedFee: number;
  paidAmount?: number;
  remainingBalance: number;
  /** Amount due now (overdue + today), or the next instalment if nothing is due yet */
  pendingInstallmentAmount: number;
  overdueAmount?: number;
  nextInstallmentLabel?: string;
  /** IST calendar date "YYYY-MM-DD" of the earliest unpaid instalment */
  dueDate: string;
  diffDays: number;
  statusLabel: string;
  categoryKey: string;
  lastPaymentDate?: string | null;
  lastPaymentAmount?: number;
  lastFollowupDate?: string | null;
  lastFollowupNotes?: string | null;
  hasEmi: boolean;
  numInstallments: number;
  dues?: DueItem[];
}

export default function PendingCollectionPage() {
  const { user, logout } = useUser();
  const [data, setData] = useState<{
    buckets: any;
    records: PendingRecord[];
    filters: any;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User role and brand resolution
  const userRole = (user?.role || (user as any)?.crmRole || (user as any)?.designation || "").toLowerCase().trim();
  const rawUserBrand = (user?.brandScope || (user as any)?.brand || (user as any)?.targetBrand || "").trim();

  const isSuperOrAdmin =
    userRole === "admin" ||
    userRole === "super admin" ||
    userRole === "super_admin" ||
    userRole === "director" ||
    (userRole.includes("admin") && !userRole.includes("centre") && !userRole.includes("center")) ||
    userRole.includes("director");

  const isBrandRestricted = Boolean(
    rawUserBrand &&
    !["all", "all brands", "all_brands", "global", "*"].includes(rawUserBrand.toLowerCase()) &&
    !isSuperOrAdmin
  );

  const isCounsellor =
    userRole.includes("counsellor") ||
    userRole.includes("counselor") ||
    userRole.includes("sales executive");

  const isTeacher =
    userRole.includes("teacher") ||
    userRole.includes("faculty");

  const isManager =
    userRole.includes("manager") ||
    userRole.includes("centre") ||
    userRole.includes("center") ||
    userRole.includes("branch") ||
    userRole.includes("head");

  // Filters & State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBrand, setSelectedBrand] = useState(
    isBrandRestricted ? rawUserBrand : rawUserBrand && !["all", "all brands", "all_brands", "global", "*"].includes(rawUserBrand.toLowerCase()) ? rawUserBrand : "All Brands"
  );
  const [selectedCourse, setSelectedCourse] = useState("All Courses");
  const [selectedBatch, setSelectedBatch] = useState("All Batches");
  const [selectedCounsellor, setSelectedCounsellor] = useState("All Counsellors");
  const [selectedCompany, setSelectedCompany] = useState("All Companies");
  const [activeBucket, setActiveBucket] = useState("all");
  const [viewMode, setViewMode] = useState<"date" | "student">("date");
  const [sortField, setSortField] = useState<"dueDate" | "remainingBalance" | "studentName">("dueDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  // Selection & Modal States
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeFollowupRecord, setActiveFollowupRecord] = useState<any | null>(null);
  const [active360AdmissionId, setActive360AdmissionId] = useState<string | null>(null);
  const [activePaymentRecord, setActivePaymentRecord] = useState<any | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastIsError, setToastIsError] = useState(false);
  const [isSendingReminders, setIsSendingReminders] = useState(false);

  // Sync brand on user load
  useEffect(() => {
    if (user) {
      const uBrand = (user?.brandScope || (user as any)?.brand || "").trim();
      const restricted = Boolean(
        uBrand &&
        !["all", "all brands", "all_brands", "global", "*"].includes(uBrand.toLowerCase()) &&
        !isSuperOrAdmin
      );
      if (restricted) {
        setSelectedBrand(uBrand);
      } else if (uBrand && !["all", "all brands", "all_brands", "global", "*"].includes(uBrand.toLowerCase()) && selectedBrand === "All Brands") {
        setSelectedBrand(uBrand);
      }
    }
  }, [user, userRole, isSuperOrAdmin]);

  const fetchPendingData = async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      const activeBrand = isBrandRestricted ? rawUserBrand : selectedBrand;
      if (activeBrand && activeBrand !== "All Brands") {
        params.append("brand", activeBrand);
      }
      if (selectedCourse !== "All Courses") params.append("course", selectedCourse);
      if (selectedBatch !== "All Batches") params.append("batch", selectedBatch);
      if (selectedCounsellor !== "All Counsellors") params.append("counsellor", selectedCounsellor);
      if (selectedCompany !== "All Companies") params.append("company", selectedCompany);
      // The date-wise view filters individual instalments itself
      if (viewMode === "student" && activeBucket !== "all") params.append("bucket", activeBucket);
      if (searchQuery.trim()) params.append("search", searchQuery.trim());

      const res = await fetch(`/api/pending-collection?${params.toString()}`);
      const json = await res.json();

      if (res.ok && json.success) {
        setData(json.data);
      } else {
        setError(json.message || "Failed to load pending collection data.");
      }
    } catch (err: any) {
      console.error("Error loading pending collection:", err);
      setError("An error occurred while fetching pending collection statistics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingData();
  }, [user, selectedBrand, selectedCourse, selectedBatch, selectedCounsellor, selectedCompany, activeBucket, viewMode]);

  // Ensure dependent filters reset if options change
  useEffect(() => {
    if (data?.filters) {
      if (
        selectedCourse !== "All Courses" &&
        data.filters.availableCourses &&
        !data.filters.availableCourses.includes(selectedCourse)
      ) {
        setSelectedCourse("All Courses");
      }
      if (
        selectedBatch !== "All Batches" &&
        data.filters.availableBatches &&
        !data.filters.availableBatches.includes(selectedBatch)
      ) {
        setSelectedBatch("All Batches");
      }
      if (
        selectedCounsellor !== "All Counsellors" &&
        data.filters.availableCounsellors &&
        !data.filters.availableCounsellors.includes(selectedCounsellor)
      ) {
        setSelectedCounsellor("All Counsellors");
      }
    }
  }, [data?.filters]);

  const renderSidebar = () => {
    if (isSuperOrAdmin) {
      return <Sidebar />;
    }
    if (isCounsellor) {
      return <CounsellorSidebar />;
    }
    if (isTeacher) {
      return <TeacherSidebar />;
    }
    if (isManager) {
      return <ManagerSidebar />;
    }
    if (userRole.includes("crm")) {
      return <CrmSidebar />;
    }
    return <ManagerSidebar />;
  };

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedBrand, selectedCourse, selectedBatch, selectedCounsellor, selectedCompany, activeBucket, searchQuery]);

  // Sort & Filter local records
  const processedRecords = useMemo(() => {
    if (!data?.records) return [];

    let list = [...data.records];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (r) =>
          r.studentName.toLowerCase().includes(q) ||
          r.admissionId.toLowerCase().includes(q) ||
          r.mobileNumber.includes(q) ||
          r.course.toLowerCase().includes(q) ||
          r.counsellor.toLowerCase().includes(q) ||
          r.brand.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      const valA: any = a[sortField];
      const valB: any = b[sortField];

      // dueDate is "YYYY-MM-DD", so plain string comparison sorts chronologically

      if (valA < valB) return sortDirection === "asc" ? -1 : 1;
      if (valA > valB) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });

    return list;
  }, [data?.records, searchQuery, sortField, sortDirection]);

  const totalPages = Math.ceil(processedRecords.length / itemsPerPage) || 1;

  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return processedRecords.slice(start, start + itemsPerPage);
  }, [processedRecords, currentPage, itemsPerPage]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(processedRecords.map((r) => r._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const showToast = (text: string, isError = false) => {
    setToastIsError(isError);
    setToastMessage(text);
  };

  const postReminder = async (id: string, skipIfSentToday: boolean) => {
    try {
      const res = await fetch("/api/notifications/whatsapp-fee-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ admissionId: id, skipIfSentToday })
      });
      const json = await res.json().catch(() => ({}));
      return { ok: Boolean(res.ok && json.success), skipped: Boolean(json.skipped), message: json.message || "Could not send" };
    } catch {
      return { ok: false, skipped: false, message: "Could not reach the server" };
    }
  };

  const handleSendWhatsAppReminder = async (rec: PendingRecord) => {
    if (isSendingReminders) return;
    setIsSendingReminders(true);
    showToast(`Sending WhatsApp fee reminder to ${rec.studentName}...`);
    const result = await postReminder(rec._id, false);
    setIsSendingReminders(false);
    if (result.ok) showToast(`WhatsApp reminder sent to ${rec.studentName}.`);
    else showToast(`Reminder to ${rec.studentName} was not sent: ${result.message}`, true);
  };

  const handleBulkReminders = async () => {
    // Only students visible in the current list
    const targets = processedRecords.filter((r) => selectedIds.includes(r._id));
    if (isSendingReminders || targets.length === 0) return;
    if (!confirm(`Send a WhatsApp fee reminder to ${targets.length} student(s)? Anyone already reminded today is skipped.`)) return;

    setIsSendingReminders(true);
    let sent = 0;
    let skipped = 0;
    const failed: string[] = [];
    for (const [i, rec] of targets.entries()) {
      showToast(`Sending reminder ${i + 1} of ${targets.length}...`);
      const result = await postReminder(rec._id, true);
      if (result.skipped) skipped++;
      else if (result.ok) sent++;
      else failed.push(`${rec.studentName} (${result.message})`);
    }
    setIsSendingReminders(false);
    const summary = `${sent} sent${skipped ? `, ${skipped} already reminded today` : ""}`;
    if (failed.length) {
      const names = failed.slice(0, 3).join("; ") + (failed.length > 3 ? ` and ${failed.length - 3} more` : "");
      showToast(`${summary}, ${failed.length} failed: ${names}`, true);
    } else {
      showToast(`Reminders: ${summary}.`);
      setSelectedIds([]);
    }
  };

  const openPayment = (rec: PendingRecord) => {
    const feeUrl = (userRole === "admin" || userRole === "super admin" || userRole === "super_admin")
      ? `/admin-dashboard/fee-collection?admissionId=${rec.admissionId}`
      : isCounsellor
      ? `/counsellor-dashboard/finance?admissionId=${rec.admissionId}`
      : `/manager-dashboard/fee-collection?admissionId=${rec.admissionId}`;
    window.location.href = feeUrl;
  };

  const downloadCsv = (headers: string[], rows: unknown[][], name: string) => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.map((val) => `"${val}"`).join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `${name}_${todayKey()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToExcel = () => {
    if (viewMode === "date") {
      const rows = dueRows(processedRecords, activeBucket).map(({ rec, due }) => [
        formatDate(due.dateKey, "short"),
        rec.admissionId,
        rec.studentName,
        isTeacher ? "••••••••••" : rec.mobileNumber,
        rec.course,
        rec.counsellor,
        due.label,
        due.amount,
      ]);
      if (rows.length === 0) {
        alert("No fees to export.");
        return;
      }
      downloadCsv(["Due Date", "Admission ID", "Student Name", "Mobile", "Course", "Counselor", "Instalment", "Amount"], rows, "Datewise_Fee_Collection");
      return;
    }

    if (processedRecords.length === 0) {
      alert("No pending collection records available to export.");
      return;
    }

    const headers = [
      "Admission ID", "Student Name", "Mobile", "Email", "Brand", "Branch", "Course", "Batch", "Counselor", "Company", "Agreed Fee", "Paid", "Remaining Balance", "Overdue Amount", "Due Now / Next Due", "Next Instalment", "Due Date", "Status", "Last Payment Date"
    ];

    const rows = processedRecords.map((r) => [
      r.admissionId,
      r.studentName,
      isTeacher ? "••••••••••" : r.mobileNumber,
      r.email,
      r.brand,
      r.branch,
      r.course,
      r.batch,
      r.counsellor,
      r.companyAssigned,
      r.agreedFee,
      r.paidAmount ?? "",
      r.remainingBalance,
      r.overdueAmount ?? 0,
      r.pendingInstallmentAmount,
      r.nextInstallmentLabel || "",
      formatDate(r.dueDate, "short"),
      r.statusLabel,
      r.lastPaymentDate ? formatDate(r.lastPaymentDate, "short") : "None"
    ]);

    downloadCsv(headers, rows, "Pending_Collections_Report");
  };

  // In the date-wise view each card totals exactly the instalments it lists
  const b =
    viewMode === "date"
      ? Object.fromEntries(
          BUCKET_CARDS.map((card) => {
            const rows = dueRows(processedRecords, card.filter);
            return [card.key, { amount: Math.round(rows.reduce((sum, r) => sum + r.due.amount, 0) * 100) / 100, count: rows.length }];
          })
        )
      : data?.buckets || {};

  return (
    <div className="flex h-screen bg-[#f8faff] text-slate-800 font-sans overflow-hidden">
      {/* Dynamic Role Sidebar */}
      {renderSidebar()}

      {/* Main Content Area */}
      <div className="flex-1 h-screen overflow-y-auto min-w-0 p-6 md:p-8 pb-32 space-y-6">
        
        {/* Top Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mb-1">
              <span>Financial Ledger</span>
              <span>/</span>
              <span className="text-indigo-600 font-extrabold">Pending Collection Management</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Pending Collection Management
            </h1>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              Monitor outstanding fee balances, aging buckets, and execute fee recovery workflows from a single control interface.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <button
              onClick={exportToExcel}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
              <span>Export CSV / Excel</span>
            </button>

            <button
              onClick={() => fetchPendingData()}
              className="p-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl shadow-xs transition-all cursor-pointer"
              title="Refresh Dues Ledger"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-indigo-600">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
            </button>

            <div className="relative">
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="h-10 w-10 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                {(user?.name || "U").charAt(0).toUpperCase()}
              </button>
              <ProfileDisplay isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} user={user} logout={logout} />
            </div>
          </div>
        </header>

        {/* Toast Notification */}
        {toastMessage && (
          <div className={`${toastIsError ? "bg-rose-50 border-rose-200 text-rose-700" : "bg-emerald-50 border-emerald-200 text-emerald-700"} border px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in`}>
            <span className="flex items-center gap-2">
              <span className="font-black">{toastIsError ? "⚠" : isSendingReminders ? "…" : "✓"}</span> {toastMessage}
            </span>
            <button onClick={() => setToastMessage(null)} className="font-bold cursor-pointer">×</button>
          </div>
        )}

        {/* AGING BUCKETS TOP STATS GRID */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11 gap-3">
          {BUCKET_CARDS.map((card) => {
            const isActive = activeBucket === card.filter;
            const bucket = b[card.key] || {};
            return (
              <button
                type="button"
                key={card.key}
                onClick={() => setActiveBucket(card.filter)}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
                  isActive ? `${card.active} shadow-md` : `${card.idle} text-slate-800 hover:border-slate-300`
                }`}
              >
                <span className={`text-[10px] font-extrabold uppercase tracking-wider block mb-1 ${isActive ? "opacity-80" : "text-slate-500"}`}>
                  {card.label}
                </span>
                <div className="text-base font-black tracking-tight">₹{(bucket.amount || 0).toLocaleString("en-IN")}</div>
                <span className={`text-[10px] font-bold mt-1 block ${isActive ? "opacity-90" : card.accent}`}>
                  {bucket.count || 0} {viewMode === "date" ? (bucket.count === 1 ? "Payment" : "Payments") : bucket.count === 1 ? "Student" : "Students"}
                </span>
              </button>
            );
          })}
        </div>

        {/* ADVANCED SEARCH & FILTERS BAR */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px]">
            <input
              type="text"
              placeholder="Search by student name, admission #, mobile, course, counselor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 font-semibold text-slate-800 transition-all"
            />
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-slate-400 absolute left-3 top-2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.637 10.637Z" />
            </svg>
          </div>

          {/* Dropdown Filters */}
          <div className="flex flex-wrap items-center gap-2">
            
            {/* Brand Filter */}
            <select
              value={isBrandRestricted ? (selectedBrand || rawUserBrand) : selectedBrand}
              onChange={(e) => {
                setSelectedBrand(e.target.value);
                setSelectedCourse("All Courses");
                setSelectedBatch("All Batches");
                setSelectedCounsellor("All Counsellors");
              }}
              disabled={isBrandRestricted && (data?.filters?.availableBrands?.length || 1) <= 1}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
              title={isBrandRestricted ? `Restricted to assigned brand (${rawUserBrand})` : "Filter by Brand"}
            >
              {!isBrandRestricted && <option value="All Brands">All Brands</option>}
              {data?.filters?.availableBrands?.map((b: string) => (
                <option key={b} value={b}>{b}</option>
              ))}
              {isBrandRestricted && (!data?.filters?.availableBrands || data.filters.availableBrands.length === 0) && (
                <option value={rawUserBrand}>{rawUserBrand}</option>
              )}
            </select>

            {/* Course Filter */}
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="All Courses">All Courses</option>
              {data?.filters?.availableCourses?.map((c: string) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {/* Batch Filter */}
            <select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="All Batches">All Batches</option>
              {data?.filters?.availableBatches?.map((btc: string) => (
                <option key={btc} value={btc}>{btc}</option>
              ))}
            </select>

            {/* Counselor Filter */}
            <select
              value={selectedCounsellor}
              onChange={(e) => setSelectedCounsellor(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="All Counsellors">All Counselors</option>
              {data?.filters?.availableCounsellors?.map((cn: string) => (
                <option key={cn} value={cn}>{cn}</option>
              ))}
            </select>

            {/* Sorting */}
            <select
              value={`${sortField}-${sortDirection}`}
              onChange={(e) => {
                const [f, d] = e.target.value.split("-") as [any, any];
                setSortField(f);
                setSortDirection(d);
              }}
              className="px-3 py-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-extrabold outline-none cursor-pointer"
            >
              <option value="dueDate-asc">📅 Due Date (Soonest)</option>
              <option value="dueDate-desc">📅 Due Date (Latest)</option>
              <option value="remainingBalance-desc">💰 Balance (Highest)</option>
              <option value="remainingBalance-asc">💰 Balance (Lowest)</option>
              <option value="studentName-asc">👤 Name (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="flex gap-2">
          {([["date", "📅 Date-wise Collection"], ["student", "👤 Student List"]] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                viewMode === mode ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {viewMode === "date" && (
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
            {loading ? (
              <div className="py-12 text-center text-slate-400 font-bold text-xs">Loading fees...</div>
            ) : (
              <DateWiseCollection
                records={processedRecords}
                filter={activeBucket}
                hideMobile={isTeacher}
                onPay={openPayment}
                onWhatsApp={handleSendWhatsAppReminder}
                onFollowup={setActiveFollowupRecord}
                on360={(rec) => setActive360AdmissionId(rec._id)}
              />
            )}
          </div>
        )}

        {/* LEDGER TABLE CONTAINER */}
        <div className={`${viewMode === "student" ? "" : "hidden "}bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden`}>
          
          {/* Table Header Bar */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-800">
                Showing <span className="text-indigo-600 font-extrabold">{processedRecords.length}</span> Records
              </span>
              {selectedIds.length > 0 && (
                <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-700 text-xs font-extrabold rounded-lg">
                  {selectedIds.length} Selected
                </span>
              )}
            </div>

            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleBulkReminders}
                  disabled={isSendingReminders}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  💬 Bulk WhatsApp Reminders ({selectedIds.length})
                </button>
              </div>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      onChange={handleSelectAll}
                      checked={processedRecords.length > 0 && selectedIds.length === processedRecords.length}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-6">Student Details</th>
                  <th className="py-3.5 px-6">Course & Brand</th>
                  <th className="py-3.5 px-6">Counselor & Batch</th>
                  <th className="py-3.5 px-6">Due Date & Aging</th>
                  <th className="py-3.5 px-6">Pending Dues</th>
                  <th className="py-3.5 px-6">Last Activity</th>
                  <th className="py-3.5 px-6 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-700">
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td colSpan={8} className="py-4 px-6">
                        <div className="h-4 bg-slate-200/80 rounded-lg w-full"></div>
                      </td>
                    </tr>
                  ))
                ) : processedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                      No pending collection records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  paginatedRecords.map((rec) => {
                    const isOverdue = rec.diffDays < 0;
                    const isDueToday = rec.diffDays === 0;

                    return (
                      <tr key={rec._id} className="hover:bg-slate-50/80 transition-colors">
                        
                        {/* Checkbox */}
                        <td className="py-4 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(rec._id)}
                            onChange={() => handleSelectOne(rec._id)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                        </td>

                        {/* Student Details */}
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-black text-xs shrink-0 shadow-2xs">
                              {rec.studentName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-extrabold text-slate-900 block text-xs">
                                {rec.studentName}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium block">
                                {rec.admissionId} • {isTeacher ? "••••••••••" : rec.mobileNumber}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Course & Brand */}
                        <td className="py-4 px-6">
                          <span className="font-bold text-slate-800 block text-xs">{rec.course}</span>
                          <span className="inline-block mt-0.5 px-2 py-0.5 bg-slate-100 text-slate-700 font-bold text-[10px] rounded-md border border-slate-200">
                            {rec.brand}
                          </span>
                        </td>

                        {/* Counselor & Batch */}
                        <td className="py-4 px-6">
                          <span className="font-bold text-slate-700 block text-xs">{rec.counsellor}</span>
                          <span className="text-[10px] text-slate-400 font-medium block">{rec.batch}</span>
                        </td>

                        {/* Due Date & Aging */}
                        <td className="py-4 px-6">
                          <span className="font-bold text-slate-800 block text-xs">{formatDate(rec.dueDate)}</span>
                          {rec.nextInstallmentLabel && (
                            <span className="text-[10px] text-slate-400 font-medium block">{rec.nextInstallmentLabel}</span>
                          )}
                          <span
                            className={`inline-block mt-0.5 px-2 py-0.5 font-bold text-[10px] rounded-md border ${
                              isOverdue
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : isDueToday
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            {rec.statusLabel}
                          </span>
                        </td>

                        {/* Pending Dues */}
                        <td className="py-4 px-6">
                          <span className="font-black text-rose-600 block text-sm">
                            ₹{rec.pendingInstallmentAmount.toLocaleString("en-IN")}
                            <span className="ml-1 text-[10px] font-bold text-slate-400">
                              {isOverdue || isDueToday ? "due now" : "next"}
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-500 font-semibold block">
                            Balance: ₹{rec.remainingBalance.toLocaleString("en-IN")}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium block">
                            Agreed Fee: ₹{rec.agreedFee.toLocaleString("en-IN")}
                          </span>
                        </td>

                        {/* Last Activity */}
                        <td className="py-4 px-6 text-xs">
                          <span className="text-slate-600 block font-medium">
                            Payment: {rec.lastPaymentDate ? formatDate(rec.lastPaymentDate) : "No Payment"}
                          </span>
                          <span className="text-[10px] text-slate-400 block truncate max-w-[140px]">
                            Follow-up: {rec.lastFollowupDate ? formatDate(rec.lastFollowupDate) : "None"}
                          </span>
                        </td>

                        {/* Quick Actions */}
                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            
                            {/* Record Payment */}
                            <button
                              onClick={() => openPayment(rec)}
                              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] rounded-lg border border-emerald-200 transition-colors cursor-pointer"
                              title="Record Payment"
                            >
                              💳 Pay
                            </button>

                            {/* Send WhatsApp Reminder */}
                            <button
                              onClick={() => handleSendWhatsAppReminder(rec)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg shadow-xs transition-colors cursor-pointer"
                              title="Send WhatsApp Fee Reminder"
                            >
                              💬 WhatsApp
                            </button>

                            {/* Add Follow-up */}
                            <button
                              onClick={() => {
                                setActiveFollowupRecord(rec);
                              }}
                              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg border border-indigo-200 transition-colors cursor-pointer"
                              title="Schedule Follow-up"
                            >
                              📝 Follow-up
                            </button>

                            {/* Student 360 */}
                            <button
                              onClick={() => setActive360AdmissionId(rec._id)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg border border-slate-200 transition-colors cursor-pointer"
                              title="View Student 360"
                            >
                              👤 360
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls Footer */}
          {processedRecords.length > 0 && (
            <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50">
              <div className="text-xs font-semibold text-slate-500">
                Showing <span className="font-extrabold text-slate-800">{Math.min((currentPage - 1) * itemsPerPage + 1, processedRecords.length)}</span> to{" "}
                <span className="font-extrabold text-slate-800">{Math.min(currentPage * itemsPerPage, processedRecords.length)}</span> of{" "}
                <span className="font-extrabold text-indigo-600">{processedRecords.length}</span> records
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  Previous
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1)
                  .map((page, idx, array) => {
                    const prevPage = array[idx - 1];
                    const showEllipsis = prevPage && page - prevPage > 1;
                    return (
                      <React.Fragment key={page}>
                        {showEllipsis && <span className="px-1 text-slate-400 font-bold text-xs">...</span>}
                        <button
                          onClick={() => setCurrentPage(page)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            currentPage === page
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {page}
                        </button>
                      </React.Fragment>
                    );
                  })}

                <button
                  onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals Integration */}
      {activeFollowupRecord && (
        <FeeFollowupModal
          isOpen={Boolean(activeFollowupRecord)}
          onClose={() => setActiveFollowupRecord(null)}
          record={activeFollowupRecord}
          onSuccess={() => {
            setActiveFollowupRecord(null);
            fetchPendingData();
          }}
        />
      )}

      {active360AdmissionId && (
        <Student360Modal
          isOpen={Boolean(active360AdmissionId)}
          admissionId={active360AdmissionId}
          onClose={() => setActive360AdmissionId(null)}
          onRefresh={() => fetchPendingData()}
        />
      )}

    </div>
  );
}
