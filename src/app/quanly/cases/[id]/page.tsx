"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  CUSTOM_DOCUMENT_OPTION,
  STANDARD_DOCUMENT_CATALOG,
} from "../../lib/document-catalog";

interface CaseDetail {
  id: string;
  case_number: string;
  quote_id?: string;
  quote_number?: string;
  status: "new" | "processing" | "completed";
  customer: {
    id: string;
    name: string;
    phone: string;
    type?: string;
    company_name?: string;
    tax_id?: string;
    zalo_name?: string;
    address?: string;
  };
  vehicles: Array<{
    id: string;
    license_plate?: string;
    owner_name?: string;
    brand?: string;
    model?: string;
    engine_number?: string;
    chassis_number?: string;
    address?: string;
    fleet_description?: string;
    vehicle_count: number;
  }>;
  items: Array<{
    id: string;
    service_name: string;
    quoted_price: number;
    adjusted_price: number;
    quantity: number;
    adjustment_reason?: string;
    final_price: number;
  }>;
  documents: Array<{
    id: string;
    document_name: string;
    status: "required" | "received" | "missing";
    note?: string;
    verified_by?: string;
    verified_at?: string;
  }>;
  costs: Array<{
    id: string;
    cost_group: string;
    description: string;
    amount: number;
    incurred_date: string;
    status: "draft" | "approved" | "rejected";
    submitted_by?: string;
    approved_by?: string;
    approved_at?: string;
  }>;
  estimated_amount: number;
  final_amount: number;
  is_locked: boolean;
  locked_at?: string;
  notes?: string;
  assigned_name?: string;
  received_at: string;
  completed_at?: string;
  audit_logs: Array<{
    id: string;
    action: string;
    actor_name: string;
    timestamp: string;
    details?: string;
  }>;
}

function formatMoney(amount: number): string {
  return (amount || 0).toLocaleString("vi-VN") + "đ";
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return `${d.toLocaleDateString("vi-VN")} ${d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;
  } catch {
    return dateStr;
  }
}

export default function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"services" | "documents" | "costs" | "timeline">("services");
  const [refreshKey, setRefreshKey] = useState(0);

  // State for Price Adjustment Modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [newAdjustedPrice, setNewAdjustedPrice] = useState<number>(0);
  const [newAdjustmentReason, setNewAdjustmentReason] = useState<string>("");
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustError, setAdjustError] = useState("");

  // State for Add Cost Modal
  const [costModalOpen, setCostModalOpen] = useState(false);
  const [costGroup, setCostGroup] = useState("Chi phí hồ sơ");
  const [costDescription, setCostDescription] = useState("");
  const [costAmount, setCostAmount] = useState<number>(0);
  const [costSubmitting, setCostSubmitting] = useState(false);

  // State for Cavet OCR Modal
  const [ocrModalOpen, setOcrModalOpen] = useState(false);
  const [ocrImagePreview, setOcrImagePreview] = useState<string | null>(null);
  const [ocrScanning, setOcrScanning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "ready" | "scanning" | "success" | "error">("idle");
  const [ocrConfidence, setOcrConfidence] = useState<string>("");
  const [ocrStoragePath, setOcrStoragePath] = useState<string>("");
  const [ocrError, setOcrError] = useState("");
  const [ocrForm, setOcrForm] = useState({
    licensePlate: "",
    ownerName: "",
    brand: "",
    model: "",
    engineNumber: "",
    chassisNumber: "",
    address: "",
  });
  const [ocrSaving, setOcrSaving] = useState(false);

  // State for Document Checklist catalog & custom input
  const [selectedDocCatalogId, setSelectedDocCatalogId] = useState("");
  const [customDocName, setCustomDocName] = useState("");
  const [customDocNote, setCustomDocNote] = useState("");
  const [customDocStatus, setCustomDocStatus] = useState<"required" | "received" | "missing">("required");
  const [docSaving, setDocSaving] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function loadCaseData() {
      try {
        const res = await fetch(`/api/internal/cases/${id}`);
        if (!res.ok) {
          throw new Error("Không thể tải thông tin hồ sơ");
        }
        const data = await res.json();
        if (!ignore) {
          setCaseData(data);
          setError("");
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Đã có lỗi xảy ra");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadCaseData();
    return () => {
      ignore = true;
    };
  }, [id, refreshKey]);

  function reloadCase() {
    setRefreshKey((k) => k + 1);
  }

  async function handleStatusChange(newStatus: "new" | "processing" | "completed") {
    if (!caseData) return;
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_status", status: newStatus }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Không thể cập nhật trạng thái");
        return;
      }
      await reloadCase();
    } catch {
      alert("Lỗi kết nối");
    }
  }

  async function handleDocStatusChange(docId: string, status: "required" | "received" | "missing") {
    if (!caseData) return;
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_documents",
          documents: [{ id: docId, status }],
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Không thể cập nhật giấy tờ");
        return;
      }
      await reloadCase();
    } catch {
      alert("Lỗi kết nối");
    }
  }

  async function handleAddDocument(e?: React.FormEvent) {
    e?.preventDefault();
    if (!caseData || caseData.is_locked || !selectedDocCatalogId) return;

    let docName = "";
    let docNote = "";
    let docStatus: "required" | "received" | "missing" = "required";

    if (selectedDocCatalogId === CUSTOM_DOCUMENT_OPTION) {
      docName = customDocName.trim();
      docNote = customDocNote.trim();
      docStatus = customDocStatus;
      if (!docName) {
        alert("Vui lòng nhập tên giấy tờ cần thu.");
        return;
      }
    } else {
      const item = STANDARD_DOCUMENT_CATALOG.find((c) => c.id === selectedDocCatalogId);
      if (!item) return;
      docName = item.name;
      docNote = item.defaultNote;
    }

    setDocSaving(true);
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_document",
          document: {
            document_name: docName,
            status: docStatus,
            note: docNote || undefined,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        alert(err?.error || "Không thể thêm giấy tờ");
        return;
      }
      setCustomDocName("");
      setCustomDocNote("");
      setCustomDocStatus("required");
      setSelectedDocCatalogId("");
      reloadCase();
    } catch {
      alert("Lỗi kết nối");
    } finally {
      setDocSaving(false);
    }
  }

  async function handleDeleteDocument(docId: string, docName: string) {
    if (!caseData || caseData.is_locked) return;
    if (!window.confirm(`Xóa "${docName}" khỏi checklist giấy tờ?`)) return;
    setDocSaving(true);
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_document",
          document_id: docId,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        alert(err?.error || "Không thể xóa giấy tờ");
        return;
      }
      reloadCase();
    } catch {
      alert("Lỗi kết nối");
    } finally {
      setDocSaving(false);
    }
  }

  async function handleSaveAdjustment(e: React.FormEvent) {
    e.preventDefault();
    setAdjustError("");

    if (!editingItemId || !caseData) return;
    const targetItem = caseData.items.find((i) => i.id === editingItemId);
    if (!targetItem) return;

    if (newAdjustedPrice !== targetItem.quoted_price && !newAdjustmentReason.trim()) {
      setAdjustError("Bắt buộc phải nhập lý do khi thay đổi đơn giá so với giá báo ban đầu.");
      return;
    }

    setAdjustSubmitting(true);
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adjust_items",
          items: [
            {
              id: editingItemId,
              adjusted_price: newAdjustedPrice,
              adjustment_reason: newAdjustmentReason.trim(),
            },
          ],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể điều chỉnh giá");
      }

      setAdjustModalOpen(false);
      setEditingItemId(null);
      await reloadCase();
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : "Đã có lỗi xảy ra");
    } finally {
      setAdjustSubmitting(false);
    }
  }

  async function handleAddCost(e: React.FormEvent) {
    e.preventDefault();
    if (!costDescription.trim() || costAmount <= 0) {
      alert("Vui lòng nhập mô tả chi phí và số tiền hợp lệ");
      return;
    }

    setCostSubmitting(true);
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_cost",
          cost: {
            cost_group: costGroup,
            description: costDescription.trim(),
            amount: costAmount,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Không thể thêm chi phí");
        return;
      }
      setCostModalOpen(false);
      setCostDescription("");
      setCostAmount(0);
      await reloadCase();
    } catch {
      alert("Lỗi kết nối");
    } finally {
      setCostSubmitting(false);
    }
  }

  async function handleApproveCost(costId: string, approveStatus: "approved" | "rejected") {
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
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
      await reloadCase();
    } catch {
      alert("Lỗi kết nối");
    }
  }

  async function handleToggleLock() {
    if (!confirm(caseData?.is_locked ? "Mở khóa hồ sơ này để chỉnh sửa?" : "Khóa và chốt số liệu nghiệm thu cho hồ sơ này?")) {
      return;
    }
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_lock" }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || "Không thể khóa/mở khóa hồ sơ");
        return;
      }
      await reloadCase();
    } catch {
      alert("Lỗi kết nối");
    }
  }

  function handleOpenOcrModal() {
    const v = caseData?.vehicles?.[0];
    setOcrForm({
      licensePlate: v?.license_plate || "",
      ownerName: v?.owner_name || "",
      brand: v?.brand || "",
      model: v?.model || "",
      engineNumber: v?.engine_number || "",
      chassisNumber: v?.chassis_number || "",
      address: v?.address || "",
    });
    setOcrImagePreview(null);
    setOcrError("");
    setOcrStatus("idle");
    setOcrConfidence("");
    setOcrStoragePath("");
    setOcrModalOpen(true);
  }

  function handleOcrFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setOcrError("Ảnh vượt quá kích thước 8MB. Vui lòng chọn ảnh nhỏ hơn.");
      setOcrStatus("error");
      return;
    }
    setOcrError("");
    setOcrStatus("ready");
    const reader = new FileReader();
    reader.onload = () => {
      setOcrImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  async function handleScanCavetWithAi() {
    if (!ocrImagePreview) {
      setOcrError("Vui lòng tải ảnh lên trước khi quét AI.");
      setOcrStatus("error");
      return;
    }
    setOcrScanning(true);
    setOcrStatus("scanning");
    setOcrError("");
    try {
      const res = await fetch("/api/internal/ocr/cavet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: ocrImagePreview,
          caseId: id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể quét ảnh bằng Gemini");
      }
      if (data.data) {
        setOcrForm({
          licensePlate: data.data.licensePlate || ocrForm.licensePlate,
          ownerName: data.data.ownerName || ocrForm.ownerName,
          brand: data.data.brand || ocrForm.brand,
          model: data.data.model || ocrForm.model,
          engineNumber: data.data.engineNumber || ocrForm.engineNumber,
          chassisNumber: data.data.chassisNumber || ocrForm.chassisNumber,
          address: data.data.address || ocrForm.address,
        });
        setOcrStatus("success");
        setOcrConfidence(data.confidence || "high");
        setOcrStoragePath(data.storagePath || "");
      }
    } catch (err) {
      setOcrStatus("error");
      setOcrError(err instanceof Error ? err.message : "Lỗi xử lý OCR");
    } finally {
      setOcrScanning(false);
    }
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setOcrSaving(true);
    try {
      const res = await fetch(`/api/internal/cases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_vehicle",
          vehicle: {
            license_plate: ocrForm.licensePlate.trim().toUpperCase(),
            owner_name: ocrForm.ownerName.trim(),
            brand: ocrForm.brand.trim(),
            model: ocrForm.model.trim(),
            engine_number: ocrForm.engineNumber.trim(),
            chassis_number: ocrForm.chassisNumber.trim(),
            address: ocrForm.address.trim(),
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Không thể cập nhật thông tin xe");
      }
      setOcrModalOpen(false);
      await reloadCase();
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : "Đã có lỗi xảy ra");
    } finally {
      setOcrSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="quanly-content-container text-center py-24 text-slate-600">
        Đang tải thông tin hồ sơ...
      </div>
    );
  }

  if (error || !caseData) {
    return (
      <div className="quanly-content-container py-12 text-center space-y-4">
        <div className="text-red-700 text-sm">⚠️ {error || "Hồ sơ không tồn tại"}</div>
        <Link href="/quanly/cases" className="quanly-btn-secondary inline-flex">
          ← Quay lại danh sách hồ sơ
        </Link>
      </div>
    );
  }

  const primaryVehicle = caseData.vehicles[0];
  const approvedCosts = (caseData.costs || [])
    .filter((c) => c.status === "approved")
    .reduce((sum, c) => sum + c.amount, 0);
  const netEstimated = Math.max(0, caseData.final_amount - approvedCosts);

  return (
    <div className="quanly-content-container max-w-6xl">
      {/* Top Header Bar */}
      <div className="quanly-page-header">
        <div className="quanly-page-title-group">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/quanly/cases"
              className="text-xs text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 inline-flex items-center"
            >
              ← Danh sách hồ sơ
            </Link>
            <span className="font-mono text-sm font-bold text-[#17624b]">
              {caseData.case_number}
            </span>
            {caseData.is_locked && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-purple-50/60 text-purple-700 border border-purple-800/40">
                🔒 Đã khóa nghiệm thu
              </span>
            )}
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span>{caseData.customer.name}</span>
            <span className="text-xs font-normal text-slate-600 font-mono">
              ({caseData.customer.phone})
            </span>
            {caseData.customer.company_name && (
              <span className="text-xs text-amber-700 font-normal">
                · {caseData.customer.company_name}
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Ngày tiếp nhận: {formatDate(caseData.received_at)} • Người phụ trách:{" "}
            {caseData.assigned_name || "Phạm Xuân Định"}
          </p>
        </div>

        {/* Operational Actions */}
        <div className="quanly-action-bar">
          {caseData.status === "new" && (
            <button
              type="button"
              onClick={() => handleStatusChange("processing")}
              className="quanly-btn-gold"
            >
              ▶ Bắt đầu xử lý
            </button>
          )}

          {caseData.status === "processing" && (
            <button
              type="button"
              onClick={() => handleStatusChange("completed")}
              className="quanly-btn-gold"
            >
              ✓ Đánh dấu Hoàn thành
            </button>
          )}

          {caseData.status === "completed" && (
            <Link href={`/quanly/invoices/create?caseId=${caseData.id}`} className="quanly-btn-primary">
              🧾 Lập Phiếu thanh toán
            </Link>
          )}

          <button
            type="button"
            onClick={handleToggleLock}
            className={`quanly-btn-secondary ${
              caseData.is_locked ? "!border-purple-700/60 !bg-purple-50/40 !text-purple-700" : ""
            }`}
            title="Khóa/Mở khóa số liệu nghiệm thu (Chỉ Owner)"
          >
            {caseData.is_locked ? "🔓 Mở khóa" : "🔒 Khóa nghiệm thu"}
          </button>
        </div>
      </div>

      {/* Stepper Pipeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-0 text-xs">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${
                caseData.status === "new"
                  ? "bg-blue-500 text-black shadow-md shadow-blue-500/30"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              1
            </span>
            <span className={caseData.status === "new" ? "text-blue-700 font-bold" : "text-slate-600"}>
              Mới tiếp nhận
            </span>
          </div>
          <div className="hidden sm:block flex-1 h-0.5 mx-3 bg-slate-100" />
          <div className="flex items-center gap-2.5">
            <span
              className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${
                caseData.status === "processing"
                  ? "bg-amber-500 text-black shadow-md shadow-amber-500/30"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              2
            </span>
            <span className={caseData.status === "processing" ? "text-amber-700 font-bold" : "text-slate-600"}>
              Đang xử lý hồ sơ
            </span>
          </div>
          <div className="hidden sm:block flex-1 h-0.5 mx-3 bg-slate-100" />
          <div className="flex items-center gap-2.5">
            <span
              className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${
                caseData.status === "completed"
                  ? "bg-emerald-500 text-black shadow-md shadow-emerald-500/30"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              3
            </span>
            <span className={caseData.status === "completed" ? "text-emerald-700 font-bold" : "text-slate-600"}>
              Hoàn thành &amp; Nghiệm thu
            </span>
          </div>
        </div>
      </div>

      {/* 4 Financial KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Giá báo ban đầu</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-700 mt-1">
            {formatMoney(caseData.estimated_amount)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Giá theo báo giá</div>
        </div>

        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Giá chốt nghiệm thu</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatMoney(caseData.final_amount)}
          </div>
          <div className="text-[10px] text-emerald-500/80 mt-0.5">
            {caseData.final_amount !== caseData.estimated_amount ? "Đã điều chỉnh" : "Không đổi"}
          </div>
        </div>

        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Chi phí đã duyệt</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-rose-700 mt-1">
            {formatMoney(approvedCosts)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Lệ phí &amp; Công tác phí</div>
        </div>

        <div className="quanly-kpi-card">
          <div className="text-[11px] text-slate-600">Lợi nhuận gộp ước tính</div>
          <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-[#17624b] mt-1">
            {formatMoney(netEstimated)}
          </div>
          <div className="text-[10px] text-amber-500/80 mt-0.5">
            Chia 50/50: {formatMoney(Math.round(netEstimated / 2))}
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-slate-200">
        <div className="quanly-scroll-tabs" role="tablist" aria-label="Chi tiết hồ sơ">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "services"}
            onClick={(e) => {
              setActiveTab("services");
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={`px-3.5 py-2.5 text-xs font-semibold transition ${
              activeTab === "services" ? "text-[#17624b]" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            📋 Dịch vụ &amp; Điều chỉnh giá ({caseData.items.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "documents"}
            onClick={(e) => {
              setActiveTab("documents");
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={`px-3.5 py-2.5 text-xs font-semibold transition ${
              activeTab === "documents" ? "text-[#17624b]" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            📑 Checklist Giấy tờ ({caseData.documents.filter((d) => d.status === "received").length}/
            {caseData.documents.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "costs"}
            onClick={(e) => {
              setActiveTab("costs");
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={`px-3.5 py-2.5 text-xs font-semibold transition ${
              activeTab === "costs" ? "text-[#17624b]" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            💰 Chi phí phát sinh ({caseData.costs?.length || 0})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "timeline"}
            onClick={(e) => {
              setActiveTab("timeline");
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={`px-3.5 py-2.5 text-xs font-semibold transition ${
              activeTab === "timeline" ? "text-[#17624b]" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            ⏱ Nhật ký xử lý ({caseData.audit_logs?.length || 0})
          </button>
        </div>
      </div>

      {/* TAB 1: Services & Price Adjustment */}
      {activeTab === "services" && (
        <div className="space-y-4">
          {/* Mobile Services Cards */}
          <div className="space-y-3 md:hidden">
            {caseData.items.map((item) => {
              const isChanged = item.adjusted_price !== item.quoted_price;
              return (
                <article key={item.id} className="quanly-mobile-card">
                  <div className="font-semibold text-sm text-slate-900">{item.service_name}</div>
                  <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-200">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Giá báo</span>
                      <span className="font-mono text-slate-700">{formatMoney(item.quoted_price)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Điều chỉnh</span>
                      <span className={`font-mono ${isChanged ? "text-amber-700 font-bold" : "text-slate-700"}`}>
                        {formatMoney(item.adjusted_price)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 block">SL {item.quantity} · Thành tiền</span>
                      <span className="font-mono font-bold text-emerald-700">{formatMoney(item.final_price)}</span>
                    </div>
                  </div>
                  {item.adjustment_reason && (
                    <div className="text-[11px] text-slate-600 italic">Lý do: {item.adjustment_reason}</div>
                  )}
                  <button
                    type="button"
                    disabled={caseData.is_locked}
                    onClick={() => {
                      setEditingItemId(item.id);
                      setNewAdjustedPrice(item.adjusted_price);
                      setNewAdjustmentReason(item.adjustment_reason || "");
                      setAdjustModalOpen(true);
                    }}
                    className="quanly-btn-secondary w-full !py-2 text-xs disabled:opacity-40"
                  >
                    Điều chỉnh giá
                  </button>
                </article>
              );
            })}
          </div>

          {/* Desktop Services Table */}
          <div className="quanly-card !p-0 overflow-hidden hidden md:block">
            <div className="quanly-table-scroll" tabIndex={0} role="region" aria-label="Bảng dịch vụ hồ sơ">
              <table className="w-full min-w-[780px] text-left text-sm text-slate-700">
                <thead className="text-xs uppercase text-slate-500 bg-slate-100 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Tên dịch vụ</th>
                    <th className="px-5 py-3 font-mono whitespace-nowrap">Giá báo ban đầu</th>
                    <th className="px-5 py-3 font-mono whitespace-nowrap">Giá điều chỉnh</th>
                    <th className="px-5 py-3 text-center whitespace-nowrap">SL</th>
                    <th className="px-5 py-3 font-mono whitespace-nowrap">Thành tiền</th>
                    <th className="px-5 py-3">Lý do điều chỉnh</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {caseData.items.map((item) => {
                    const isChanged = item.adjusted_price !== item.quoted_price;
                    return (
                      <tr key={item.id} className="hover:bg-slate-100/20">
                        <td className="px-5 py-3.5 font-medium text-slate-900">{item.service_name}</td>
                        <td className="px-5 py-3.5 font-mono text-slate-600 whitespace-nowrap">
                          {formatMoney(item.quoted_price)}
                        </td>
                        <td className="px-5 py-3.5 font-mono whitespace-nowrap">
                          <span className={isChanged ? "text-amber-700 font-bold" : "text-slate-700"}>
                            {formatMoney(item.adjusted_price)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-center font-mono">{item.quantity}</td>
                        <td className="px-5 py-3.5 font-mono font-bold text-emerald-700 whitespace-nowrap">
                          {formatMoney(item.final_price)}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 italic">
                          {item.adjustment_reason || "-"}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={caseData.is_locked}
                            onClick={() => {
                              setEditingItemId(item.id);
                              setNewAdjustedPrice(item.adjusted_price);
                              setNewAdjustmentReason(item.adjustment_reason || "");
                              setAdjustModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-40 text-xs"
                          >
                            Điều chỉnh giá
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Vehicle summary card */}
          <div className="quanly-card">
            <div className="quanly-section-head mb-3 border-b border-slate-200/60 pb-3">
              <div>
                <h3 className="text-xs font-bold uppercase text-slate-700 flex items-center gap-2">
                  <span>🚗</span> Phương tiện xử lý trong hồ sơ
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Dữ liệu xe chính thức phục vụ sang tên / rút hồ sơ / đổi biển
                </p>
              </div>
              <button
                type="button"
                disabled={caseData.is_locked}
                onClick={handleOpenOcrModal}
                className="quanly-btn-secondary w-full sm:w-auto text-xs hover:border-[#238264] disabled:opacity-40"
              >
                <span>📸</span> Quét Cà vẹt AI / Cập nhật xe
              </button>
            </div>

            {primaryVehicle && (primaryVehicle.license_plate || primaryVehicle.owner_name || primaryVehicle.brand) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-slate-700">
                <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg">
                  <span className="text-[10px] text-slate-600 block mb-0.5">Biển số xe:</span>
                  <span className="font-mono font-bold text-slate-900 bg-slate-50 px-2 py-0.5 rounded border border-slate-300 inline-block">
                    {primaryVehicle.license_plate || "Chưa có"}
                  </span>
                </div>

                <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg">
                  <span className="text-[10px] text-slate-600 block mb-0.5">Chủ xe trên Cà vẹt:</span>
                  <span className="font-semibold text-slate-900">{primaryVehicle.owner_name || "Chưa có"}</span>
                </div>

                <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg">
                  <span className="text-[10px] text-slate-600 block mb-0.5">Nhãn hiệu / Dòng xe:</span>
                  <span className="text-slate-900 font-medium">
                    {primaryVehicle.brand || ""} {primaryVehicle.model || ""}
                  </span>
                </div>

                {primaryVehicle.chassis_number && (
                  <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg">
                    <span className="text-[10px] text-slate-600 block mb-0.5">Số khung:</span>
                    <span className="font-mono text-slate-800 break-all">{primaryVehicle.chassis_number}</span>
                  </div>
                )}

                {primaryVehicle.engine_number && (
                  <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg">
                    <span className="text-[10px] text-slate-600 block mb-0.5">Số máy:</span>
                    <span className="font-mono text-slate-800 break-all">{primaryVehicle.engine_number}</span>
                  </div>
                )}

                {primaryVehicle.address && (
                  <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg sm:col-span-2 lg:col-span-3">
                    <span className="text-[10px] text-slate-600 block mb-0.5">Địa chỉ đăng ký:</span>
                    <span className="text-slate-800">{primaryVehicle.address}</span>
                  </div>
                )}

                {primaryVehicle.fleet_description && (
                  <div className="p-2.5 bg-slate-100 border border-slate-200/80 rounded-lg sm:col-span-2">
                    <span className="text-[10px] text-amber-700 block mb-0.5">Hồ sơ đội xe:</span>
                    <span className="text-amber-700">
                      {primaryVehicle.fleet_description} ({primaryVehicle.vehicle_count} xe)
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 py-3 italic">
                Chưa có thông tin xe. Bấm nút phía trên để tải ảnh Cà vẹt quét tự động bằng AI hoặc nhập tay.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Documents Checklist */}
      {activeTab === "documents" && (
        <div className="space-y-4">
          <div className="quanly-card space-y-4">
            <div className="quanly-section-head">
              <div>
                <h3 className="text-sm font-bold text-slate-900">📑 Danh mục Giấy tờ bàn giao</h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Chọn trạng thái nhanh hoặc thêm giấy tờ từ danh mục chuẩn / nhập tay
                </p>
              </div>
            </div>

            {/* Catalog Dropdown + Manual Add Controls */}
            {!caseData.is_locked && (
              <div className="space-y-3 border-y border-slate-200 py-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Chọn giấy tờ cần thêm vào hồ sơ"
                    value={selectedDocCatalogId}
                    onChange={(e) => setSelectedDocCatalogId(e.target.value)}
                    disabled={docSaving}
                    className="w-full sm:flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
                  >
                    <option value="">-- Chọn giấy tờ từ danh mục chuẩn --</option>
                    {STANDARD_DOCUMENT_CATALOG.map((item) => {
                      const exists = caseData.documents.some(
                        (d) => d.document_name.trim().toLowerCase() === item.name.toLowerCase()
                      );
                      return (
                        <option key={item.id} value={item.id}>
                          {exists ? "✓ " : ""}
                          {item.name}
                        </option>
                      );
                    })}
                    <option value={CUSTOM_DOCUMENT_OPTION}>
                      ✍️ Nhập tay giấy tờ khác (ngoài danh mục)...
                    </option>
                  </select>
                  <div className="quanly-action-bar">
                    <button
                      type="button"
                      disabled={
                        docSaving ||
                        !selectedDocCatalogId ||
                        selectedDocCatalogId === CUSTOM_DOCUMENT_OPTION
                      }
                      onClick={() => void handleAddDocument()}
                      className="quanly-btn-secondary !py-2 !px-3.5 text-xs disabled:opacity-45"
                    >
                      + Thêm giấy tờ
                    </button>
                    <button
                      type="button"
                      disabled={docSaving}
                      onClick={() => setSelectedDocCatalogId(CUSTOM_DOCUMENT_OPTION)}
                      className="quanly-btn-secondary !py-2 !px-3.5 text-xs disabled:opacity-45"
                    >
                      + Dòng nhập tay
                    </button>
                  </div>
                </div>

                {selectedDocCatalogId === CUSTOM_DOCUMENT_OPTION && (
                  <form
                    onSubmit={handleAddDocument}
                    className="rounded-xl border border-[#238264]/35 bg-[#dceee4]/5 p-3 space-y-2.5"
                  >
                    <div className="text-[11px] font-bold text-[#114c3a]">
                      Thêm giấy tờ nhập tay (ngoài danh mục)
                    </div>
                    <input
                      id="case-custom-doc-name"
                      type="text"
                      autoFocus
                      required
                      value={customDocName}
                      onChange={(e) => setCustomDocName(e.target.value)}
                      placeholder="Nhập tên giấy tờ cần thu..."
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={customDocNote}
                        onChange={(e) => setCustomDocNote(e.target.value)}
                        placeholder="Ghi chú (bản gốc / công chứng...)"
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
                      />
                      <select
                        value={customDocStatus}
                        onChange={(e) =>
                          setCustomDocStatus(e.target.value as "required" | "received" | "missing")
                        }
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
                      >
                        <option value="required">Trạng thái: Cần thu</option>
                        <option value="received">Trạng thái: Đã nhận</option>
                        <option value="missing">Trạng thái: Bổ sung sau</option>
                      </select>
                    </div>
                    <div className="quanly-action-bar pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocCatalogId("");
                          setCustomDocName("");
                          setCustomDocNote("");
                        }}
                        className="quanly-btn-secondary !py-2 text-xs"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={docSaving}
                        className="quanly-btn-gold !py-2 text-xs"
                      >
                        {docSaving ? "Đang lưu..." : "✓ Lưu giấy tờ"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="space-y-3">
              {caseData.documents.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  Chưa có giấy tờ nào trong checklist. Hãy chọn từ danh mục hoặc nhập tay ở trên.
                </div>
              ) : (
                caseData.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3.5 bg-slate-100 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 text-xs flex flex-wrap items-center gap-2">
                        <span>{doc.document_name}</span>
                        {doc.status === "received" && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50/60 text-emerald-700 border border-emerald-800/40 whitespace-nowrap">
                            ✓ Đã nhận
                          </span>
                        )}
                        {doc.status === "missing" && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-rose-50/60 text-rose-700 border border-rose-800/40 whitespace-nowrap">
                            ⚠️ Thiếu/Bổ sung sau
                          </span>
                        )}
                      </div>
                      {doc.note && (
                        <div className="text-[11px] text-slate-600 mt-1 italic">Ghi chú: {doc.note}</div>
                      )}
                      {doc.verified_by && (
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Xác nhận bởi {doc.verified_by} lúc {formatDate(doc.verified_at)}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                      <div className="grid grid-cols-3 sm:flex items-center gap-1.5 flex-1 sm:flex-initial">
                        <button
                          type="button"
                          disabled={caseData.is_locked || docSaving}
                          onClick={() => handleDocStatusChange(doc.id, "received")}
                          className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs transition ${
                            doc.status === "received"
                              ? "bg-emerald-600 text-white font-bold"
                              : "bg-slate-100 text-slate-700 hover:text-slate-900"
                          }`}
                        >
                          Đã nhận
                        </button>
                        <button
                          type="button"
                          disabled={caseData.is_locked || docSaving}
                          onClick={() => handleDocStatusChange(doc.id, "missing")}
                          className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs transition ${
                            doc.status === "missing"
                              ? "bg-rose-600 text-white font-bold"
                              : "bg-slate-100 text-slate-700 hover:text-slate-900"
                          }`}
                        >
                          Bổ sung sau
                        </button>
                        <button
                          type="button"
                          disabled={caseData.is_locked || docSaving}
                          onClick={() => handleDocStatusChange(doc.id, "required")}
                          className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-xs transition ${
                            doc.status === "required"
                              ? "bg-amber-600 text-white font-bold"
                              : "bg-slate-100 text-slate-700 hover:text-slate-900"
                          }`}
                        >
                          Cần thu
                        </button>
                      </div>
                      {!caseData.is_locked && (
                        <button
                          type="button"
                          disabled={docSaving}
                          onClick={() => void handleDeleteDocument(doc.id, doc.document_name)}
                          aria-label={`Xóa ${doc.document_name}`}
                          className="min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] grid place-items-center rounded-lg border border-slate-200 bg-slate-50/70 text-slate-600 hover:text-rose-700 hover:border-rose-800/60 shrink-0 text-xs"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Costs Management */}
      {activeTab === "costs" && (
        <div className="space-y-4">
          <div className="quanly-section-head">
            <h3 className="text-sm font-bold text-slate-900">💰 Chi phí thực hiện dịch vụ</h3>
            <button
              type="button"
              disabled={caseData.is_locked}
              onClick={() => setCostModalOpen(true)}
              className="quanly-btn-secondary w-full sm:w-auto text-xs disabled:opacity-40"
            >
              ＋ Nhập chi phí phát sinh
            </button>
          </div>

          {/* Mobile Cost Cards */}
          <div className="space-y-3 md:hidden">
            {!caseData.costs || caseData.costs.length === 0 ? (
              <div className="quanly-card text-center py-8 text-xs text-slate-500">
                Chưa phát sinh chi phí nào cho hồ sơ này.
              </div>
            ) : (
              caseData.costs.map((c) => (
                <article key={c.id} className="quanly-mobile-card">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-600">{c.cost_group}</span>
                      <div className="font-semibold text-sm text-slate-900 mt-0.5">{c.description}</div>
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
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200">
                    <span className="text-slate-600">{c.incurred_date}</span>
                    <span className="font-mono font-bold text-rose-700 text-sm">{formatMoney(c.amount)}</span>
                  </div>
                  {c.status !== "approved" && (
                    <div className="quanly-action-bar pt-1">
                      <button
                        type="button"
                        disabled={caseData.is_locked}
                        onClick={() => handleApproveCost(c.id, "approved")}
                        className="quanly-btn-gold !py-2 !text-xs disabled:opacity-40"
                      >
                        ✓ Duyệt chi phí
                      </button>
                      <button
                        type="button"
                        disabled={caseData.is_locked}
                        onClick={() => handleApproveCost(c.id, "rejected")}
                        className="quanly-btn-danger !py-2 !text-xs disabled:opacity-40"
                      >
                        ✕ Hủy
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          {/* Desktop Cost Table */}
          <div className="quanly-card !p-0 overflow-hidden hidden md:block">
            <div className="quanly-table-scroll" tabIndex={0} role="region" aria-label="Bảng chi phí phát sinh">
              <table className="w-full min-w-[780px] text-left text-sm text-slate-700">
                <thead className="text-xs uppercase text-slate-500 bg-slate-100 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Nhóm chi phí</th>
                    <th className="px-5 py-3">Mô tả</th>
                    <th className="px-5 py-3 font-mono whitespace-nowrap">Số tiền</th>
                    <th className="px-5 py-3 whitespace-nowrap">Ngày phát sinh</th>
                    <th className="px-5 py-3 whitespace-nowrap">Trạng thái</th>
                    <th className="px-5 py-3">Người nhập / duyệt</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap">Duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-xs">
                  {!caseData.costs || caseData.costs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-500">
                        Chưa phát sinh chi phí nào cho hồ sơ này.
                      </td>
                    </tr>
                  ) : (
                    caseData.costs.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-100/20">
                        <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">{c.cost_group}</td>
                        <td className="px-5 py-3.5 font-medium text-slate-900">{c.description}</td>
                        <td className="px-5 py-3.5 font-mono font-bold text-rose-700 whitespace-nowrap">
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
                            {c.status === "approved"
                              ? "✓ Đã duyệt"
                              : c.status === "rejected"
                              ? "✕ Từ chối"
                              : "Bản nháp"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 text-[11px]">
                          <div>Nhập: {c.submitted_by || "Nhân viên"}</div>
                          {c.approved_by && <div>Duyệt: {c.approved_by}</div>}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {c.status !== "approved" && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={caseData.is_locked}
                                onClick={() => handleApproveCost(c.id, "approved")}
                                className="px-2.5 py-1 bg-emerald-50/60 border border-emerald-800/40 text-emerald-700 rounded text-[11px] hover:bg-emerald-50/60"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                disabled={caseData.is_locked}
                                onClick={() => handleApproveCost(c.id, "rejected")}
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
      )}

      {/* TAB 4: Timeline / Audit logs */}
      {activeTab === "timeline" && (
        <div className="quanly-card space-y-4">
          <h3 className="text-sm font-bold text-slate-900 mb-2">⏱ Lịch sử Thao tác &amp; Nhật ký Xử lý</h3>
          <div className="space-y-3">
            {caseData.audit_logs?.map((log) => (
              <div
                key={log.id}
                className="p-3 bg-slate-100 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-4 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{log.details || log.action}</div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    Thực hiện bởi: <span className="text-slate-700">{log.actor_name}</span>
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 font-mono whitespace-nowrap shrink-0">
                  {formatDate(log.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: Adjust Price */}
      {adjustModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAdjustment}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900">⚙️ Điều chỉnh Đơn giá Dịch vụ</h3>
            <p className="text-xs text-slate-600">
              Quy tắc hệ thống: Khi giá điều chỉnh khác giá báo ban đầu, bắt buộc ghi rõ lý do để lưu vết kiểm toán.
            </p>

            {adjustError && (
              <div role="alert" className="p-2.5 bg-red-50/40 border border-red-800/60 rounded-lg text-xs text-red-700">
                ⚠️ {adjustError}
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-700 mb-1">Đơn giá mới (VNĐ) *</label>
              <input
                type="number"
                min={0}
                required
                value={newAdjustedPrice}
                onChange={(e) => setNewAdjustedPrice(parseInt(e.target.value) || 0)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 font-mono focus:outline-none focus:border-[#238264]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-700 mb-1">Lý do điều chỉnh giá *</label>
              <textarea
                rows={3}
                required
                value={newAdjustmentReason}
                onChange={(e) => setNewAdjustmentReason(e.target.value)}
                placeholder="Ví dụ: Giảm giá do khách làm nhiều xe / Tăng phí do phát sinh cà số máy khó..."
                className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
              />
            </div>

            <div className="quanly-action-bar pt-2">
              <button
                type="button"
                onClick={() => setAdjustModalOpen(false)}
                className="quanly-btn-secondary"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={adjustSubmitting}
                className="quanly-btn-primary"
              >
                {adjustSubmitting ? "Đang lưu..." : "Lưu điều chỉnh"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Add Cost */}
      {costModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddCost}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900">💰 Nhập Chi phí Phát sinh</h3>
            <p className="text-xs text-slate-600">
              Nhập lệ phí nhà nước, công tác phí hoặc các chi phí liên quan đến hồ sơ.
            </p>

            <div>
              <label className="block text-xs text-slate-700 mb-1">Nhóm chi phí</label>
              <select
                value={costGroup}
                onChange={(e) => setCostGroup(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
              >
                <option value="Lệ phí nhà nước">Lệ phí nhà nước (CSGT, Thuế, Đăng kiểm)</option>
                <option value="Công tác phí">Công tác phí (Xăng xe, di chuyển, cà số)</option>
                <option value="Chi phí hồ sơ">Chi phí hồ sơ / dịch thuật / công chứng</option>
                <option value="Khác">Chi phí khác</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-700 mb-1">Mô tả chi phí *</label>
              <input
                type="text"
                required
                value={costDescription}
                onChange={(e) => setCostDescription(e.target.value)}
                placeholder="Ví dụ: Lệ phí biển số tại CSGT Rạch Chiếc"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-700 mb-1">Số tiền (VNĐ) *</label>
              <input
                type="number"
                min={1}
                required
                value={costAmount || ""}
                onChange={(e) => setCostAmount(parseInt(e.target.value) || 0)}
                placeholder="150000"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 font-mono focus:outline-none focus:border-[#238264]"
              />
            </div>

            <div className="quanly-action-bar pt-2">
              <button
                type="button"
                onClick={() => setCostModalOpen(false)}
                className="quanly-btn-secondary"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={costSubmitting}
                className="quanly-btn-primary"
              >
                {costSubmitting ? "Đang lưu..." : "Xác nhận chi phí"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Gemini Cavet OCR & Review */}
      {ocrModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <span>📸</span> Quét Cà vẹt bằng Google Gemini AI
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  AI trích xuất thông tin đăng ký xe. Nhân viên kiểm tra và xác nhận trước khi lưu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOcrModalOpen(false)}
                aria-label="Đóng hộp thoại"
                className="text-slate-600 hover:text-slate-900 text-lg p-1 shrink-0"
              >
                ✕
              </button>
            </div>

            {ocrError && (
              <div role="alert" className="p-3 bg-red-50/40 border border-red-800/60 rounded-xl text-xs text-red-700">
                ⚠️ {ocrError}
              </div>
            )}

            <div className="p-4 bg-slate-100 border border-slate-200 rounded-xl space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                1. Chọn ảnh Cà vẹt xe (mặt trước hoặc mặt sau)
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleOcrFileSelect}
                  className="w-full max-w-full min-w-0 text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200"
                />

                {ocrImagePreview && (
                  <button
                    type="button"
                    disabled={ocrScanning}
                    onClick={handleScanCavetWithAi}
                    className="quanly-btn-gold w-full sm:w-auto shrink-0 disabled:opacity-50"
                  >
                    {ocrScanning ? (
                      <>
                        <span className="animate-spin inline-block">⚡</span> Đang phân tích AI...
                      </>
                    ) : (
                      <>
                        <span>⚡</span> Phân tích bằng Gemini AI
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {ocrStatus === "idle" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-slate-100 text-slate-600 border border-slate-300">
                    ⚪ Chờ tải ảnh Cà vẹt
                  </span>
                )}
                {ocrStatus === "ready" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-blue-50/60 text-blue-700 border border-blue-800">
                    🔵 Ảnh sẵn sàng • Bấm &quot;Phân tích bằng Gemini AI&quot;
                  </span>
                )}
                {ocrStatus === "scanning" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-amber-50/60 text-amber-700 border border-amber-800 animate-pulse">
                    ⚡ Đang quét AI Gemini 2.5 Flash...
                  </span>
                )}
                {ocrStatus === "success" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-emerald-50/60 text-emerald-700 border border-emerald-800">
                    ✓ Đã nhận diện thành công ({ocrConfidence === "high" ? "Độ tin cậy cao 95%" : "Độ tin cậy 75%"})
                    {ocrStoragePath ? ` • Lưu trữ: ${ocrStoragePath.slice(0, 24)}...` : ""}
                  </span>
                )}
                {ocrStatus === "error" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-amber-50/60 text-amber-700 border border-amber-800">
                    ⚠️ Nhận diện tự động gặp sự cố • Hãy nhập thủ công bên dưới
                  </span>
                )}
              </div>

              {ocrImagePreview && (
                <div className="mt-2 border border-slate-200 rounded-lg overflow-hidden max-h-48 flex items-center justify-center bg-black/60">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ocrImagePreview} alt="Xem trước Cà vẹt" className="max-h-48 object-contain" />
                </div>
              )}
            </div>

            <form onSubmit={handleSaveVehicle} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#17624b]">
                  2. Kiểm tra &amp; chỉnh sửa dữ liệu trích xuất
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Biển số xe *</label>
                  <input
                    type="text"
                    required
                    value={ocrForm.licensePlate}
                    onChange={(e) => setOcrForm({ ...ocrForm, licensePlate: e.target.value })}
                    placeholder="51K-123.45"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 font-mono uppercase focus:outline-none focus:border-[#238264]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Chủ xe trên Cà vẹt *</label>
                  <input
                    type="text"
                    required
                    value={ocrForm.ownerName}
                    onChange={(e) => setOcrForm({ ...ocrForm, ownerName: e.target.value })}
                    placeholder="NGUYỄN VĂN A"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 uppercase focus:outline-none focus:border-[#238264]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Nhãn hiệu</label>
                  <input
                    type="text"
                    value={ocrForm.brand}
                    onChange={(e) => setOcrForm({ ...ocrForm, brand: e.target.value })}
                    placeholder="TOYOTA"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 uppercase focus:outline-none focus:border-[#238264]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Số loại / Model</label>
                  <input
                    type="text"
                    value={ocrForm.model}
                    onChange={(e) => setOcrForm({ ...ocrForm, model: e.target.value })}
                    placeholder="INNOVA"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 uppercase focus:outline-none focus:border-[#238264]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Số khung</label>
                  <input
                    type="text"
                    value={ocrForm.chassisNumber}
                    onChange={(e) => setOcrForm({ ...ocrForm, chassisNumber: e.target.value })}
                    placeholder="RL4..."
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 font-mono uppercase focus:outline-none focus:border-[#238264]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Số máy</label>
                  <input
                    type="text"
                    value={ocrForm.engineNumber}
                    onChange={(e) => setOcrForm({ ...ocrForm, engineNumber: e.target.value })}
                    placeholder="2TR..."
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 font-mono uppercase focus:outline-none focus:border-[#238264]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-600 mb-1">Địa chỉ đăng ký</label>
                  <input
                    type="text"
                    value={ocrForm.address}
                    onChange={(e) => setOcrForm({ ...ocrForm, address: e.target.value })}
                    placeholder="Số 123 Đường ABC, Phường X, Quận Y, TP.HCM"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                  />
                </div>
              </div>

              <div className="quanly-action-bar pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setOcrModalOpen(false)}
                  className="quanly-btn-secondary"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={ocrSaving}
                  className="quanly-btn-primary"
                >
                  {ocrSaving ? "Đang lưu..." : "✓ Xác nhận & Áp dụng"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
