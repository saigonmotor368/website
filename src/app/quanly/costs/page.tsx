"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ReportRangeFilter from "../components/ReportRangeFilter";
import { reportPreset, reportQuery } from "@/lib/report-range";

interface ProfitReportData {
  metrics: {
    issuedRevenue: number;
    collectedMoney: number;
    pendingDebt: number;
    approvedCosts: number;
    netProfit: number;
  };
  profitAllocations: Array<{
    beneficiary_name: string;
    role: string;
    percentage: number;
    allocated_amount: number;
  }>;
  costs: Array<{
    id: string;
    case_id: string;
    case_number: string;
    customer_name: string;
    cost_group: string;
    description: string;
    amount: number;
    incurred_date: string;
    status: "draft" | "approved" | "rejected";
    submitted_by?: string;
    approved_by?: string;
  }>;
}

function formatMoney(amount: number): string {
  return (amount || 0).toLocaleString("vi-VN") + "đ";
}

export default function CostsAndProfitPage() {
  const [data, setData] = useState<ProfitReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState(() => reportPreset());
  const [costGroupFilter, setCostGroupFilter] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function loadReport() {
      setLoading(true);
      setLoadError("");
      try {
        const res = await fetch(`/api/internal/reports?${reportQuery(range)}`, { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (!ignore) setData(json);
        } else if (!ignore) setLoadError("Không thể tải báo cáo. Vui lòng thử lại.");
      } catch (err) {
        if (!ignore) setLoadError("Không thể kết nối để tải báo cáo.");
        console.warn("Lỗi tải báo cáo tài chính:", err);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadReport();
    return () => {
      ignore = true;
    };
  }, [refreshKey, range]);

  function reloadReport() {
    setLoadError("");
    setLoading(true);
    setRefreshKey((k) => k + 1);
  }

  async function handleApproveCost(caseId: string, costId: string, approveStatus: "approved" | "rejected") {
    try {
      const res = await fetch(`/api/internal/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve_cost",
          cost_id: costId,
          approve_status: approveStatus,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Không thể duyệt chi phí");
        return;
      }

      await reloadReport();
    } catch {
      alert("Lỗi kết nối");
    }
  }

  if (loadError) {
    return <div className="quanly-content-container"><div role="alert" className="ql-notice"><p>{loadError}</p><button type="button" className="quanly-btn-secondary mt-3" onClick={reloadReport}>Thử lại</button></div></div>;
  }

  if (!data) {
    return (
      <div className="quanly-content-container text-center py-20 text-slate-600">
        Đang nạp dữ liệu chi phí và lợi nhuận...
      </div>
    );
  }

  const { metrics, profitAllocations, costs } = data;
  const filteredCosts = costGroupFilter
    ? costs.filter((c) => c.cost_group === costGroupFilter)
    : costs;

  return (
    <div className="quanly-content-container" aria-busy={loading}>
      {loading && <p role="status" className="ql-notice">Đang cập nhật số liệu theo khoảng ngày…</p>}
      {/* Header */}
      <div className="quanly-page-header">
        <div className="quanly-page-title-group">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            💰 Chi phí &amp; Phân chia Lợi nhuận
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Báo cáo doanh thu, duyệt chi phí hồ sơ và phân chia lợi nhuận thực tế (50/50 mặc định)
          </p>
        </div>
      </div>

      <ReportRangeFilter value={range} onChange={setRange} />
      <p className="text-xs text-slate-500 mb-4">Doanh thu theo ngày phát hành · Thực thu theo ngày thanh toán · Chi phí theo ngày phát sinh.</p>
      {/* 4 Big KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Doanh thu phát hành</div>
          <div className="text-xl font-bold font-mono tabular-nums text-blue-700 mt-1">
            {formatMoney(metrics.issuedRevenue)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Đã xuất phiếu thanh toán</div>
        </div>

        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Tiền thực thu</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatMoney(metrics.collectedMoney)}
          </div>
          <div className="text-[10px] text-emerald-500/80 mt-0.5">Tiền mặt &amp; Chuyển khoản</div>
        </div>

        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Chi phí thực tế đã duyệt</div>
          <div className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {formatMoney(metrics.approvedCosts)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Lệ phí nhà nước &amp; công tác</div>
        </div>

        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Lợi nhuận gộp thực tế</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#17624b] mt-1">
            {formatMoney(metrics.netProfit)}
          </div>
          <div className="text-[10px] text-[#17624b]/80 mt-0.5">Doanh thu − Chi phí duyệt</div>
        </div>
      </div>

      {/* 50/50 Profit Split Allocation Box */}
      <div className="quanly-card border-[#238264]/30 bg-gradient-to-br from-[#edf5ef] to-[#f8fbf7] space-y-4">
        <div className="quanly-section-head border-b border-slate-200 pb-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>🤝</span> Phân chia Lợi nhuận Thực tế (50/50)
            </h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Dựa trên lợi nhuận gộp thực tế: {formatMoney(metrics.netProfit)} sau khi trừ chi phí đã duyệt
            </p>
          </div>
          <span className="shrink-0 text-[10px] px-2.5 py-1 rounded bg-[#dceee4]/10 text-[#17624b] font-semibold border border-[#238264]/20 whitespace-nowrap">
            Tỷ lệ chia: 50% - 50%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {profitAllocations.map((beneficiary, idx) => (
            <div
              key={idx}
              className="p-4 bg-slate-100 border border-slate-200 rounded-xl space-y-2 relative overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-sm truncate">
                    {beneficiary.beneficiary_name}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">{beneficiary.role}</div>
                </div>
                <div className="w-10 h-10 shrink-0 rounded-full bg-[#dceee4]/10 text-[#17624b] flex items-center justify-center font-bold text-xs">
                  {beneficiary.percentage}%
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                <div className="text-[10px] text-slate-600">Số tiền phân bổ thực nhận:</div>
                <div className="text-lg font-mono tabular-nums font-extrabold text-[#17624b]">
                  {formatMoney(beneficiary.allocated_amount)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Costs List Section */}
      <div className="space-y-3">
        <div className="quanly-section-head">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>📋</span> Chi phí phát sinh trong kỳ
          </h2>

          <select
            value={costGroupFilter}
            onChange={(e) => setCostGroupFilter(e.target.value)}
            className="w-full sm:w-auto bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
          >
            <option value="">Tất cả nhóm chi phí</option>
            <option value="Lệ phí nhà nước">Lệ phí nhà nước</option>
            <option value="Công tác phí">Công tác phí</option>
            <option value="Chi phí hồ sơ">Chi phí hồ sơ</option>
          </select>
        </div>

        {/* Mobile Cards List */}
        <div className="space-y-3 md:hidden">
          {filteredCosts.length === 0 ? (
            <div className="quanly-card text-center py-10 text-xs text-slate-500">
              Chưa có chi phí nào.
            </div>
          ) : (
            filteredCosts.map((c) => (
              <article key={c.id} className="quanly-mobile-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/quanly/cases/${c.case_id}`}
                      className="font-mono text-xs font-bold text-[#17624b] hover:underline"
                    >
                      {c.case_number}
                    </Link>
                    <span className="text-slate-500 mx-1.5">·</span>
                    <span className="text-xs font-semibold text-slate-900">{c.customer_name}</span>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                      c.status === "approved"
                        ? "bg-emerald-50/60 text-emerald-700 border border-emerald-800/40"
                        : c.status === "rejected"
                        ? "bg-rose-50/60 text-rose-700 border border-rose-800/40"
                        : "bg-amber-50/60 text-amber-700 border border-amber-800/40"
                    }`}
                  >
                    {c.status === "approved" ? "✓ Đã duyệt" : c.status === "rejected" ? "✕ Từ chối" : "Bản nháp"}
                  </span>
                </div>

                <div className="text-xs text-slate-800 font-medium">{c.description}</div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200">
                  <span className="text-slate-600">
                    {c.cost_group} · {c.incurred_date}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-rose-700 text-sm">
                    {formatMoney(c.amount)}
                  </span>
                </div>

                {c.status !== "approved" && (
                  <div className="quanly-action-bar pt-1">
                    <button
                      type="button"
                      onClick={() => handleApproveCost(c.case_id, c.id, "approved")}
                      className="quanly-btn-gold !py-2 !text-xs"
                    >
                      ✓ Duyệt chi phí
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApproveCost(c.case_id, c.id, "rejected")}
                      className="quanly-btn-danger !py-2 !text-xs"
                    >
                      ✕ Hủy
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        {/* Desktop Costs Table */}
        <div className="quanly-card !p-0 overflow-hidden hidden md:block">
          <div className="quanly-table-scroll" tabIndex={0} role="region" aria-label="Bảng chi phí phát sinh">
            <table className="w-full min-w-[860px] text-left text-sm text-slate-700">
              <thead className="text-xs uppercase text-slate-500 bg-slate-100 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 whitespace-nowrap">Hồ sơ</th>
                  <th className="px-5 py-3">Khách hàng</th>
                  <th className="px-5 py-3 whitespace-nowrap">Nhóm chi phí</th>
                  <th className="px-5 py-3">Mô tả</th>
                  <th className="px-5 py-3 font-mono whitespace-nowrap">Số tiền</th>
                  <th className="px-5 py-3 whitespace-nowrap">Ngày phát sinh</th>
                  <th className="px-5 py-3 whitespace-nowrap">Trạng thái</th>
                  <th className="px-5 py-3 text-right whitespace-nowrap">Duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-xs">
                {filteredCosts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-10 text-slate-500">
                      Chưa có chi phí nào.
                    </td>
                  </tr>
                ) : (
                  filteredCosts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-100/20 transition">
                      <td className="px-5 py-3.5 font-mono text-[#17624b] whitespace-nowrap">
                        <Link href={`/quanly/cases/${c.case_id}`} className="hover:underline">
                          {c.case_number}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">{c.customer_name}</td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{c.cost_group}</td>
                      <td className="px-5 py-3.5 text-slate-800">{c.description}</td>
                      <td className="px-5 py-3.5 font-mono tabular-nums font-bold text-rose-700 whitespace-nowrap">
                        {formatMoney(c.amount)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{c.incurred_date}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            c.status === "approved"
                              ? "bg-emerald-50/60 text-emerald-700 border border-emerald-800/40"
                              : c.status === "rejected"
                              ? "bg-rose-50/60 text-rose-700 border border-rose-800/40"
                              : "bg-amber-50/60 text-amber-700 border border-amber-800/40"
                          }`}
                        >
                          {c.status === "approved" ? "✓ Đã duyệt" : c.status === "rejected" ? "✕ Từ chối" : "Bản nháp"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {c.status !== "approved" && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApproveCost(c.case_id, c.id, "approved")}
                              className="px-2.5 py-1 bg-emerald-50/60 border border-emerald-800/40 text-emerald-700 rounded text-[11px] hover:bg-emerald-50/60"
                            >
                              Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveCost(c.case_id, c.id, "rejected")}
                              className="px-2.5 py-1 bg-rose-50/60 border border-rose-800/40 text-rose-700 rounded text-[11px] hover:bg-rose-50/60"
                            >
                              Hủy
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
