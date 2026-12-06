"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QuotePreview from "../quotes/components/QuotePreview";
import type { QuoteData, QuoteService } from "../quotes/quote-types";
import { generateQuoteImage, generateQuotePdf } from "@/lib/generate-quote-pdf";

type VehicleType = "motorbike" | "car";
interface CatalogService {
  id: string;
  name: string;
  code: string;
  group_name: string;
  vehicle_type: VehicleType | "all";
  suggested_price: number;
}
type QuoteLine = Omit<QuoteService, "price" | "quantity"> & { price: number | ""; quantity: number | "" };
const money = (amount: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);
const searchKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

function VehicleIcon({ car }: { car?: boolean }) {
  return <svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{car ? <><path d="m6 14 3-7h14l3 7M5 23v-7a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v7H5ZM8 23v3m16-3v3M9 18h3m8 0h3" /></> : <><circle cx="7" cy="23" r="5" /><circle cx="25" cy="23" r="5" /><path d="m7 23 6-12h7l5 12M9 14h9l-5 9H7m11-12-2-5h5m-9 5H8" /></>}</svg>;
}

export default function QuickQuotePage() {
  const [vehicleType, setVehicleType] = useState<VehicleType>("motorbike");
  const [catalog, setCatalog] = useState<CatalogService[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [warning, setWarning] = useState("");
  const [canManage, setCanManage] = useState(false);
  const [addingService, setAddingService] = useState(false);
  const [serviceName, setServiceName] = useState("");
  const [servicePrice, setServicePrice] = useState("");
  const [savingService, setSavingService] = useState(false);
  const [serviceError, setServiceError] = useState("");
  const [serviceMessage, setServiceMessage] = useState("");
  const serviceSaveLock = useRef(false);
  const [search, setSearch] = useState("");
  // Keep separate baskets so changing vehicle type never mixes prices or loses work.
  const [baskets, setBaskets] = useState<Record<VehicleType, QuoteLine[]>>({ motorbike: [], car: [] });
  const [vatRate, setVatRate] = useState(0);
  const [note, setNote] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportData, setExportData] = useState<QuoteData | null>(null);
  const [feedback, setFeedback] = useState("");
  const [exportError, setExportError] = useState("");
  const [summaryVisible, setSummaryVisible] = useState(false);
  const summaryRef = useRef<HTMLElement>(null);
  const exportLock = useRef(false);
  const selected = baskets[vehicleType];

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/internal/service-catalog", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 401 ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." : data.error || "Không thể tải bảng giá.");
      if (!Array.isArray(data.services)) throw new Error("Bảng giá chưa hợp lệ. Vui lòng thử lại.");
      setCatalog(data.services);
      setCanManage(data.canManage === true);
      setWarning(data.warning ? "Đang dùng bảng giá mẫu dự phòng. Vui lòng kiểm tra đơn giá trước khi gửi khách." : "");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Không thể tải bảng giá. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCatalog(), 0);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setSummaryVisible(entry.isIntersecting));
    if (summaryRef.current) observer.observe(summaryRef.current);
    return () => observer.disconnect();
  }, []);

  const groups = useMemo(() => catalog.filter(service =>
    (service.vehicle_type === vehicleType || service.vehicle_type === "all") &&
    searchKey(`${service.name} ${service.code} ${service.group_name}`).includes(searchKey(search.trim()))
  ).reduce<Record<string, CatalogService[]>>((result, service) => {
    (result[service.group_name] ||= []).push(service);
    return result;
  }, {}), [catalog, vehicleType, search]);

  const subtotal = selected.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  const vatAmount = Math.round(subtotal * vatRate / 100);
  const total = subtotal + vatAmount;
  const valid = selected.length > 0 && Number.isSafeInteger(total) && selected.every(item =>
    Number.isSafeInteger(item.price) && Number(item.price) > 0 && Number(item.price) <= 1_000_000_000 &&
    Number.isSafeInteger(item.quantity) && Number(item.quantity) >= 1 && Number(item.quantity) <= 999
  );

  function updateLines(update: (lines: QuoteLine[]) => QuoteLine[]) {
    setBaskets(current => ({ ...current, [vehicleType]: update(current[vehicleType]) }));
    setFeedback("");
    setExportError("");
  }

  function toggleService(service: CatalogService) {
    updateLines(lines => lines.some(line => line.id === service.id)
      ? lines.filter(line => line.id !== service.id)
      : [...lines, { id: service.id, name: service.name, price: service.suggested_price, quantity: 1 }]);
  }

  async function saveNewService(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (serviceSaveLock.current) return;
    serviceSaveLock.current = true;
    setSavingService(true); setServiceError(""); setServiceMessage("");
    const targetVehicle = vehicleType;
    try {
      const response = await fetch("/api/internal/service-catalog", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "quick_add", name: serviceName.trim(), suggested_price: Number(servicePrice), vehicle_type: targetVehicle }) });
      const data = await response.json();
      if (!response.ok || !data.service) throw new Error(data.error || "Chưa lưu được dịch vụ. Vui lòng thử lại.");
      const service: CatalogService = data.service;
      setCatalog(current => current.some(item => item.id === service.id) ? current.map(item => item.id === service.id ? service : item) : [...current, service]);
      setBaskets(current => ({ ...current, [targetVehicle]: current[targetVehicle].some(item => item.id === service.id) ? current[targetVehicle] : [...current[targetVehicle], { id: service.id, name: service.name, price: service.suggested_price, quantity: 1 }] }));
      setSearch(""); setServiceName(""); setServicePrice(""); setAddingService(false);
      setServiceMessage(data.existing ? "Dịch vụ đã có trong thư viện. Đã chọn với đơn giá đang lưu." : "Đã lưu vào thư viện và thêm vào báo giá. Lần sau anh có thể tìm lại dịch vụ này.");
      setFeedback(""); setExportError("");
    } catch (error) { setServiceError(error instanceof Error ? error.message : "Không thể lưu dịch vụ."); }
    finally { serviceSaveLock.current = false; setSavingService(false); }
  }

  async function exportQuote(format: "pdf" | "image") {
    if (!valid || exportLock.current) return;
    exportLock.current = true;
    setExporting(true);
    setExportError("");
    setFeedback("");
    const now = new Date();
    const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now).replace(/-/g, "");
    const number = `BGN-${date}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const typeLabel = vehicleType === "motorbike" ? "Xe máy" : "Ô tô";
    const data: QuoteData = {
      kind: "quick",
      customer: { name: "Khách vãng lai", phone: "" },
      vehicle: { ownerName: "", licensePlate: "", frameNumber: "", engineNumber: "", brand: typeLabel, model: "", color: "", yearOfManufacture: 0, vehicleType, registeredProvince: "" },
      services: selected.map(item => ({ ...item, price: Number(item.price), quantity: Number(item.quantity) })),
      documents: [], createdAt: now, quoteNumber: number, vatRate,
      note: ["Báo giá tham khảo. Giá được xác nhận sau khi kiểm tra hồ sơ thực tế. Chưa bao gồm lệ phí nhà nước và các khoản phát sinh, trừ khi ghi rõ trong từng dịch vụ.", note.trim()].filter(Boolean).join("\n"),
      status: "draft",
    };
    setExportData(data);
    try {
      // Wait for React to mount the full-size A4 sheet before taking the export snapshot.
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      await document.fonts.ready;
      const element = document.getElementById("quick-quote-export");
      if (!element) throw new Error("Chưa tạo được mẫu báo giá. Vui lòng thử lại.");
      await Promise.all(Array.from(element.querySelectorAll("img")).map(img => img.decode().catch(() => undefined)));
      const filename = `BaoGia_Khach_vang_lai_${vehicleType === "car" ? "O_to" : "Xe_may"}_${number}`;
      const ok = format === "pdf"
        ? await generateQuotePdf("quick-quote-export", `${filename}.pdf`)
        : await generateQuoteImage("quick-quote-export", `${filename}.jpg`);
      if (!ok) throw new Error("Chưa xuất được file. Vui lòng thử lại.");
      setFeedback(`Đã tạo file ${format === "pdf" ? "PDF" : "ảnh"}. Có thể mở trong mục tải về để gửi khách.`);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Không thể xuất báo giá.");
    } finally {
      exportLock.current = false;
      setExporting(false);
      setExportData(null);
    }
  }

  return (
    <div className="quanly-content-container quick-quote-page">
      <div className="quanly-page-header">
        <div>
          <p className="ql-eyebrow">TƯ VẤN TẠI CHỖ</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Báo giá nhanh</h1>
          <p className="text-sm text-slate-600 mt-2">Chọn xe, chọn dịch vụ và gửi báo giá cho khách.</p>
        </div>
        <Link href="/quanly/services" className="quanly-btn-secondary">Xem bảng giá mẫu ↗</Link>
      </div>

      <div className="ql-quick-layout">
        <div className="space-y-5 min-w-0">
          <section className="quanly-card" aria-labelledby="vehicle-heading">
            <h2 id="vehicle-heading" className="ql-step-title"><span>1</span> Chọn loại xe</h2>
            <div className="grid grid-cols-2 gap-3 mt-4" role="group" aria-label="Loại xe">
              {(["motorbike", "car"] as const).map(type => <button key={type} type="button" disabled={exporting || savingService} aria-pressed={vehicleType === type} onClick={() => { setVehicleType(type); setSearch(""); setFeedback(""); setExportError(""); }} className={`ql-vehicle ${vehicleType === type ? "is-selected" : ""}`}>
                <VehicleIcon car={type === "car"} /><span>{type === "car" ? "Xe hơi / Ô tô" : "Xe máy"}</span><small>{type === "car" ? "Dịch vụ cho ô tô" : "Dịch vụ cho xe máy"}</small>
              </button>)}
            </div>
          </section>

          <section className="quanly-card" aria-labelledby="services-heading" aria-busy={loading}>
            <div className="quanly-section-head"><h2 id="services-heading" className="ql-step-title"><span>2</span> Chọn dịch vụ</h2><span className="ql-pill">{selected.length} đã chọn</span></div>
            <label className="block mt-4"><span className="sr-only">Tìm dịch vụ</span><input className="ql-field w-full" type="search" placeholder="Tìm dịch vụ, ví dụ: sang tên…" value={search} onChange={event => setSearch(event.target.value)} /></label>
            {warning && <p role="status" className="ql-notice mt-3">{warning}</p>}
            {canManage && !loading && !loadError && <div className="ql-add-service">
              {!addingService ? <button type="button" className="quanly-btn-secondary w-full" disabled={exporting} onClick={() => { setAddingService(true); setServiceName(search.trim()); setServiceError(""); setServiceMessage(""); }}>＋ Thêm dịch vụ ngoài mẫu</button> : <form onSubmit={saveNewService} className="space-y-3">
                <div><h3 className="text-sm font-semibold">Thêm vào thư viện dịch vụ</h3><p className="text-xs text-slate-500 mt-1">Dùng cho {vehicleType === "car" ? "ô tô" : "xe máy"}. Bấm ✓ để lưu và chọn vào báo giá.</p></div>
                <label className="block text-xs text-slate-600">Tên dịch vụ<input autoFocus className="ql-field w-full mt-1" name="newServiceName" required minLength={2} maxLength={160} value={serviceName} disabled={savingService} onChange={event => setServiceName(event.target.value)} placeholder="Nhập tên dịch vụ cần thêm" /></label>
                <label className="block text-xs text-slate-600">Đơn giá mẫu (₫)<input className="ql-field w-full mt-1" name="newServicePrice" type="number" inputMode="numeric" required min="1" max="1000000000" step="1" value={servicePrice} disabled={savingService} onChange={event => setServicePrice(event.target.value)} placeholder="Ví dụ: 500000" /></label>
                {serviceError && <p role="alert" className="text-sm text-red-700">{serviceError}</p>}
                <div className="flex gap-2"><button type="button" className="quanly-btn-secondary" disabled={savingService} onClick={() => setAddingService(false)}>Hủy</button><button type="submit" className="quanly-btn-primary flex-1" disabled={savingService || exporting}><span aria-hidden="true">✓</span> {savingService ? "Đang lưu…" : "Lưu & chọn dịch vụ"}</button></div>
              </form>}
            </div>}
            {serviceMessage && <p role="status" className="ql-notice mt-3">{serviceMessage}</p>}
            {loading ? <p role="status" className="py-10 text-center text-slate-600">Đang tải bảng giá…</p> : loadError ? <div role="alert" className="ql-notice mt-4"><p>{loadError}</p><button type="button" onClick={() => void loadCatalog()} className="quanly-btn-secondary mt-3">Thử lại</button><Link href="/dang-nhap-noi-bo" className="ml-3 underline">Đăng nhập</Link></div> : Object.keys(groups).length === 0 ? <p className="py-10 text-center text-slate-600">Không tìm thấy dịch vụ phù hợp.</p> : <div className="space-y-5 mt-5">{Object.entries(groups).map(([group, services]) => <div key={group}>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">{group.replace(/^Nhóm \d+:\s*/, "")}</h3>
              <div className="space-y-2">{services.map(service => {
                const checked = selected.some(item => item.id === service.id);
                return <button key={service.id} type="button" disabled={exporting} aria-pressed={checked} className={`ql-service-option ${checked ? "is-selected" : ""}`} onClick={() => toggleService(service)}><span className="ql-check" aria-hidden="true">{checked ? "✓" : "+"}</span><span className="flex-1 min-w-0"><span className="block font-medium leading-relaxed">{service.name}</span><span className="block text-sm mt-1 text-emerald-800 font-semibold">{service.suggested_price > 0 ? money(service.suggested_price) : "Nhập giá sau khi chọn"}</span></span></button>;
              })}</div>
            </div>)}</div>}

          </section>
        </div>

        <section ref={summaryRef} className="quanly-card ql-quote-summary" aria-labelledby="summary-heading">
          <h2 id="summary-heading" className="ql-step-title"><span>3</span> Kiểm tra & xuất báo giá</h2>
          <div className="ql-customer mt-4"><span className="ql-customer-avatar" aria-hidden="true">K</span><div><strong>Khách vãng lai</strong><p className="text-xs text-slate-500 mt-1">{vehicleType === "car" ? "Ô tô" : "Xe máy"} · Báo giá tham khảo</p></div></div>
          {selected.length === 0 ? <div className="ql-empty"><span aria-hidden="true">＋</span><p>Chọn dịch vụ để bắt đầu</p><small>Đơn giá được điền từ bảng giá mẫu.</small></div> : <div className="divide-y divide-slate-100 mt-3">{selected.map(item => <div key={item.id} className="py-4">
            <div className="flex items-start justify-between gap-3"><h3 className="text-sm font-semibold leading-relaxed">{item.name}</h3><button type="button" disabled={exporting} aria-label={`Bỏ ${item.name}`} className="ql-remove" onClick={() => updateLines(lines => lines.filter(line => line.id !== item.id))}>×</button></div>
            <div className="grid grid-cols-[1fr_84px] gap-3 mt-2">
              <label className="text-xs text-slate-600">Đơn giá (₫)<input aria-label={`Đơn giá ${item.name}`} className="ql-field w-full mt-1" type="number" inputMode="numeric" min="1" max="1000000000" step="1" disabled={exporting} value={item.price} onChange={event => updateLines(lines => lines.map(line => line.id === item.id ? { ...line, price: event.target.value === "" ? "" : Number(event.target.value) } : line))} /></label>
              <label className="text-xs text-slate-600">Số lượng<input aria-label={`Số lượng ${item.name}`} className="ql-field w-full mt-1" type="number" inputMode="numeric" min="1" max="999" step="1" disabled={exporting} value={item.quantity} onChange={event => updateLines(lines => lines.map(line => line.id === item.id ? { ...line, quantity: event.target.value === "" ? "" : Number(event.target.value) } : line))} /></label>
            </div>
            <p className="text-right text-sm font-semibold mt-2">{money(Number(item.price) * Number(item.quantity))}</p>
          </div>)}</div>}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <label className="flex items-center justify-between gap-3 text-sm text-slate-600">Thuế GTGT<select className="ql-field" value={vatRate} disabled={exporting} onChange={event => setVatRate(Number(event.target.value))}><option value="0">Chưa tính thuế</option><option value="8">8%</option><option value="10">10%</option></select></label>
            <label className="block text-xs text-slate-600">Ghi chú cho khách (nếu có)<textarea className="ql-field w-full mt-1" rows={2} maxLength={1000} value={note} disabled={exporting} onChange={event => setNote(event.target.value)} placeholder="Ví dụ: thời gian dự kiến, phạm vi dịch vụ…" /></label>
            <div className="flex justify-between text-sm text-slate-600"><span>Tiền dịch vụ</span><span>{money(subtotal)}</span></div>
            {vatRate > 0 && <div className="flex justify-between text-sm text-slate-600"><span>Thuế GTGT ({vatRate}%)</span><span>{money(vatAmount)}</span></div>}
            <div className="ql-total"><span>Tổng báo giá</span><strong aria-live="polite">{money(total)}</strong></div>
            <p className="text-xs text-slate-500 leading-relaxed">Giá tham khảo, xác nhận sau khi kiểm tra hồ sơ. Lệ phí nhà nước và khoản phát sinh chưa được tính nếu chưa ghi rõ.</p>
            {selected.length > 0 && !valid && <p role="alert" className="text-sm text-red-700">Nhập đơn giá từ 1 ₫ đến 1 tỷ ₫ và số lượng nguyên từ 1 đến 999 cho từng dịch vụ.</p>}
            {exportError && <p role="alert" className="text-sm text-red-700">{exportError}</p>}
            {feedback && <p role="status" className="text-sm text-emerald-800">{feedback}</p>}
            <button className="quanly-btn-primary w-full" type="button" disabled={!valid || exporting || savingService} onClick={() => void exportQuote("pdf")}>{exporting ? "Đang tạo file…" : "↓ Xuất báo giá PDF"}</button>
            <button className="quanly-btn-secondary w-full" type="button" disabled={!valid || exporting || savingService} onClick={() => void exportQuote("image")}>Lưu ảnh gửi Zalo</button>
            <p className="text-xs text-slate-500 leading-relaxed">File xuất nhanh không lưu vào danh sách. <Link href="/quanly/quotes/create" className="text-emerald-800 underline">Lập báo giá chi tiết</Link> để lưu và theo dõi khách hàng.</p>
          </div>
        </section>
      </div>
      {selected.length > 0 && !summaryVisible && <div className="ql-quick-dock"><div><span>{selected.length} dịch vụ</span><strong>{money(total)}</strong></div><button type="button" className="quanly-btn-primary" onClick={() => summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>Xem & xuất file ↓</button></div>}
      {exportData && <div className="ql-export-stage" aria-hidden="true" inert><QuotePreview quoteData={exportData} onNext={() => {}} onPrev={() => {}} elementId="quick-quote-export" /></div>}
    </div>
  );
}
