"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

function InvoiceCreateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const caseId = searchParams.get("caseId");

  const [loading, setLoading] = useState(false);
  const [initLoading, setInitLoading] = useState(!!caseId);
  const [error, setError] = useState("");

  // Customer
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");

  // Case reference
  const [caseNumber, setCaseNumber] = useState("");

  // Items & VAT
  const [items, setItems] = useState<Array<{ item_name: string; unit_price: number; quantity: number }>>([]);
  const [vatRate, setVatRate] = useState<0 | 8 | 10>(0);
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState("");

  useEffect(() => {
    if (!caseId) return;

    let ignore = false;
    async function loadCase() {
      try {
        const res = await fetch(`/api/internal/cases/${caseId}`);
        if (!res.ok) return;
        const caseData = await res.json();
        if (!ignore && caseData) {
          setCaseNumber(caseData.case_number);
          setCustomerName(caseData.customer.name || "");
          setCustomerPhone(caseData.customer.phone || "");
          setCompanyName(caseData.customer.company_name || "");
          setTaxId(caseData.customer.tax_id || "");
          setCustomerAddress(caseData.customer.address || "");

          if (caseData.items && Array.isArray(caseData.items)) {
            setItems(
              caseData.items.map((ci: { service_name: string; adjusted_price: number; quantity: number }) => ({
                item_name: ci.service_name,
                unit_price: ci.adjusted_price,
                quantity: ci.quantity || 1,
              }))
            );
          }
        }
      } catch (err) {
        console.warn("Lỗi load case data:", err);
      } finally {
        if (!ignore) setInitLoading(false);
      }
    }

    loadCase();
    return () => {
      ignore = true;
    };
  }, [caseId]);

  function handleAddItem() {
    setItems((prev) => [
      ...prev,
      { item_name: "Dịch vụ pháp lý bổ sung", unit_price: 500000, quantity: 1 },
    ]);
  }

  function handleUpdateItem(index: number, field: string, val: string | number) {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  }

  function handleRemoveItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  const subtotalAmount = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const vatAmount = Math.round(subtotalAmount * (vatRate / 100));
  const totalAmount = subtotalAmount + vatAmount;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Vui lòng nhập thông tin khách hàng");
      return;
    }

    if (items.length === 0) {
      setError("Phiếu thanh toán cần ít nhất 1 dòng dịch vụ");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        case_id: caseId || undefined,
        customer: {
          id: `cust_${Date.now()}`,
          name: customerName.trim(),
          phone: customerPhone.trim(),
          type:
            companyName.trim() || taxId.trim()
              ? ("company" as const)
              : ("individual" as const),
          company_name: caseId ? companyName.trim() : companyName.trim() || undefined,
          tax_id: caseId ? taxId.trim() : taxId.trim() || undefined,
          address: caseId ? customerAddress.trim() : customerAddress.trim() || undefined,
          created_at: new Date().toISOString(),
        },
        status: "issued" as const,
        vat_rate: vatRate,
        due_date: dueDate || undefined,
        notes: notes.trim() || undefined,
        items,
      };

      const res = await fetch("/api/internal/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể tạo phiếu thanh toán");
      }

      router.push(`/quanly/invoices/${data.id || data.invoice?.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  }

  if (initLoading) {
    return (
      <div className="quanly-content-container text-center py-20 text-slate-600">
        Đang nạp dữ liệu từ hồ sơ...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="quanly-content-container max-w-4xl">
      {/* Top Banner */}
      <div className="quanly-page-header">
        <div className="quanly-page-title-group">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/quanly/invoices"
              className="text-xs text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 inline-flex items-center"
            >
              ← Danh sách phiếu
            </Link>
            {caseNumber && (
              <span className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-50/60 text-emerald-700 border border-emerald-800/40">
                Từ hồ sơ: {caseNumber}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-2.5">
            🧾 Lập Phiếu Thanh toán / Biên nhận Dịch vụ
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Xuất phiếu biên nhận thu tiền dịch vụ xe cho khách hàng và theo dõi công nợ
          </p>
        </div>

        <div className="quanly-action-bar quanly-action-bar-single">
          <button type="submit" disabled={loading} className="quanly-btn-primary">
            {loading ? "Đang xử lý..." : "✓ Phát hành phiếu thanh toán"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50/40 border border-red-800/60 rounded-xl text-xs text-red-700">
          ⚠️ {error}
        </div>
      )}

      {/* Customer Info Card */}
      <div className="quanly-card space-y-3">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <span>👤</span> Thông tin khách hàng thanh toán
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">Tên khách hàng / Đại diện *</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">Số điện thoại liên hệ *</label>
            <input
              type="tel"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">Tên công ty (nếu có)</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Công ty CP / TNHH..."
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

        <div>
          <label className="block text-[11px] text-slate-600 mb-1">Địa chỉ</label>
          <input
            type="text"
            value={customerAddress}
            onChange={(e) => setCustomerAddress(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
          />
        </div>

        {(companyName.trim() || taxId.trim()) && vatRate === 0 && (
          <div className="p-3 rounded-xl border border-[#238264]/35 bg-[#dceee4]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <span className="text-[#f3d27a]">
              💡 Khách doanh nghiệp: Anh/chị có thể chọn mức thuế VAT 8% hoặc 10% ở mục thanh toán bên dưới.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setVatRate(8)}
                className="px-2.5 py-1.5 rounded-lg border border-[#238264]/50 bg-white text-[#f3d27a] font-semibold hover:bg-[#dceee4]/20 whitespace-nowrap"
              >
                Chọn VAT 8%
              </button>
              <button
                type="button"
                onClick={() => setVatRate(10)}
                className="px-2.5 py-1.5 rounded-lg border border-[#238264]/50 bg-white text-[#f3d27a] font-semibold hover:bg-[#dceee4]/20 whitespace-nowrap"
              >
                Chọn VAT 10%
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Services Items Card */}
      <div className="quanly-card space-y-4">
        <div className="quanly-section-head">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>📋</span> Nội dung thanh toán dịch vụ
          </h2>
          <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 shrink-0">
            Tổng cộng: {totalAmount.toLocaleString("vi-VN")}đ
          </span>
        </div>

        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="p-3 bg-slate-100 border border-slate-200 rounded-xl space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  required
                  value={item.item_name}
                  onChange={(e) => handleUpdateItem(idx, "item_name", e.target.value)}
                  className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-slate-900 focus:outline-none border-b border-slate-200/80 pb-1 focus:border-[#238264]"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveItem(idx)}
                  aria-label="Xóa dòng dịch vụ"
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
                    value={item.unit_price}
                    onChange={(e) =>
                      handleUpdateItem(idx, "unit_price", parseInt(e.target.value) || 0)
                    }
                    className="w-full sm:w-28 min-w-0 bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-900 font-mono"
                  />
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] text-slate-500 shrink-0">SL:</span>
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      handleUpdateItem(idx, "quantity", parseInt(e.target.value) || 1)
                    }
                    className="w-full sm:w-16 min-w-0 bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-900 font-mono text-center"
                  />
                </div>

                <span className="col-span-2 sm:col-span-1 sm:ml-auto text-xs font-mono tabular-nums font-bold text-emerald-700 text-right">
                  {(item.unit_price * item.quantity).toLocaleString("vi-VN")}đ
                </span>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddItem}
            className="w-full py-2.5 border border-dashed border-slate-200 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:border-gray-600 transition"
          >
            ＋ Thêm dòng dịch vụ
          </button>
        </div>

        {/* VAT Selector & Financial Breakdown */}
        <div className="pt-4 mt-4 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-stretch sm:items-end gap-4">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Thuế GTGT (VAT) xuất phiếu công ty / khách hàng:
            </span>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Chọn mức thuế VAT">
              <button
                type="button"
                aria-pressed={vatRate === 0}
                onClick={() => setVatRate(0)}
                className={`min-h-[38px] px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition whitespace-nowrap ${
                  vatRate === 0
                    ? "border-[#238264] bg-[#dceee4]/15 text-[#f3d27a]"
                    : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                }`}
              >
                Không VAT
              </button>
              <button
                type="button"
                aria-pressed={vatRate === 8}
                onClick={() => setVatRate(8)}
                className={`min-h-[38px] px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition whitespace-nowrap ${
                  vatRate === 8
                    ? "border-[#238264] bg-[#dceee4]/20 text-[#f3d27a]"
                    : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                }`}
              >
                ✓ VAT 8%
              </button>
              <button
                type="button"
                aria-pressed={vatRate === 10}
                onClick={() => setVatRate(10)}
                className={`min-h-[38px] px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition whitespace-nowrap ${
                  vatRate === 10
                    ? "border-[#238264] bg-[#dceee4]/20 text-[#f3d27a]"
                    : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                }`}
              >
                ✓ VAT 10%
              </button>
            </div>
          </div>

          <div className="w-full sm:w-auto text-left sm:text-right space-y-1.5 text-xs">
            <div className="flex items-center justify-between sm:justify-end gap-4 text-slate-600">
              <span>Cộng tiền dịch vụ:</span>
              <span className="font-mono tabular-nums text-slate-900 font-semibold">
                {subtotalAmount.toLocaleString("vi-VN")}đ
              </span>
            </div>
            {vatRate > 0 && (
              <div className="flex items-center justify-between sm:justify-end gap-4 text-[#f3d27a]">
                <span>Tiền thuế GTGT (VAT {vatRate}%):</span>
                <span className="font-mono tabular-nums font-semibold">
                  +{vatAmount.toLocaleString("vi-VN")}đ
                </span>
              </div>
            )}
            <div className="pt-2 mt-1.5 border-t border-slate-200 flex items-baseline justify-between sm:justify-end gap-4 text-sm font-bold text-slate-900">
              <span>TỔNG CỘNG THANH TOÁN:</span>
              <span className="text-lg sm:text-xl font-mono tabular-nums text-emerald-700">
                {totalAmount.toLocaleString("vi-VN")}đ
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Due Date & Notes */}
      <div className="quanly-card grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">
            📅 Hạn thanh toán (nếu có)
          </label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-900 mb-1">
            📝 Ghi chú trên phiếu
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ví dụ: Đã nhận cọc 50%, thanh toán phần còn lại khi giao hồ sơ..."
            className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#238264]"
          />
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="flex justify-end pt-4 border-t border-slate-200">
        <div className="quanly-action-bar">
          <Link href="/quanly/invoices" className="quanly-btn-secondary">
            Hủy
          </Link>
          <button type="submit" disabled={loading} className="quanly-btn-primary">
            {loading ? "Đang xử lý..." : "✓ Phát hành phiếu"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function InvoiceCreatePage() {
  return (
    <Suspense
      fallback={
        <div className="quanly-content-container text-center py-20 text-slate-600">
          Đang tải giao diện lập phiếu thanh toán...
        </div>
      }
    >
      <InvoiceCreateForm />
    </Suspense>
  );
}
