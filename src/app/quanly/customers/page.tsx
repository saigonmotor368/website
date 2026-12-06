"use client";

import { useEffect, useState } from "react";

interface Customer {
  id: string;
  type: "individual" | "company";
  name: string;
  company_name?: string | null;
  phone: string;
  zalo_name?: string | null;
  email?: string | null;
  tax_id?: string | null;
  address?: string | null;
  notes?: string | null;
  created_at?: string;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  // Form fields
  const [formData, setFormData] = useState({
    type: "individual" as "individual" | "company",
    name: "",
    company_name: "",
    phone: "",
    zalo_name: "",
    email: "",
    tax_id: "",
    address: "",
    notes: "",
  });

  const fetchCustomers = async (query = "") => {
    setLoading(true);
    try {
      const url = query
        ? `/api/internal/customers?q=${encodeURIComponent(query)}`
        : "/api/internal/customers";
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setCustomers(data || []);
      }
    } catch (err) {
      console.error("Lỗi tải khách hàng:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCustomers(searchTerm);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.phone) {
      alert("Vui lòng điền họ tên và số điện thoại.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/internal/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setModalOpen(false);
        setFormData({
          type: "individual",
          name: "",
          company_name: "",
          phone: "",
          zalo_name: "",
          email: "",
          tax_id: "",
          address: "",
          notes: "",
        });
        void fetchCustomers(searchTerm);
      } else {
        const err = await res.json();
        alert(err.error || "Không thể tạo khách hàng.");
      }
    } catch {
      alert("Lỗi kết nối.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="quanly-content-container space-y-6">
      {/* Header */}
      <div className="quanly-page-header">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Khách hàng</h1>
          <p className="text-slate-600 text-sm mt-1">
            Danh sách khách hàng cá nhân, doanh nghiệp và thông tin liên hệ Zalo/MST.
          </p>
        </div>
        <div className="quanly-action-bar quanly-action-bar-single">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="quanly-btn-gold"
          >
            <span>+ Thêm Khách Hàng</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="quanly-card !p-3 flex items-center gap-3">
        <span className="text-slate-600 pl-1 shrink-0">🔍</span>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Tìm theo tên, SĐT, tên Zalo, công ty, MST..."
          className="bg-transparent w-full min-w-0 text-sm text-slate-800 placeholder-gray-500 focus:outline-none py-1"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm("")}
            className="text-slate-600 hover:text-slate-900 text-xs px-2 py-1.5 shrink-0 whitespace-nowrap"
          >
            ✕ Xóa
          </button>
        )}
      </div>

      {/* Customers List — Mobile Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="quanly-card text-center py-10 text-slate-500 text-sm">
            Đang tìm kiếm khách hàng...
          </div>
        ) : customers.length === 0 ? (
          <div className="quanly-card text-center py-10 text-slate-500 text-sm">
            Không tìm thấy khách hàng nào.
          </div>
        ) : (
          customers.map((c) => (
            <div key={c.id} className="quanly-mobile-card space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 text-base truncate">{c.name}</div>
                  <a
                    href={`tel:${c.phone}`}
                    className="font-mono text-sm text-[#17624b] font-semibold hover:underline inline-block mt-0.5 tabular-nums"
                  >
                    {c.phone}
                  </a>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                    c.type === "company"
                      ? "bg-purple-50/60 text-purple-700 border-purple-800/40"
                      : "bg-teal-50/60 text-teal-700 border-teal-800/40"
                  }`}
                >
                  {c.type === "company" ? "Doanh nghiệp" : "Cá nhân"}
                </span>
              </div>

              {(c.zalo_name || c.company_name || c.address || c.notes) && (
                <div className="text-xs text-slate-600 space-y-1.5 border-t border-slate-200 pt-2.5">
                  {c.zalo_name && (
                    <div>
                      Zalo: <span className="text-blue-700 font-medium">{c.zalo_name}</span>
                    </div>
                  )}
                  {c.company_name && (
                    <div>
                      <span className="font-semibold text-slate-800">{c.company_name}</span>
                      {c.tax_id && (
                        <span className="font-mono text-slate-600"> · MST: {c.tax_id}</span>
                      )}
                    </div>
                  )}
                  {c.address && <div className="line-clamp-2">Địa chỉ: {c.address}</div>}
                  {c.notes && <div className="text-slate-500 line-clamp-2">Ghi chú: {c.notes}</div>}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200">
                <a
                  href={`/quanly/quotes/create?phone=${encodeURIComponent(c.phone)}`}
                  className="quanly-btn-gold w-full justify-center text-xs"
                >
                  Tạo báo giá
                </a>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Customers List — Desktop Table */}
      <div className="hidden md:block quanly-card !p-0 overflow-hidden">
        <div
          className="quanly-table-scroll"
          role="region"
          aria-label="Bảng danh sách khách hàng"
          tabIndex={0}
        >
          <table className="w-full min-w-[820px] text-left text-sm text-slate-700">
            <thead className="text-xs uppercase text-slate-500 bg-slate-50 border-b border-slate-200 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3.5">Khách hàng</th>
                <th className="px-5 py-3.5">Số điện thoại / Zalo</th>
                <th className="px-5 py-3.5">Loại khách</th>
                <th className="px-5 py-3.5">Doanh nghiệp / MST</th>
                <th className="px-5 py-3.5">Địa chỉ</th>
                <th className="px-5 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-500">
                    Đang tìm kiếm khách hàng...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-500">
                    Không tìm thấy khách hàng nào.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-4">
                      <div className="font-bold text-slate-900">{c.name}</div>
                      {c.notes && (
                        <div className="text-xs text-slate-500 truncate max-w-xs">
                          {c.notes}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <a
                        href={`tel:${c.phone}`}
                        className="font-mono text-[#17624b] font-semibold hover:underline block tabular-nums"
                      >
                        {c.phone}
                      </a>
                      {c.zalo_name && (
                        <div className="text-xs text-slate-600">
                          Zalo: <span className="text-blue-700">{c.zalo_name}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          c.type === "company"
                            ? "bg-purple-50/60 text-purple-700 border border-purple-800/40"
                            : "bg-teal-50/60 text-teal-700 border border-teal-800/40"
                        }`}
                      >
                        {c.type === "company" ? "Doanh nghiệp" : "Cá nhân"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      {c.company_name ? (
                        <>
                          <div className="font-semibold text-slate-800">
                            {c.company_name}
                          </div>
                          {c.tax_id && (
                            <div className="font-mono text-slate-600">
                              MST: {c.tax_id}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600 max-w-xs truncate">
                      {c.address || "—"}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <a
                        href={`/quanly/quotes/create?phone=${encodeURIComponent(c.phone)}`}
                        className="inline-flex items-center justify-center rounded-lg border border-[#238264]/40 bg-[#dceee4]/10 px-3 py-1.5 text-xs font-semibold text-[#114c3a] hover:bg-[#dceee4]/20"
                      >
                        Tạo báo giá
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add Customer */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-xl max-w-lg w-full p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-lg font-bold text-[#17624b]">Thêm khách hàng mới</h2>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-600 hover:text-slate-900 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-4 text-xs">
              <div className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="radio"
                    name="type"
                    checked={formData.type === "individual"}
                    onChange={() => setFormData({ ...formData, type: "individual" })}
                  />
                  <span>Khách hàng cá nhân</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="radio"
                    name="type"
                    checked={formData.type === "company"}
                    onChange={() => setFormData({ ...formData, type: "company" })}
                  />
                  <span>Khách hàng doanh nghiệp</span>
                </label>
              </div>

              <div>
                <label className="block text-slate-600 mb-1 font-medium">
                  {formData.type === "company" ? "Họ tên người liên hệ *" : "Họ và tên khách hàng *"}
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
                  placeholder="Ví dụ: Nguyễn Văn A"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Số điện thoại *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 font-mono focus:outline-none focus:border-[#238264]"
                    placeholder="0901234567"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-medium">Tên Zalo (nếu có)</label>
                  <input
                    type="text"
                    value={formData.zalo_name}
                    onChange={(e) => setFormData({ ...formData, zalo_name: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
                    placeholder="Tên Zalo khách hàng"
                  />
                </div>
              </div>

              {formData.type === "company" && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-slate-600 mb-1 font-medium">Tên công ty / Doanh nghiệp</label>
                    <input
                      type="text"
                      value={formData.company_name}
                      onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
                      placeholder="Công ty TNHH..."
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1 font-medium">Mã số thuế (MST)</label>
                    <input
                      type="text"
                      value={formData.tax_id}
                      onChange={(e) => setFormData({ ...formData, tax_id: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 font-mono focus:outline-none focus:border-[#238264]"
                      placeholder="0301234567"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-600 mb-1 font-medium">Địa chỉ</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
                  placeholder="Số nhà, đường, phường, quận/huyện..."
                />
              </div>

              <div>
                <label className="block text-slate-600 mb-1 font-medium">Ghi chú thêm</label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
                  placeholder="Ghi chú sở thích, nhu cầu, thời gian tiện liên hệ..."
                />
              </div>

              <div className="quanly-action-bar pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="quanly-btn-secondary"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="quanly-btn-gold"
                >
                  {creating ? "Đang lưu..." : "Lưu khách hàng"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
