"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CONSULTATION_SERVICE_NAME,
  CONSULTATION_SERVICE_SLUG,
  PRE_PURCHASE_REVIEW_SERVICE_NAME,
  PRE_PURCHASE_REVIEW_SERVICE_SLUG,
  publicServiceOptions,
  serviceCategories,
} from "@/data/public-service-index";

interface StaffMember {
  user_id: string;
  full_name: string;
  role: string;
}

interface LeadEvent {
  id: string;
  lead_id: string;
  event_name: string;
  actor_id: string | null;
  actor_name?: string;
  occurred_at: string;
  metadata?: Record<string, unknown>;
}

interface Lead {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  phone: string;
  service: string;
  vehicle_type: string;
  processing_location: string;
  message: string;
  source_path?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  gclid?: string;
  status: string;
  assigned_to?: string | null;
  contacted_at?: string | null;
  qualified_at?: string | null;
  file_received_at?: string | null;
  completed_at?: string | null;
  lost_reason?: string | null;
  email_status?: string;
  email_last_attempt_at?: string | null;
}

const statusLabels: Record<string, string> = {
  new: "Mới",
  contacted: "Đã liên hệ",
  qualified: "Đủ điều kiện",
  file_received: "Đã nhận hồ sơ",
  completed: "Hoàn tất",
  lost: "Không phù hợp",
};

const serviceLabels: Record<string, string> = Object.fromEntries(
  publicServiceOptions.map((service) => [service.slug, service.name])
);
serviceLabels[CONSULTATION_SERVICE_SLUG] = CONSULTATION_SERVICE_NAME;
serviceLabels[PRE_PURCHASE_REVIEW_SERVICE_SLUG] = PRE_PURCHASE_REVIEW_SERVICE_NAME;

const vehicleLabels: Record<string, string> = {
  oto: "Ô tô",
  "xe-may": "Xe máy",
  khac: "Khác",
};

const eventLabels: Record<string, string> = {
  lead_created: "Tạo yêu cầu mới",
  contacted: "Đã liên hệ khách",
  qualified: "Đủ điều kiện hồ sơ",
  file_received: "Đã nhận hồ sơ gốc",
  completed: "Hoàn tất thủ tục",
  lost: "Hồ sơ không phù hợp",
  assigned: "Phân công xử lý",
  email_resent: "Gửi lại email thông báo",
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState("");
  const [serviceGroupFilter, setServiceGroupFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [assignedFilter, setAssignedFilter] = useState("");

  // Modals & Active state
  const [lostModalLeadId, setLostModalLeadId] = useState<string | null>(null);
  const [lostReasonInput, setLostReasonInput] = useState("");

  const [historyModalLeadId, setHistoryModalLeadId] = useState<string | null>(null);
  const [historyEvents, setHistoryEvents] = useState<LeadEvent[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [actionMessage, setActionMessage] = useState<{ id: string; text: string; type: "success" | "error" } | null>(null);

  const staffMap: Record<string, string> = {};
  for (const s of staffList) {
    staffMap[s.user_id] = s.full_name;
  }

  const refreshData = async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (statusFilter) qs.set("status", statusFilter);
    if (serviceGroupFilter) qs.set("service_group", serviceGroupFilter);
    if (serviceFilter) qs.set("service", serviceFilter);
    if (sourceFilter) qs.set("source", sourceFilter);
    if (assignedFilter) qs.set("assigned_to", assignedFilter);

    try {
      const response = await fetch(`/api/internal/leads?${qs.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setLeads(data.leads || []);
        if (data.staff) {
          setStaffList(data.staff);
        }
      }
    } catch (err) {
      console.error("Lỗi tải khách hàng:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const qs = new URLSearchParams();
    if (statusFilter) qs.set("status", statusFilter);
    if (serviceGroupFilter) qs.set("service_group", serviceGroupFilter);
    if (serviceFilter) qs.set("service", serviceFilter);
    if (sourceFilter) qs.set("source", sourceFilter);
    if (assignedFilter) qs.set("assigned_to", assignedFilter);

    fetch(`/api/internal/leads?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data) {
          setLeads(data.leads || []);
          if (data.staff) setStaffList(data.staff);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Lỗi tải khách hàng:", err);
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [statusFilter, serviceGroupFilter, serviceFilter, sourceFilter, assignedFilter]);

  const updateLead = async (
    id: string,
    updates: { status?: string; lostReason?: string; assignedTo?: string | null }
  ) => {
    try {
      const response = await fetch(`/api/internal/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });

      if (response.ok) {
        setActionMessage({ id, text: "Cập nhật thành công", type: "success" });
        setTimeout(() => setActionMessage(null), 3000);
        void refreshData();
      } else {
        const errData = await response.json().catch(() => ({}));
        alert(errData.error || "Không thể cập nhật.");
      }
    } catch {
      alert("Đã xảy ra lỗi kết nối.");
    }
  };

  const handleStatusChange = (id: string, newStatus: string) => {
    if (newStatus === "lost") {
      setLostModalLeadId(id);
      setLostReasonInput("");
      return;
    }
    void updateLead(id, { status: newStatus });
  };

  const submitLostReason = async () => {
    if (!lostModalLeadId) return;
    const reason = lostReasonInput.trim() || "Không ghi rõ lý do";
    await updateLead(lostModalLeadId, { status: "lost", lostReason: reason });
    setLostModalLeadId(null);
    setLostReasonInput("");
  };

  const handleAssignChange = (id: string, newAssignee: string) => {
    const assignedTo = newAssignee === "unassigned" ? null : newAssignee;
    void updateLead(id, { assignedTo });
  };

  const handleResendEmail = async (id: string) => {
    try {
      setActionMessage({ id, text: "Đang gửi email...", type: "success" });
      const response = await fetch(`/api/internal/leads/${id}/resend`, {
        method: "POST",
      });
      const data = await response.json();

      if (response.ok) {
        const notice = data.simulated
          ? "Đã mô phỏng gửi email (môi trường thử nghiệm)"
          : "Đã gửi lại email thành công";
        setActionMessage({ id, text: notice, type: "success" });
        void refreshData();
      } else {
        setActionMessage({ id, text: data.error || "Gửi email thất bại", type: "error" });
      }
    } catch {
      setActionMessage({ id, text: "Lỗi kết nối khi gửi email", type: "error" });
    }
    setTimeout(() => setActionMessage(null), 4000);
  };

  const handleViewHistory = async (id: string) => {
    setHistoryModalLeadId(id);
    setLoadingHistory(true);
    try {
      const response = await fetch(`/api/internal/leads/${id}`);
      if (response.ok) {
        const data = await response.json();
        setHistoryEvents(data.events || []);
      }
    } catch (err) {
      console.error("Lỗi tải lịch sử:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(dateStr));
    } catch {
      return dateStr;
    }
  };

  // Unique sources for filter
  const existingSources = Array.from(
    new Set(leads.map((l) => l.utm_source).filter(Boolean))
  ) as string[];

  return (
    <div className="quanly-content-container max-w-7xl space-y-6">
      {/* Top Header */}
      <div className="quanly-page-header">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#17624b]">Quản lý khách hàng tiềm năng</h1>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white text-[#12647a] border border-[#00E5FF]/30 whitespace-nowrap tabular-nums">
              {leads.length} yêu cầu
            </span>
          </div>
          <p className="text-slate-600 text-sm mt-1">
            Theo dõi từ liên hệ đầu tiên đến khi bàn giao hồ sơ hoàn tất.
          </p>
        </div>
        <div className="quanly-action-bar">
          <Link
            href="/quanly/quotes"
            className="quanly-btn-secondary"
          >
            ← Quản lý báo giá
          </Link>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="quanly-btn-gold"
          >
            Làm mới
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Trạng thái hồ sơ</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#238264]"
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(statusLabels).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nhóm dịch vụ</label>
            <select
              value={serviceGroupFilter}
              onChange={(e) => {
                setServiceGroupFilter(e.target.value);
                setServiceFilter("");
              }}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#238264]"
            >
              <option value="">Tất cả nhóm</option>
              {serviceCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Dịch vụ</label>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#238264]"
            >
              <option value="">Tất cả dịch vụ</option>
              {!serviceGroupFilter ? (
                <>
                  <option value={CONSULTATION_SERVICE_SLUG}>{CONSULTATION_SERVICE_NAME}</option>
                  <option value={PRE_PURCHASE_REVIEW_SERVICE_SLUG}>{PRE_PURCHASE_REVIEW_SERVICE_NAME}</option>
                </>
              ) : null}
              {publicServiceOptions
                .filter((service) => !serviceGroupFilter || service.category === serviceGroupFilter)
                .map((service) => (
                  <option key={service.slug} value={service.slug}>{service.name}</option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nguồn (UTM Source)</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#238264]"
            >
              <option value="">Tất cả nguồn</option>
              {existingSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Người phụ trách</label>
            <select
              value={assignedFilter}
              onChange={(e) => setAssignedFilter(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#238264]"
            >
              <option value="">Tất cả người phụ trách</option>
              <option value="unassigned">Chưa phân công</option>
              {staffList.map((st) => (
                <option key={st.user_id} value={st.user_id}>
                  {st.full_name} ({st.role === "owner" ? "Chủ hệ thống" : "Nhân viên"})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Leads List */}
      <div className="space-y-4">
        {loading ? (
          <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
            Đang tải dữ liệu khách hàng...
          </div>
        ) : leads.length === 0 ? (
          <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
            Không tìm thấy khách hàng nào phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          leads.map((lead) => {
            const assignedStaffName = lead.assigned_to
              ? staffMap[lead.assigned_to] || "Chưa xác định"
              : "Chưa phân công";

            return (
              <article
                key={lead.id}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 shadow-lg transition-colors"
              >
                <div className="flex flex-col lg:flex-row justify-between gap-6">
                  {/* Left Column: Lead Info */}
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="font-bold text-slate-900 text-lg tracking-wide">{lead.name}</h2>
                      <a
                        href={`tel:${lead.phone}`}
                        className="font-mono text-[#17624b] font-semibold hover:underline bg-[#D4AF37]/10 px-2.5 py-0.5 rounded border border-[#238264]/30 text-sm"
                      >
                        {lead.phone}
                      </a>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          lead.status === "completed"
                            ? "bg-emerald-500/20 text-emerald-700 border border-emerald-500/30"
                            : lead.status === "lost"
                            ? "bg-rose-500/20 text-rose-700 border border-rose-500/30"
                            : lead.status === "new"
                            ? "bg-amber-500/20 text-amber-700 border border-amber-500/30"
                            : "bg-blue-500/20 text-blue-700 border border-blue-500/30"
                        }`}
                      >
                        {statusLabels[lead.status] || lead.status}
                      </span>

                      {lead.email_status && (
                        <span
                          className={`text-xs px-2 py-0.5 rounded border ${
                            lead.email_status === "sent"
                              ? "bg-teal-50/30 text-teal-700 border-teal-700/50"
                              : lead.email_status === "failed"
                              ? "bg-red-50/30 text-red-700 border-red-700/50"
                              : "bg-slate-100 text-slate-600 border-slate-300"
                          }`}
                          title={`Email lần cuối: ${formatDate(lead.email_last_attempt_at)}`}
                        >
                          Email: {lead.email_status === "sent" ? "Đã gửi" : lead.email_status === "failed" ? "Lỗi gửi" : "Chờ gửi"}
                        </span>
                      )}
                    </div>

                    {/* Metadata line */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#12647a]">
                        {serviceLabels[lead.service] || lead.service}
                      </span>
                      <span>·</span>
                      <span>{vehicleLabels[lead.vehicle_type] || lead.vehicle_type}</span>
                      <span>·</span>
                      <span className="text-slate-600">{lead.processing_location}</span>
                    </div>

                    {/* Customer Message */}
                    <div className="bg-white rounded-lg p-3 text-sm text-slate-700 border border-slate-200/80">
                      <span className="text-slate-500 text-xs block mb-1">Nội dung ghi chú của khách:</span>
                      {lead.message || <span className="text-slate-500 italic">Không có ghi chú thêm</span>}
                    </div>

                    {/* Lost reason notice if any */}
                    {lead.status === "lost" && lead.lost_reason && (
                      <div className="bg-rose-50/30 border border-rose-800/50 rounded-lg p-2.5 text-xs text-rose-700">
                        <strong className="font-semibold">Lý do không phù hợp:</strong> {lead.lost_reason}
                      </div>
                    )}

                    {/* Timeline timestamps */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1 border-t border-slate-200/70 text-slate-600">
                      <div>
                        <span className="text-slate-500 block">Tiếp nhận:</span>
                        {formatDate(lead.created_at)}
                      </div>
                      <div>
                        <span className="text-slate-500 block">Đã liên hệ:</span>
                        {formatDate(lead.contacted_at)}
                      </div>
                      <div>
                        <span className="text-slate-500 block">Đã nhận hồ sơ:</span>
                        {formatDate(lead.file_received_at)}
                      </div>
                      <div>
                        <span className="text-slate-500 block">Hoàn tất:</span>
                        {formatDate(lead.completed_at)}
                      </div>
                    </div>

                    {/* Tracking details */}
                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Nguồn: <strong className="text-slate-600">{lead.utm_source || "Trực tiếp"}</strong></span>
                      {lead.utm_campaign && <span>Chiến dịch: <strong className="text-slate-600">{lead.utm_campaign}</strong></span>}
                      {lead.gclid && <span className="text-[#12647a]">Google Ads (GCLID)</span>}
                    </div>
                  </div>

                  {/* Right Column: Actions & Controls */}
                  <div className="flex flex-col justify-between items-start lg:items-end gap-4 w-full lg:w-[270px] lg:shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-200">
                    <div className="w-full space-y-3">
                      {/* Status Selector */}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Cập nhật trạng thái
                        </label>
                        <select
                          value={lead.status}
                          onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#238264]"
                        >
                          <option value="new">Mới</option>
                          <option value="contacted">Đã liên hệ</option>
                          <option value="qualified">Đủ điều kiện</option>
                          <option value="file_received">Đã nhận hồ sơ</option>
                          <option value="completed">Hoàn tất</option>
                          <option value="lost">Không phù hợp</option>
                        </select>
                      </div>

                      {/* Staff Assignee Selector */}
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Người phụ trách: <span className="text-slate-700 font-semibold">{assignedStaffName}</span>
                        </label>
                        <select
                          value={lead.assigned_to || "unassigned"}
                          onChange={(e) => handleAssignChange(lead.id, e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#00E5FF]"
                        >
                          <option value="unassigned">Chưa phân công</option>
                          {staffList.map((st) => (
                            <option key={st.user_id} value={st.user_id}>
                              {st.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Action buttons & feedback */}
                    <div className="w-full space-y-2">
                      {actionMessage && actionMessage.id === lead.id && (
                        <div
                          className={`text-xs px-2.5 py-1.5 rounded text-center ${
                            actionMessage.type === "success"
                              ? "bg-emerald-50/60 text-emerald-700 border border-emerald-800/60"
                              : "bg-rose-50/60 text-rose-700 border border-rose-800/60"
                          }`}
                        >
                          {actionMessage.text}
                        </div>
                      )}

                      <div className="quanly-action-bar">
                        <button
                          type="button"
                          onClick={() => handleViewHistory(lead.id)}
                          className="quanly-btn-secondary !px-3 !py-2 text-xs"
                        >
                          Lịch sử xử lý
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResendEmail(lead.id)}
                          className="px-3 py-2 rounded-lg bg-teal-50/40 border border-teal-700/50 hover:bg-teal-50/60 text-xs font-semibold text-teal-700 transition-colors whitespace-nowrap"
                          title="Gửi lại thông báo email cho quản trị viên"
                        >
                          Gửi lại email
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Lost Reason Modal */}
      {lostModalLeadId && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
            <h3 className="text-lg font-bold text-rose-700 mb-2">Đánh dấu hồ sơ không phù hợp</h3>
            <p className="text-xs text-slate-600 mb-4">
              Vui lòng nhập lý do cụ thể (ví dụ: hồ sơ tranh chấp, xe mất nguồn gốc, khách hủy lịch, v.v.)
            </p>
            <textarea
              value={lostReasonInput}
              onChange={(e) => setLostReasonInput(e.target.value)}
              placeholder="Nhập lý do tại đây..."
              rows={3}
              className="w-full bg-white border border-slate-300 rounded-lg p-3 text-sm text-slate-800 focus:outline-none focus:border-rose-400 mb-4"
            />
            <div className="quanly-action-bar pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setLostModalLeadId(null)}
                className="quanly-btn-secondary"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void submitLostReason()}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white whitespace-nowrap"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Events Modal */}
      {historyModalLeadId && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xl max-w-lg w-full p-5 sm:p-6 shadow-2xl max-h-[90dvh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-lg font-bold text-[#17624b]">Lịch sử xử lý hồ sơ</h3>
              <button
                type="button"
                onClick={() => setHistoryModalLeadId(null)}
                aria-label="Đóng lịch sử"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-emerald-50 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {loadingHistory ? (
                <div className="text-center py-8 text-slate-500">Đang tải lịch sử...</div>
              ) : historyEvents.length === 0 ? (
                <div className="text-center py-8 text-slate-500">Chưa ghi nhận sự kiện nào.</div>
              ) : (
                historyEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="bg-white border border-slate-200/80 rounded-lg p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-[#12647a]">
                        {eventLabels[evt.event_name] || evt.event_name}
                      </span>
                      <span className="text-slate-500 tabular-nums">{formatDate(evt.occurred_at)}</span>
                    </div>
                    <div className="text-slate-600">
                      Thực hiện bởi:{" "}
                      <span className="text-slate-800 font-medium">
                        {evt.actor_name || (evt.actor_id ? staffMap[evt.actor_id] || "Nhân viên" : "Hệ thống")}
                      </span>
                    </div>
                    {evt.metadata && Object.keys(evt.metadata).length > 0 && (
                      <div className="mt-1 text-slate-500 font-mono text-[11px] bg-slate-50 p-1.5 rounded break-all">
                        {JSON.stringify(evt.metadata)}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 mt-4 quanly-action-bar quanly-action-bar-single">
              <button
                type="button"
                onClick={() => setHistoryModalLeadId(null)}
                className="quanly-btn-secondary"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
