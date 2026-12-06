"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface CaseSummary {
  id: string;
  case_number: string;
  status: "new" | "processing" | "completed";
  customer: {
    name: string;
    phone: string;
    type?: string;
    company_name?: string;
    zalo_name?: string;
  };
  vehicles: Array<{
    license_plate?: string;
    brand?: string;
    model?: string;
    fleet_description?: string;
    vehicle_count?: number;
  }>;
  items: Array<{
    service_name: string;
    quoted_price: number;
    adjusted_price: number;
    final_price: number;
  }>;
  documents: Array<{
    document_name: string;
    status: "required" | "received" | "missing";
  }>;
  estimated_amount: number;
  final_amount: number;
  is_locked: boolean;
  assigned_name?: string;
  received_at: string;
}

const statusConfig = {
  new: { label: "Mới tiếp nhận", bg: "bg-blue-500/10", text: "text-blue-700", border: "border-blue-500/30" },
  processing: { label: "Đang xử lý", bg: "bg-amber-500/10", text: "text-amber-700", border: "border-amber-500/30" },
  completed: { label: "Hoàn thành", bg: "bg-emerald-500/10", text: "text-emerald-700", border: "border-emerald-500/30" },
};

function formatMoney(amount: number): string {
  return amount.toLocaleString("vi-VN") + "đ";
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, "0")}/${(d.getMonth() + 1).toString().padStart(2, "0")}/${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

export default function CasesListPage() {
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    async function loadCases() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (statusFilter) params.set("status", statusFilter);
        if (searchQuery) params.set("q", searchQuery);

        const res = await fetch(`/api/internal/cases?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (!ignore) setCases(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) console.warn("Lỗi tải hồ sơ:", err);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    const timer = window.setTimeout(() => void loadCases(), searchQuery ? 300 : 0);
    return () => {
      ignore = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [statusFilter, searchQuery]);

  const countAll = cases.length;
  const countNew = cases.filter((c) => c.status === "new").length;
  const countProcessing = cases.filter((c) => c.status === "processing").length;
  const countCompleted = cases.filter((c) => c.status === "completed").length;

  const filterButtons: Array<{ value: string; label: string; activeClass: string; idleClass: string }> = [
    {
      value: "",
      label: `Tất cả (${countAll})`,
      activeClass: "bg-white text-slate-900 shadow-sm",
      idleClass: "text-slate-600 hover:text-slate-800",
    },
    {
      value: "new",
      label: `Mới tiếp nhận (${countNew})`,
      activeClass: "bg-blue-50/40 text-blue-700 shadow-sm",
      idleClass: "text-slate-600 hover:text-blue-700",
    },
    {
      value: "processing",
      label: `Đang xử lý (${countProcessing})`,
      activeClass: "bg-amber-50/40 text-amber-700 shadow-sm",
      idleClass: "text-slate-600 hover:text-amber-700",
    },
    {
      value: "completed",
      label: `Hoàn thành (${countCompleted})`,
      activeClass: "bg-emerald-50/40 text-emerald-700 shadow-sm",
      idleClass: "text-slate-600 hover:text-emerald-700",
    },
  ];

  return (
    <div className="quanly-content-container">
      {/* Top Header */}
      <div className="quanly-page-header">
        <div className="quanly-page-title-group">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            📂 Quản lý Hồ sơ Thực hiện
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Theo dõi tiến độ thực hiện dịch vụ xe, kiểm tra checklist giấy tờ và nghiệm thu giá
          </p>
        </div>

        <div className="quanly-action-bar quanly-action-bar-single">
          <Link href="/quanly/cases/create" className="quanly-btn-primary">
            <span>＋</span>
            <span>Tiếp nhận hồ sơ mới</span>
          </Link>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="bg-white p-1 rounded-xl border border-slate-200 min-w-0">
          <div className="quanly-scroll-tabs" role="group" aria-label="Lọc trạng thái hồ sơ">
            {filterButtons.map((btn) => {
              const active = statusFilter === btn.value;
              return (
                <button
                  key={btn.value || "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={(e) => {
                    setStatusFilter(btn.value);
                    e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                    active ? btn.activeClass : btn.idleClass
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative w-full md:w-72 lg:w-80">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xs">🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã HS, tên khách, SĐT, biển số..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-8 py-2.5 text-xs text-slate-800 placeholder-gray-500 focus:outline-none focus:border-[#238264]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 text-xs p-1"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Mobile Cards List */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="quanly-card text-center py-10 text-xs text-slate-500">
            Đang tải danh sách hồ sơ...
          </div>
        ) : cases.length === 0 ? (
          <div className="quanly-card text-center py-10 text-xs text-slate-500">
            Chưa có hồ sơ nào phù hợp với bộ lọc tìm kiếm.
          </div>
        ) : (
          cases.map((c) => {
            const badge = statusConfig[c.status] || statusConfig.new;
            const primaryVehicle = c.vehicles[0];
            const receivedDocs = c.documents.filter((d) => d.status === "received").length;
            const totalDocs = c.documents.length;
            const isAdjusted = c.final_amount !== c.estimated_amount;

            return (
              <article key={c.id} className="quanly-mobile-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/quanly/cases/${c.id}`}
                      className="font-mono text-sm font-bold text-[#17624b] hover:underline"
                    >
                      {c.case_number}
                    </Link>
                    {c.is_locked && (
                      <span className="ml-2 inline-block text-[10px] px-1.5 py-0.5 rounded bg-purple-50/60 text-purple-700 border border-purple-800/50">
                        🔒 Đã khóa
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-[11px] px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${badge.bg} ${badge.text} border ${badge.border}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">{c.customer.name}</div>
                    <div className="text-[11px] text-slate-600 font-mono mt-0.5 truncate">
                      {c.customer.phone}
                      {c.customer.zalo_name ? ` (${c.customer.zalo_name})` : ""}
                    </div>
                    {c.customer.company_name && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        🏢 {c.customer.company_name}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums font-bold text-emerald-700 text-sm">
                      {formatMoney(c.final_amount)}
                    </div>
                    {isAdjusted ? (
                      <div className="text-[10px] text-amber-700/80 line-through">
                        {formatMoney(c.estimated_amount)}
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-500">{c.items.length} dịch vụ</div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                  <div className="min-w-0">
                    <span className="text-slate-500 block">Phương tiện</span>
                    {primaryVehicle?.license_plate ? (
                      <span className="font-mono font-bold text-slate-800 inline-block mt-0.5">
                        {primaryVehicle.license_plate}
                      </span>
                    ) : primaryVehicle?.fleet_description ? (
                      <span className="text-amber-700 truncate block mt-0.5">
                        🚚 {primaryVehicle.fleet_description}
                      </span>
                    ) : (
                      <span className="text-slate-500 italic">Chưa có</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-500 block">
                      Giấy tờ ({receivedDocs}/{totalDocs}) · {formatDate(c.received_at)}
                    </span>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          receivedDocs === totalDocs && totalDocs > 0 ? "bg-emerald-500" : "bg-amber-500"
                        }`}
                        style={{ width: `${totalDocs > 0 ? (receivedDocs / totalDocs) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div
                  className={
                    c.status === "completed"
                      ? "quanly-action-bar pt-1"
                      : "quanly-action-bar quanly-action-bar-single pt-1"
                  }
                >
                  <Link href={`/quanly/cases/${c.id}`} className="quanly-btn-secondary !py-2 !text-xs">
                    Xử lý hồ sơ →
                  </Link>
                  {c.status === "completed" && (
                    <Link
                      href={`/quanly/invoices/create?caseId=${c.id}`}
                      className="quanly-btn-gold !py-2 !text-xs"
                    >
                      🧾 Lập phiếu thu
                    </Link>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Desktop Cases Table */}
      <div className="quanly-card !p-0 overflow-hidden hidden md:block">
        <div className="quanly-table-scroll" tabIndex={0} role="region" aria-label="Danh sách hồ sơ">
          <table className="w-full min-w-[920px] text-left text-sm text-slate-700">
            <thead className="text-xs uppercase text-slate-500 bg-slate-100 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5 whitespace-nowrap">Mã hồ sơ</th>
                <th className="px-5 py-3.5">Khách hàng</th>
                <th className="px-5 py-3.5">Phương tiện</th>
                <th className="px-5 py-3.5 whitespace-nowrap">Giấy tờ</th>
                <th className="px-5 py-3.5 whitespace-nowrap">Trạng thái</th>
                <th className="px-5 py-3.5 whitespace-nowrap">Giá trị thực hiện</th>
                <th className="px-5 py-3.5 whitespace-nowrap">Ngày nhận</th>
                <th className="px-5 py-3.5 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-500">
                    Đang tải danh sách hồ sơ...
                  </td>
                </tr>
              ) : cases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-500">
                    Chưa có hồ sơ nào phù hợp với bộ lọc tìm kiếm.
                  </td>
                </tr>
              ) : (
                cases.map((c) => {
                  const badge = statusConfig[c.status] || statusConfig.new;
                  const primaryVehicle = c.vehicles[0];
                  const receivedDocs = c.documents.filter((d) => d.status === "received").length;
                  const totalDocs = c.documents.length;
                  const isAdjusted = c.final_amount !== c.estimated_amount;

                  return (
                    <tr key={c.id} className="hover:bg-slate-100/20 transition">
                      <td className="px-5 py-4 font-mono font-medium text-slate-900 text-xs whitespace-nowrap">
                        <Link
                          href={`/quanly/cases/${c.id}`}
                          className="text-[#17624b] hover:underline flex items-center gap-1.5 font-bold"
                        >
                          {c.case_number}
                        </Link>
                        {c.is_locked && (
                          <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-purple-50/60 text-purple-700 border border-purple-800/50">
                            🔒 Đã khóa nghiệm thu
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900 text-xs">{c.customer.name}</div>
                        <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                          {c.customer.phone}
                          {c.customer.zalo_name && (
                            <span className="text-[#38bdf8] ml-1">({c.customer.zalo_name})</span>
                          )}
                        </div>
                        {c.customer.company_name && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[180px]">
                            🏢 {c.customer.company_name}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 text-xs">
                        {primaryVehicle?.license_plate ? (
                          <div>
                            <span className="font-mono font-bold text-slate-800 bg-slate-50 px-2 py-0.5 rounded border border-slate-300 whitespace-nowrap">
                              {primaryVehicle.license_plate}
                            </span>
                            <div className="text-[11px] text-slate-600 mt-1">
                              {primaryVehicle.brand} {primaryVehicle.model}
                            </div>
                          </div>
                        ) : primaryVehicle?.fleet_description ? (
                          <div>
                            <span className="font-medium text-amber-700">
                              🚚 {primaryVehicle.fleet_description}
                            </span>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              Số lượng: {primaryVehicle.vehicle_count || 1} xe
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Chưa có thông tin xe</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-xs whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-semibold ${
                              receivedDocs === totalDocs && totalDocs > 0 ? "text-emerald-700" : "text-amber-700"
                            }`}
                          >
                            {receivedDocs}/{totalDocs}
                          </span>
                          <span className="text-slate-500 text-[11px]">đã nhận</span>
                        </div>
                        <div className="w-20 bg-slate-100 rounded-full h-1.5 mt-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              receivedDocs === totalDocs && totalDocs > 0 ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                            style={{ width: `${totalDocs > 0 ? (receivedDocs / totalDocs) * 100 : 0}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-5 py-4 text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full font-medium ${badge.bg} ${badge.text} border ${badge.border}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="px-5 py-4 font-mono tabular-nums text-xs whitespace-nowrap">
                        <div className="font-bold text-emerald-700 text-sm">
                          {formatMoney(c.final_amount)}
                        </div>
                        {isAdjusted ? (
                          <div className="text-[10px] text-amber-700/80 line-through">
                            Gốc: {formatMoney(c.estimated_amount)}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-500">{c.items.length} dịch vụ</div>
                        )}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-600 whitespace-nowrap">
                        <div>{formatDate(c.received_at)}</div>
                        <div className="text-[10px] text-slate-500">
                          {c.assigned_name || "Phạm Xuân Định"}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/quanly/cases/${c.id}`}
                            className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-800 hover:text-slate-900 hover:bg-slate-200 transition"
                          >
                            Xử lý →
                          </Link>
                          {c.status === "completed" && (
                            <Link
                              href={`/quanly/invoices/create?caseId=${c.id}`}
                              className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-50/60 border border-emerald-800/40 text-emerald-700 hover:bg-emerald-50/60 transition"
                              title="Xuất phiếu thanh toán cho khách"
                            >
                              Tạo phiếu
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
