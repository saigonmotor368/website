"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { DocumentQueue, useCaseDocumentQueue } from "../DocumentQueue";
import {
  CUSTOM_DOCUMENT_OPTION,
  STANDARD_DOCUMENT_CATALOG,
} from "../../lib/document-catalog";

interface CatalogItem {
  id: string;
  name: string;
  category: string;
  suggested_price: number;
}

function CaseCreateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const quoteId = searchParams.get("quoteId");

  const [loading, setLoading] = useState(false);
  const [initLoading, setInitLoading] = useState(!!quoteId);
  const [error, setError] = useState("");
  const queue = useCaseDocumentQueue();
  const [createdCaseId, setCreatedCaseId] = useState(() => { const saved = searchParams.get("received") || ""; return /^[0-9a-f-]{36}$/i.test(saved) ? saved : ""; });
  const submitLock = useRef(false);

  // Customer state
  const [customerType, setCustomerType] = useState<"individual" | "company">("individual");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [zaloName, setZaloName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");

  // Vehicle state
  const [vehicleMode, setVehicleMode] = useState<"single" | "fleet">("single");
  const [licensePlate, setLicensePlate] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [vehicleBrand, setVehicleBrand] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [fleetDesc, setFleetDesc] = useState("");
  const [fleetCount, setFleetCount] = useState(1);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "scanning" | "success" | "error">("idle");
  const [ocrConfidence, setOcrConfidence] = useState("");
  const [ocrPreview, setOcrPreview] = useState<string | null>(null);

  async function handleOcrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setOcrStatus("scanning");
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        setOcrPreview(base64);
        try {
          const res = await fetch("/api/internal/ocr/cavet", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageBase64: base64 }),
          });
          const json = await res.json();
          if (json.ok && json.data) {
            if (json.data.licensePlate) setLicensePlate(json.data.licensePlate);
            if (json.data.ownerName) setOwnerName(json.data.ownerName);
            if (json.data.brand) setVehicleBrand(json.data.brand);
            if (json.data.model) setVehicleModel(json.data.model);
            if (!customerName && json.data.ownerName) setCustomerName(json.data.ownerName);
            if (!customerAddress && json.data.address) setCustomerAddress(json.data.address);
            setOcrStatus("success");
            setOcrConfidence(json.confidence || "high");
          } else {
            setOcrStatus("error");
          }
        } catch {
          setOcrStatus("error");
        } finally {
          setOcrLoading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setOcrStatus("error");
      setOcrLoading(false);
    }
  }

  const [services, setServices] = useState<
    Array<{ id: string; name: string; price: number; quantity: number; note?: string }>
  >([]);

  const [documents, setDocuments] = useState<
    Array<{ id: string; name: string; status: "required" | "received" | "missing"; note?: string }>
  >([
    { id: "1", name: "Giấy đăng ký xe (Cavet gốc)", status: "required", note: "Kiểm tra số khung số máy" },
    { id: "2", name: "CCCD gắn chip của chủ cũ & chủ mới", status: "required" },
    { id: "3", name: "Hợp đồng mua bán / ủy quyền công chứng", status: "required" },
    { id: "4", name: "Biển số xe cũ (2 biển)", status: "required" },
  ]);

  const [notes, setNotes] = useState("");
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [selectedDocCatalogId, setSelectedDocCatalogId] = useState("");
  const [customDocName, setCustomDocName] = useState("");
  const [customDocNote, setCustomDocNote] = useState("");

  useEffect(() => {
    fetch("/api/internal/service-catalog")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setCatalog(data);
        } else if (data?.services && Array.isArray(data.services)) {
          setCatalog(data.services);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!quoteId) return;

    let ignore = false;
    async function loadQuote() {
      try {
        const res = await fetch("/api/internal/quotes");
        if (!res.ok) return;
        const quotes = await res.json();
        const found = quotes.find((q: { id: string }) => q.id === quoteId);
        if (found && !ignore) {
          setCustomerName(found.customer_name || "");
          setCustomerPhone(found.customer_phone || "");
          if (found.company_name) {
            setCustomerType("company");
            setCompanyName(found.company_name);
          }
          if (found.vehicle_plate) {
            setLicensePlate(found.vehicle_plate);
          }
          const quoteDetailRes = await fetch(`/api/internal/quotes/${quoteId}`, {
            cache: "no-store",
          });
          if (quoteDetailRes.ok) {
            const detail = await quoteDetailRes.json();
            const qData = detail;
            if (qData.services && Array.isArray(qData.services)) {
              setServices(
                qData.services.map((s: { id?: string; name: string; price: number; quantity: number }, idx: number) => ({
                  id: s.id || `srv_${idx}`,
                  name: s.name,
                  price: s.price,
                  quantity: s.quantity || 1,
                }))
              );
            }
            if (Array.isArray(qData.documents) && qData.documents.length > 0) {
              setDocuments(
                qData.documents.map((d: { id?: string; name: string; note?: string }, idx: number) => ({
                  id: d.id || `doc_q_${idx}_${Date.now()}`,
                  name: d.name,
                  status: "required" as const,
                  note: d.note || "",
                }))
              );
            }
          }
        }
      } catch (err) {
        console.warn("Lỗi load quote:", err);
      } finally {
        if (!ignore) setInitLoading(false);
      }
    }

    loadQuote();
    return () => {
      ignore = true;
    };
  }, [quoteId]);

  function handleAddServiceFromCatalog() {
    if (!selectedCatalogId) return;
    const item = catalog.find((c) => c.id === selectedCatalogId);
    if (!item) return;

    setServices((prev) => [
      ...prev,
      {
        id: `srv_${Date.now()}`,
        name: item.name,
        price: item.suggested_price,
        quantity: 1,
      },
    ]);
    setSelectedCatalogId("");
  }

  function handleAddCustomService() {
    setServices((prev) => [
      ...prev,
      {
        id: `srv_${Date.now()}`,
        name: "Dịch vụ mới",
        price: 1000000,
        quantity: 1,
      },
    ]);
  }

  function handleUpdateService(index: number, field: string, val: string | number) {
    setServices((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  }

  function handleRemoveService(index: number) {
    setServices((prev) => prev.filter((_, i) => i !== index));
  }

  function handleAddDocumentFromCatalog() {
    if (!selectedDocCatalogId) return;
    setError("");
    if (selectedDocCatalogId === CUSTOM_DOCUMENT_OPTION) {
      const trimmed = customDocName.trim();
      if (!trimmed) {
        setError("Vui lòng nhập tên giấy tờ trước khi thêm.");
        return;
      }
      setDocuments((prev) => [
        ...prev,
        {
          id: `doc_${Date.now()}`,
          name: trimmed,
          status: "required",
          note: customDocNote.trim() || undefined,
        },
      ]);
      setCustomDocName("");
      setCustomDocNote("");
      setSelectedDocCatalogId("");
      return;
    }

    const item = STANDARD_DOCUMENT_CATALOG.find((c) => c.id === selectedDocCatalogId);
    if (!item) return;

    setDocuments((prev) => [
      ...prev,
      {
        id: `doc_${Date.now()}`,
        name: item.name,
        status: "required",
        note: item.defaultNote,
      },
    ]);
    setSelectedDocCatalogId("");
  }

  function handleAddCustomDocumentRow() {
    setDocuments((prev) => [
      ...prev,
      {
        id: `doc_${Date.now()}`,
        name: "",
        status: "required",
        note: "",
      },
    ]);
  }

  function handleUpdateDocument(
    index: number,
    field: "name" | "note" | "status",
    val: string
  ) {
    setDocuments((prev) => {
      const copy = [...prev];
      if (field === "status") {
        copy[index] = {
          ...copy[index],
          status: val as "required" | "received" | "missing",
        };
      } else {
        copy[index] = { ...copy[index], [field]: val };
      }
      return copy;
    });
  }

  function handleRemoveDocument(index: number) {
    setDocuments((prev) => prev.filter((_, i) => i !== index));
  }

  const subtotal = services.reduce((sum, s) => sum + s.price * s.quantity, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitLock.current) return;
    setError("");

    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Vui lòng nhập tên và số điện thoại khách hàng.");
      return;
    }

    if (services.length === 0) {
      setError("Hồ sơ cần ít nhất một dịch vụ thực hiện.");
      return;
    }

    submitLock.current = true;
    setLoading(true);
    try {
      const payload = {
        quote_id: quoteId || undefined,
        customer: {
          name: customerName.trim(),
          phone: customerPhone.trim(),
          type: customerType,
          company_name: customerType === "company" ? companyName.trim() : undefined,
          tax_id: customerType === "company" ? taxId.trim() : undefined,
          zalo_name: zaloName.trim() || undefined,
          address: customerAddress.trim() || undefined,
        },
        vehicles:
          vehicleMode === "single"
            ? [
                {
                  license_plate: licensePlate.trim().toUpperCase() || undefined,
                  owner_name: ownerName.trim() || customerName.trim(),
                  brand: vehicleBrand.trim() || undefined,
                  model: vehicleModel.trim() || undefined,
                  vehicle_count: 1,
                },
              ]
            : [
                {
                  fleet_description: fleetDesc.trim() || "Đội xe",
                  vehicle_count: fleetCount || 1,
                },
              ],
        services,
        documents: documents
          .filter((d) => d.name.trim())
          .map((d) => ({
            name: d.name.trim(),
            status: d.status,
            note: d.note?.trim() || undefined,
          })),
        notes: notes.trim() || undefined,
      };

      const res = await fetch("/api/internal/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể tạo hồ sơ");
      }

      const id = data.id || data.case?.id;
      if (!id) throw new Error("Chưa nhận được mã hồ sơ. Vui lòng tải lại danh sách để kiểm tra.");
      setCreatedCaseId(id);
      window.history.replaceState(null, "", `/quanly/cases/create?received=${encodeURIComponent(id)}`);
      const complete = await queue.upload(id);
      if (complete) router.push(`/quanly/cases/${id}`);
      else setError("Hồ sơ đã tạo. Một số chứng từ chưa lưu được; anh bấm thử lại ở đây, không cần tạo lại hồ sơ.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã có lỗi xảy ra");
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  }

  async function retryDocuments() {
    if (submitLock.current) return;
    submitLock.current = true; setLoading(true); setError("");
    try { const complete = await queue.upload(createdCaseId); if (complete) router.push(`/quanly/cases/${createdCaseId}`); else setError("Một số file chưa lưu được. Anh kiểm tra thông báo từng file và thử lại."); }
    finally { submitLock.current = false; setLoading(false); }
  }

  if (createdCaseId) return <div className="quanly-content-container max-w-3xl"><section className="quanly-card"><h1 className="text-xl font-bold">Hồ sơ đã được tiếp nhận</h1><p className="text-sm text-slate-600 mt-2">Không cần tạo lại hồ sơ. Anh có thể hoàn tất chứng từ tại đây hoặc mở hồ sơ đã tạo. Nếu vừa tải lại trang, hãy chọn lại các file chưa lưu.</p>{error && <p role="alert" className="ql-notice mt-3">{error}</p>}</section><DocumentQueue queue={queue} disabled={loading} caseId={createdCaseId} /><button type="button" className="quanly-btn-primary" disabled={loading} onClick={() => void retryDocuments()}>{loading ? "Đang lưu chứng từ…" : "Lưu / thử lại chứng từ"}</button><Link href={`/quanly/cases/${createdCaseId}`} className="quanly-btn-secondary">Mở hồ sơ đã tạo ↗</Link></div>;

  if (initLoading) {
    return (
      <div className="quanly-content-container text-center py-20 text-slate-600">
        Đang nạp dữ liệu từ báo giá...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="quanly-content-container max-w-5xl">
      {/* Top Banner */}
      <div className="quanly-page-header">
        <div className="quanly-page-title-group">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/quanly/cases"
              className="text-xs text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 inline-flex items-center"
            >
              ← Danh sách hồ sơ
            </Link>
            {quoteId && (
              <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-50/60 text-amber-700 border border-amber-800/40 truncate max-w-full">
                Chuyển từ báo giá: {quoteId}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-2.5">
            📂 Tiếp nhận Hồ sơ Xử lý Mới
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Khởi tạo hồ sơ, ghi nhận phương tiện, checklist giấy tờ và giá trị thực hiện
          </p>
        </div>

        <div className="quanly-action-bar quanly-action-bar-single">
          <button type="submit" disabled={loading} className="quanly-btn-primary">
            {loading ? "Đang lưu..." : "✓ Xác nhận tiếp nhận hồ sơ"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50/40 border border-red-800/60 rounded-xl text-xs text-red-700">
          ⚠️ {error}
        </div>
      )}

      {/* Grid: 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Left Column: Customer & Vehicles */}
        <div className="space-y-4 sm:space-y-6 min-w-0">
          {/* Section: Customer Information */}
          <div className="quanly-card">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
              <span>👤</span> Thông tin khách hàng
            </h2>

            <div className="flex flex-wrap gap-4 mb-4">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="custType"
                  checked={customerType === "individual"}
                  onChange={() => setCustomerType("individual")}
                  className="accent-[#d4af37]"
                />
                Cá nhân
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="custType"
                  checked={customerType === "company"}
                  onChange={() => setCustomerType("company")}
                  className="accent-[#d4af37]"
                />
                Doanh nghiệp / Tổ chức
              </label>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  Họ tên người liên hệ / Đại diện *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Văn Tuấn"
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Số điện thoại *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0908xxxxxx"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tên Zalo (nếu có)</label>
                  <input
                    type="text"
                    value={zaloName}
                    onChange={(e) => setZaloName(e.target.value)}
                    placeholder="Zalo khách"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                  />
                </div>
              </div>

              {customerType === "company" && (
                <div className="p-3 bg-slate-100 border border-slate-200 rounded-lg space-y-3 mt-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Tên doanh nghiệp</label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Công ty Cổ phần / TNHH..."
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Mã số thuế (MST)</label>
                    <input
                      type="text"
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                      placeholder="03xxxxxxxx"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Địa chỉ khách hàng</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Quận/Huyện, Tỉnh/TP..."
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                />
              </div>
            </div>
          </div>

          {/* Section: Vehicle / Fleet Information */}
          <div className="quanly-card">
            <div className="quanly-section-head mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>🚗</span> Thông tin phương tiện tiếp nhận
              </h2>
              <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#dceee4]/10 border border-[#238264]/30 text-[#17624b] text-[11px] font-semibold hover:bg-[#dceee4]/20 transition inline-flex items-center gap-1.5 shrink-0">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleOcrUpload}
                  className="hidden"
                />
                <span>{ocrLoading ? "⚡ Đang quét AI..." : "📸 Quét Cà vẹt bằng Gemini AI"}</span>
              </label>
            </div>

            <p className="text-xs text-slate-500 mb-3">Ảnh quét chỉ dùng phân tích, không tự lưu vào chứng từ hồ sơ.</p>
            {ocrStatus === "scanning" && (
              <div className="p-2.5 bg-amber-50/40 border border-amber-800/60 rounded-xl text-xs text-amber-700 flex items-center gap-2 mb-4 animate-pulse">
                ⚡ Đang kết nối Gemini 2.5 Flash để đọc số khung, số máy, biển số và tên chủ xe...
              </div>
            )}
            {ocrStatus === "success" && (
              <div className="p-2.5 bg-emerald-50/40 border border-emerald-800/60 rounded-xl text-xs text-emerald-700 flex flex-wrap items-center justify-between gap-2 mb-4">
                <span>
                  ✓ Đã nhận diện thành công ({ocrConfidence === "high" ? "Độ tin cậy 95%" : "Độ tin cậy 75%"}) • Tự động điền dữ liệu xe
                </span>

              </div>
            )}
            {ocrStatus === "error" && (
              <div className="p-2.5 bg-red-50/40 border border-red-800/60 rounded-xl text-xs text-red-700 flex items-center gap-2 mb-4">
                ⚠️ Không thể nhận diện tự động từ ảnh. Vui lòng nhập thông tin xe thủ công bên dưới.
              </div>
            )}

            {ocrPreview && (
              <div className="mb-4 border border-slate-200 rounded-lg overflow-hidden max-h-36 flex items-center justify-center bg-black/60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ocrPreview} alt="Cà vẹt xe" className="max-h-36 object-contain" />
              </div>
            )}

            <div className="flex flex-wrap gap-4 mb-4">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="vMode"
                  checked={vehicleMode === "single"}
                  onChange={() => setVehicleMode("single")}
                  className="accent-[#d4af37]"
                />
                1 xe cụ thể
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="vMode"
                  checked={vehicleMode === "fleet"}
                  onChange={() => setVehicleMode("fleet")}
                  className="accent-[#d4af37]"
                />
                Đội xe / Lô nhiều xe
              </label>
            </div>

            {vehicleMode === "single" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Biển số xe</label>
                    <input
                      type="text"
                      value={licensePlate}
                      onChange={(e) => setLicensePlate(e.target.value)}
                      placeholder="51K-892.45"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 uppercase font-mono focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Tên chủ trên cavet</label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Tên chủ xe"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Hãng xe (Brand)</label>
                    <input
                      type="text"
                      value={vehicleBrand}
                      onChange={(e) => setVehicleBrand(e.target.value)}
                      placeholder="Toyota, Ford, Hyundai..."
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Dòng xe / Đời xe</label>
                    <input
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="Innova 2021..."
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">
                    Mô tả lô xe / Đội xe
                  </label>
                  <input
                    type="text"
                    value={fleetDesc}
                    onChange={(e) => setFleetDesc(e.target.value)}
                    placeholder="Ví dụ: Đội 5 xe tải Hino vận chuyển hàng Tân Bình"
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Số lượng xe</label>
                  <input
                    type="number"
                    min={1}
                    value={fleetCount}
                    onChange={(e) => setFleetCount(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-32 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Services & Document Checklist */}
        <div className="space-y-4 sm:space-y-6 min-w-0">
          {/* Section: Services Cart */}
          <div className="quanly-card">
            <div className="quanly-section-head mb-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>📋</span> Dịch vụ pháp lý cần xử lý
              </h2>
              <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                Tổng: {subtotal.toLocaleString("vi-VN")}đ
              </span>
            </div>

            {/* Catalog Selector */}
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <select
                value={selectedCatalogId}
                onChange={(e) => setSelectedCatalogId(e.target.value)}
                className="w-full sm:flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-700 focus:outline-none focus:border-[#238264]"
              >
                <option value="">-- Chọn dịch vụ từ danh mục chuẩn --</option>
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.suggested_price.toLocaleString("vi-VN")}đ)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddServiceFromCatalog}
                className="quanly-btn-secondary w-full sm:w-auto shrink-0 !py-2 !px-3.5 text-xs"
              >
                + Thêm vào hồ sơ
              </button>
            </div>

            {/* Services List */}
            <div className="space-y-3">
              {services.map((s, idx) => (
                <div
                  key={s.id}
                  className="p-3 bg-slate-100 border border-slate-200/80 rounded-xl space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={s.name}
                      onChange={(e) => handleUpdateService(idx, "name", e.target.value)}
                      className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-slate-900 focus:outline-none focus:border-b border-[#238264]"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveService(idx)}
                      aria-label="Xóa dịch vụ"
                      className="text-slate-500 hover:text-red-700 text-xs px-1.5 py-1 shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] text-slate-500 shrink-0">Đơn giá:</span>
                      <input
                        type="number"
                        value={s.price}
                        onChange={(e) =>
                          handleUpdateService(idx, "price", parseInt(e.target.value) || 0)
                        }
                        className="w-full sm:w-28 min-w-0 bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-900 font-mono"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] text-slate-500 shrink-0">SL:</span>
                      <input
                        type="number"
                        min={1}
                        value={s.quantity}
                        onChange={(e) =>
                          handleUpdateService(idx, "quantity", parseInt(e.target.value) || 1)
                        }
                        className="w-full sm:w-16 min-w-0 bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-900 font-mono text-center"
                      />
                    </div>
                    <span className="col-span-2 sm:col-span-1 sm:ml-auto text-right text-xs font-mono tabular-nums font-semibold text-emerald-700">
                      {(s.price * s.quantity).toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddCustomService}
                className="w-full py-2.5 border border-dashed border-slate-200 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:border-gray-600 transition"
              >
                + Thêm dịch vụ tùy biến khác
              </button>
            </div>
          </div>

          {/* Section: Document Checklist */}
          <div className="quanly-card">
            <div className="quanly-section-head mb-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>📑</span> Checklist Giấy tờ tiếp nhận
              </h2>
              <span className="text-[11px] font-mono text-amber-700 shrink-0">
                {documents.length} mục
              </span>
            </div>
            <p className="text-[11px] text-slate-600 mb-3">
              Chọn từ danh mục chuẩn, chọn &ldquo;Nhập tay...&rdquo; trong danh sách hoặc bấm thêm dòng tự nhập
            </p>

            {/* Standard Document Catalog Selector */}
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <select
                aria-label="Chọn giấy tờ từ danh mục chuẩn"
                value={selectedDocCatalogId}
                onChange={(e) => setSelectedDocCatalogId(e.target.value)}
                className="w-full sm:flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
              >
                <option value="">-- Chọn giấy tờ từ danh mục chuẩn --</option>
                {STANDARD_DOCUMENT_CATALOG.map((item) => {
                  const exists = documents.some(
                    (d) => d.name.trim().toLowerCase() === item.name.toLowerCase()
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
              <button
                type="button"
                onClick={handleAddDocumentFromCatalog}
                disabled={!selectedDocCatalogId}
                className="quanly-btn-secondary w-full sm:w-auto shrink-0 !py-2 !px-3.5 text-xs disabled:opacity-45"
              >
                + Thêm giấy tờ
              </button>
            </div>

            {/* Inline Custom Input when selecting custom option from dropdown */}
            {selectedDocCatalogId === CUSTOM_DOCUMENT_OPTION && (
              <div className="mb-3 p-3 rounded-xl border border-[#238264]/35 bg-[#dceee4]/5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#114c3a]">
                    Nhập tay giấy tờ ngoài danh mục
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDocCatalogId("");
                      setCustomDocName("");
                      setCustomDocNote("");
                    }}
                    className="text-[11px] text-slate-600 hover:text-slate-900"
                  >
                    Đóng
                  </button>
                </div>
                <input
                  type="text"
                  autoFocus
                  value={customDocName}
                  onChange={(e) => setCustomDocName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddDocumentFromCatalog();
                    }
                  }}
                  placeholder="Tên giấy tờ cần thu (VD: Giấy ủy quyền viết tay...)"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customDocNote}
                    onChange={(e) => setCustomDocNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddDocumentFromCatalog();
                      }
                    }}
                    placeholder="Ghi chú (bản gốc / công chứng...)"
                    className="w-full sm:flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
                  />
                  <button
                    type="button"
                    onClick={handleAddDocumentFromCatalog}
                    className="quanly-btn-gold w-full sm:w-auto shrink-0 !py-2 !px-3.5 text-xs"
                  >
                    ✓ Thêm vào danh sách
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {documents.map((d, idx) => (
                <div
                  key={d.id}
                  className="p-2.5 bg-slate-100 border border-slate-200 rounded-xl space-y-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-mono text-slate-500 w-4 shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={d.name}
                      onChange={(e) => handleUpdateDocument(idx, "name", e.target.value)}
                      placeholder="Nhập tên giấy tờ cần thu..."
                      className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-slate-900 border-b border-transparent focus:border-[#238264] focus:outline-none pb-0.5"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDocument(idx)}
                      aria-label="Xóa giấy tờ"
                      className="text-slate-500 hover:text-red-700 text-xs px-1.5 py-1 shrink-0"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pl-6">
                    <input
                      type="text"
                      value={d.note || ""}
                      onChange={(e) => handleUpdateDocument(idx, "note", e.target.value)}
                      placeholder="Ghi chú (bản chính / công chứng...)"
                      className="flex-1 min-w-0 bg-transparent text-[11px] text-slate-600 border-b border-slate-200/80 focus:border-gray-600 focus:outline-none pb-0.5"
                    />
                    <select
                      value={d.status}
                      onChange={(e) => handleUpdateDocument(idx, "status", e.target.value)}
                      className={`w-full sm:w-auto shrink-0 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border focus:outline-none ${
                        d.status === "received"
                          ? "bg-emerald-50/40 text-emerald-700 border-emerald-800/40"
                          : d.status === "missing"
                            ? "bg-rose-50/40 text-rose-700 border-rose-800/40"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      <option value="required">Cần thu</option>
                      <option value="received">Đã nhận</option>
                      <option value="missing">Thiếu/Bổ sung sau</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAddCustomDocumentRow}
              className="mt-3 w-full py-2.5 border border-dashed border-slate-200 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:border-gray-600 transition"
            >
              + Thêm dòng nhập tay
            </button>
          </div>

          <DocumentQueue queue={queue} disabled={loading} />

          {/* Section: Notes */}
          <div className="quanly-card">
            <label className="block text-xs font-bold text-slate-900 mb-2">
              📝 Ghi chú yêu cầu xử lý
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ví dụ: Khách cần gấp ngày thứ 6, đã gửi giấy ủy quyền gốc..."
              className="w-full bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
            />
          </div>
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="pt-4 border-t border-slate-200 flex justify-end">
        <div className="quanly-action-bar">
          <Link href="/quanly/cases" className="quanly-btn-secondary">
            Hủy
          </Link>
          <button type="submit" disabled={loading} className="quanly-btn-primary">
            {loading ? "Đang lưu..." : "✓ Xác nhận tiếp nhận"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function CaseCreatePage() {
  return (
    <Suspense
      fallback={
        <div className="quanly-content-container text-center py-20 text-slate-600">
          Đang tải giao diện tiếp nhận hồ sơ...
        </div>
      }
    >
      <CaseCreateForm />
    </Suspense>
  );
}
