"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { QuoteData } from "../quote-types";
import QuotePreview from "../components/QuotePreview";
import { generateQuoteImage, generateQuotePdf } from "@/lib/generate-quote-pdf";
import {
  CUSTOM_DOCUMENT_OPTION,
  STANDARD_DOCUMENT_CATALOG,
} from "../../lib/document-catalog";

interface ServiceItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  note?: string;
}

interface DocItem {
  id: string;
  name: string;
  quantity: number;
  note?: string;
}

interface CatalogService {
  id: string;
  code: string;
  group_name: string;
  name: string;
  vehicle_type: string;
  cost_price?: number;
  suggested_price: number;
}

export default function CreateQuotePage() {
  const router = useRouter();
  const savedPayload = useRef<string | null>(null);
  const savedVersion = useRef<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [quoteNumber, setQuoteNumber] = useState("");
  const [quoteCreatedAt, setQuoteCreatedAt] = useState<Date>(new Date());
  const [quoteStatus, setQuoteStatus] = useState<"draft" | "issued">("draft");
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [loadQuoteError, setLoadQuoteError] = useState("");
  const [pdfQuoteData, setPdfQuoteData] = useState<QuoteData | null>(null);
  const [pendingPdf, setPendingPdf] = useState(false);
  const [pdfAction, setPdfAction] = useState<"issue" | "download">("issue");
  const [exportFormat, setExportFormat] = useState<"pdf" | "image">("pdf");
  const [showPreview, setShowPreview] = useState(false);

  // Step 1: Customer state
  const [customerType, setCustomerType] = useState<"individual" | "company">("individual");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [zaloName, setZaloName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [address, setAddress] = useState("");

  // Customer search suggestions
  const [searchResults, setSearchResults] = useState<Array<{
    name: string;
    phone: string;
    company_name?: string;
    zalo_name?: string;
    tax_id?: string;
    address?: string;
  }>>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Step 2: Vehicles state
  const [vehicleMode, setVehicleMode] = useState<"single" | "multiple" | "fleet">("single");
  const [licensePlate, setLicensePlate] = useState("");
  const [vehicleBrand, setVehicleBrand] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [fleetDesc, setFleetDesc] = useState("");
  const [fleetCount, setFleetCount] = useState(1);

  // Step 3: Services & Catalog state
  const [catalog, setCatalog] = useState<CatalogService[]>([]);
  const [selectedServices, setSelectedServices] = useState<ServiceItem[]>([]);
  const [serviceSearch, setServiceSearch] = useState("");

  // Step 4: Documents state
  const [documents, setDocuments] = useState<DocItem[]>([
    { id: "doc_1", name: "Giấy đăng ký xe (Cà-vẹt gốc)", quantity: 1, note: "Bản chính" },
    { id: "doc_2", name: "CCCD gắn chip của chủ xe", quantity: 2, note: "Bản sao công chứng" },
    { id: "doc_3", name: "Hợp đồng mua bán / Chuyển nhượng xe", quantity: 2, note: "Đã công chứng" },
  ]);
  const [selectedDocCatalogId, setSelectedDocCatalogId] = useState("");

  // General settings
  const [vatRate, setVatRate] = useState(0);
  const [quoteNotes, setQuoteNotes] = useState("Báo giá có giá trị trong vòng 15 ngày kể từ ngày phát hành.");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let ignore = false;
    fetch("/api/internal/service-catalog")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data?.services) {
          setCatalog(data.services);
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("edit");
    if (!id) return;

    let ignore = false;
    const timer = window.setTimeout(() => {
      setEditId(id);
      setLoadingQuote(true);
      setLoadQuoteError("");

      fetch(`/api/internal/quotes/${encodeURIComponent(id)}`, { cache: "no-store" })
        .then(async (res) => {
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error(data?.error || "Không thể tải báo giá");
          return data;
        })
        .then((data) => {
          if (ignore) return;

          savedVersion.current = data.updatedAt;
          setQuoteNumber(data.quoteNumber || id);
          setQuoteCreatedAt(data.createdAt ? new Date(data.createdAt) : new Date());
          setQuoteStatus(data.status === "draft" ? "draft" : "issued");
          setCustomerType(data.customer?.type === "company" ? "company" : "individual");
          setCustomerName(data.customer?.name || "");
          setCustomerPhone(data.customer?.phone || "");
          setZaloName(data.customer?.zalo_name || "");
          setCompanyName(data.customer?.company_name || "");
          setTaxId(data.customer?.tax_id || "");
          setAddress(data.customer?.address || "");

          const vehicle = data.vehicles?.[0];
          if (vehicle?.description || Number(vehicle?.quantity) > 1) {
            setVehicleMode("fleet");
            setFleetDesc(vehicle.description || "");
            setFleetCount(Math.max(1, Number(vehicle.quantity) || 1));
          } else {
            setVehicleMode("single");
            setLicensePlate(vehicle?.license_plate || "");
            setVehicleBrand(vehicle?.brand || "");
            setVehicleModel(vehicle?.model || "");
          }

          setSelectedServices(Array.isArray(data.services) ? data.services : []);
          setDocuments(Array.isArray(data.documents) ? data.documents : []);
          setVatRate(Number(data.vatRate) || 0);
          setQuoteNotes(data.notes || "");
        })
        .catch((error: unknown) => {
          if (!ignore) {
            setLoadQuoteError(error instanceof Error ? error.message : "Không thể tải báo giá");
          }
        })
        .finally(() => {
          if (!ignore) setLoadingQuote(false);
        });
    }, 0);

    return () => {
      ignore = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("edit")) return;
    const rawPhone = params.get("phone")?.trim() || "";
    if (!rawPhone) return;

    let ignore = false;
    const timer = window.setTimeout(() => {
      setCustomerPhone(rawPhone);

      fetch(`/api/internal/customers?phone=${encodeURIComponent(rawPhone)}`, {
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: Array<{
              type?: string;
              name?: string;
              phone?: string;
              company_name?: string;
              zalo_name?: string;
              tax_id?: string;
              address?: string;
            }> | null
          ) => {
            if (ignore || !Array.isArray(data) || data.length === 0) return;

            const normalizedTarget = rawPhone.replace(/[\s.()-]/g, "");
            const matched =
              data.find(
                (item) => (item.phone || "").replace(/[\s.()-]/g, "") === normalizedTarget
              ) || data[0];

            if (!matched) return;
            if (matched.name) setCustomerName(matched.name);
            if (matched.phone) setCustomerPhone(matched.phone);
            if (matched.type === "company" || matched.company_name) {
              setCustomerType("company");
            }
            if (matched.company_name) setCompanyName(matched.company_name);
            if (matched.zalo_name) setZaloName(matched.zalo_name);
            if (matched.tax_id) setTaxId(matched.tax_id);
            if (matched.address) setAddress(matched.address);
          }
        )
        .catch(() => {});
    }, 0);

    return () => {
      ignore = true;
      window.clearTimeout(timer);
    };
  }, []);

  const searchCustomer = async (term: string) => {
    if (term.length < 3) {
      setSearchResults([]);
      setShowSuggestions(false);
      return;
    }
    try {
      const res = await fetch(`/api/internal/customers?q=${encodeURIComponent(term)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data || []);
        setShowSuggestions(true);
      }
    } catch {
      // ignore
    }
  };

  const selectExistingCustomer = (c: typeof searchResults[0]) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    if (c.company_name) {
      setCustomerType("company");
      setCompanyName(c.company_name);
    }
    if (c.zalo_name) setZaloName(c.zalo_name);
    if (c.tax_id) setTaxId(c.tax_id);
    if (c.address) setAddress(c.address);
    setShowSuggestions(false);
  };

  const addServiceFromCatalog = (cat: CatalogService) => {
    if (selectedServices.some((s) => s.id === cat.id)) return;
    setSelectedServices([
      ...selectedServices,
      {
        id: cat.id,
        name: cat.name,
        price: cat.suggested_price,
        quantity: 1,
        note: "",
      },
    ]);
    setServiceSearch("");
  };

  const addCustomService = () => {
    const newId = `custom_${Date.now()}`;
    setSelectedServices([
      ...selectedServices,
      {
        id: newId,
        name: "Dịch vụ theo yêu cầu",
        price: 1000000,
        quantity: 1,
        note: "",
      },
    ]);
  };

  const updateService = (id: string, field: keyof ServiceItem, value: string | number) => {
    setSelectedServices(
      selectedServices.map((s) => (s.id === id ? { ...s, [field]: value } : s))
    );
  };

  const removeService = (id: string) => {
    setSelectedServices(selectedServices.filter((s) => s.id !== id));
  };

  const addDocument = () => {
    setDocuments([
      ...documents,
      {
        id: `doc_${Date.now()}`,
        name: "",
        quantity: 1,
        note: "",
      },
    ]);
  };

  const addDocumentFromCatalog = () => {
    if (!selectedDocCatalogId) return;
    if (selectedDocCatalogId === CUSTOM_DOCUMENT_OPTION) {
      addDocument();
      setSelectedDocCatalogId("");
      return;
    }

    const item = STANDARD_DOCUMENT_CATALOG.find((c) => c.id === selectedDocCatalogId);
    if (!item) return;

    setDocuments([
      ...documents,
      {
        id: `doc_${Date.now()}`,
        name: item.name,
        quantity: item.defaultQuantity,
        note: item.defaultNote,
      },
    ]);
    setSelectedDocCatalogId("");
  };

  const removeDocument = (id: string) => {
    setDocuments(documents.filter((d) => d.id !== id));
  };

  const subtotal = selectedServices.reduce((sum, s) => sum + s.price * s.quantity, 0);
  const vatAmount = subtotal * (vatRate / 100);
  const totalAmount = Math.round(subtotal + vatAmount);

  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(amount);
  };

  const normalizedServiceSearch = serviceSearch.trim().toLowerCase();
  const suggestedServices = normalizedServiceSearch
    ? catalog
        .filter((service) => !selectedServices.some((selected) => selected.id === service.id))
        .filter((service) =>
          `${service.code} ${service.name} ${service.group_name} ${service.vehicle_type}`
            .toLowerCase()
            .includes(normalizedServiceSearch)
        )
        .slice(0, 8)
    : [];

  const buildPdfQuoteData = (
    savedQuoteNumber: string,
    status: "draft" | "issued"
  ): QuoteData => ({
    id: editId || undefined,
    customer: {
      name: customerName.trim(),
      phone: customerPhone.trim(),
      zaloName: zaloName.trim() || undefined,
      companyName: companyName.trim() || undefined,
      taxId: taxId.trim() || undefined,
      address: address.trim() || undefined,
    },
    vehicle:
      vehicleMode === "fleet"
        ? {
            ownerName: customerName.trim(),
            licensePlate: "",
            frameNumber: "",
            engineNumber: "",
            brand: "Đội xe / Lô xe",
            model: fleetDesc.trim() || `${fleetCount} xe`,
            color: "",
            yearOfManufacture: new Date().getFullYear(),
            vehicleType: "car",
            registeredProvince: "",
          }
        : licensePlate || vehicleBrand || vehicleModel
          ? {
              ownerName: customerName.trim(),
              licensePlate: licensePlate.trim(),
              frameNumber: "",
              engineNumber: "",
              brand: vehicleBrand.trim(),
              model: vehicleModel.trim(),
              color: "",
              yearOfManufacture: new Date().getFullYear(),
              vehicleType: "car",
              registeredProvince: "",
            }
          : null,
    services: selectedServices,
    documents,
    createdAt: quoteCreatedAt,
    quoteNumber: savedQuoteNumber,
    vatRate,
    includeRegistrationFee: false,
    note: quoteNotes,
    status,
  });

  useEffect(() => {
    if (!pendingPdf || !pdfQuoteData) return;
    let cancelled = false;

    const exportIssuedQuote = async () => {
      try {
        await new Promise((resolve) => window.setTimeout(resolve, 70));
        if (cancelled) return;
        if (document.fonts?.ready) await document.fonts.ready;
        const preview = document.getElementById("quote-preview");
        if (preview) {
          const images = Array.from(preview.querySelectorAll("img"));
          await Promise.all(images.map((image) => image.decode?.().catch(() => undefined)));
        }

        const safeCustomer = pdfQuoteData.customer.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .replace(/Đ/g, "D")
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "");
        const filenameBase = `BaoGia_${pdfQuoteData.quoteNumber}_${safeCustomer || "KhachHang"}`;
        const success = exportFormat === "image"
          ? await generateQuoteImage("quote-preview", `${filenameBase}.jpg`)
          : await generateQuotePdf("quote-preview", `${filenameBase}.pdf`);
        if (cancelled) return;

        if (success) {
          if (pdfAction === "issue") {
            alert(`Đã phát hành báo giá ${pdfQuoteData.quoteNumber} và tải file PDF chính thức.`);
            router.push("/quanly/quotes");
            router.refresh();
          } else if (exportFormat === "image") {
            alert(`Đã tải ảnh báo giá ${pdfQuoteData.quoteNumber} để gửi khách qua Zalo.`);
          } else {
            alert(`Đã lưu và tải PDF báo giá ${pdfQuoteData.quoteNumber}.`);
          }
        } else {
          alert(pdfAction === "issue"
            ? "Báo giá đã được phát hành nhưng chưa thể tạo file PDF. Anh/chị có thể tải lại PDF để thử lại."
            : exportFormat === "image"
              ? "Chưa thể tạo ảnh báo giá. Anh/chị vui lòng thử lại."
              : "Chưa thể tạo file PDF. Anh/chị vui lòng thử lại.");
        }
      } finally {
        if (!cancelled) {
          setPendingPdf(false);
          setSaving(false);
        }
      }
    };

    void exportIssuedQuote();
    return () => {
      cancelled = true;
    };
  }, [exportFormat, pdfAction, pdfQuoteData, pendingPdf, router]);

  const buildPayload = (status: "draft" | "issued") => ({
    customer: {
      name: customerName,
      phone: customerPhone,
      type: customerType,
      company_name: companyName || undefined,
      tax_id: taxId || undefined,
      zalo_name: zaloName || undefined,
      address: address || undefined,
    },
    vehicles: [
      vehicleMode === "fleet"
        ? {
            vehicle_type: "car",
            description: fleetDesc,
            quantity: fleetCount,
          }
        : {
            license_plate: licensePlate,
            brand: vehicleBrand,
            model: vehicleModel,
            vehicle_type: "car",
          },
    ],
    services: selectedServices,
    documents: documents
      .filter((d) => d.name.trim())
      .map((d) => ({
        ...d,
        name: d.name.trim(),
        note: d.note?.trim() || "",
      })),
    status,
    vatRate,
    notes: quoteNotes,
  });

  const isIssuedQuote = Boolean(editId && quoteStatus === "issued");
  const currentPayload = JSON.stringify(buildPayload(quoteStatus));
  useEffect(() => {
    if (isIssuedQuote && !loadingQuote && savedPayload.current === null) {
      savedPayload.current = currentPayload;
    }
  }, [isIssuedQuote, loadingQuote, currentPayload]);

  const handleSaveQuote = async (status: "draft" | "issued", format: "pdf" | "image" = "pdf") => {
    if (saving) return;
    if (!customerName.trim()) {
      alert("Vui lòng nhập họ tên khách hàng hoặc người liên hệ.");
      return;
    }
    if (!customerPhone.trim() && !zaloName.trim()) {
      alert("Vui lòng nhập số điện thoại hoặc tên Zalo để có thông tin liên hệ với khách hàng.");
      return;
    }
    if (selectedServices.length === 0) {
      alert("Vui lòng thêm ít nhất 1 dịch vụ.");
      return;
    }

    setSaving(true);
    let waitForPdf = false;
    try {
      const payload = buildPayload(status);
      const serialized = JSON.stringify(payload);
      if (isIssuedQuote && serialized === savedPayload.current) {
        waitForPdf = true;
        startDownload(format);
        return;
      }

      const requestUrl = editId
        ? `/api/internal/quotes/${encodeURIComponent(editId)}`
        : "/api/internal/quotes";
      const res = await fetch(requestUrl, {
        method: editId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, expectedUpdatedAt: savedVersion.current }),
      });

      if (res.ok) {
        const data = await res.json();
        const savedNumber = data.quoteNumber || quoteNumber;
        savedPayload.current = serialized;
        savedVersion.current = data.updatedAt ?? null;
        if (!editId && data.id) setEditId(data.id);
        setQuoteNumber(savedNumber);
        setQuoteStatus(status);

        if (status === "issued") {
          waitForPdf = true;
          setPdfAction(isIssuedQuote ? "download" : "issue");
          setExportFormat(format);
          setShowPreview(false);
          setPdfQuoteData(buildPdfQuoteData(savedNumber, "issued"));
          setPendingPdf(true);
        } else {
          alert(`Đã lưu bản nháp báo giá! Mã: ${savedNumber}`);
          router.push("/quanly/quotes");
          router.refresh();
        }
      } else {
        const err = await res.json();
        alert(err.error || "Không thể lưu báo giá.");
      }
    } catch {
      alert("Lỗi kết nối.");
    } finally {
      if (!waitForPdf) setSaving(false);
    }
  };

  const startDownload = (format: "pdf" | "image") => {
    if (!quoteNumber) {
      alert("Chưa có mã báo giá để tải PDF.");
      return;
    }

    setSaving(true);
    setPdfAction("download");
    setExportFormat(format);
    setShowPreview(false);
    setPdfQuoteData(buildPdfQuoteData(quoteNumber, "issued"));
    setPendingPdf(true);
  };

  const handleExportColorImage = () => {
    if (isIssuedQuote) {
      void handleSaveQuote("issued", "image");
      return;
    }
    if (!customerName.trim() || selectedServices.length === 0) {
      alert("Vui lòng nhập tên khách hàng và chọn ít nhất 1 dịch vụ để xuất ảnh báo giá.");
      return;
    }

    setSaving(true);
    setPdfAction("download");
    setExportFormat("image");
    setShowPreview(false);
    setPdfQuoteData(buildPdfQuoteData(quoteNumber || "BAN_NHAP", quoteStatus));
    setPendingPdf(true);
  };

  const handlePrimaryPdfAction = () => void handleSaveQuote("issued");

  if (loadingQuote) {
    return (
      <div className="quanly-card mx-auto max-w-3xl py-16 text-center text-sm text-slate-600">
        Đang tải nội dung báo giá để chỉnh sửa...
      </div>
    );
  }

  if (loadQuoteError) {
    return (
      <div className="quanly-card mx-auto max-w-3xl py-16 text-center">
        <div className="font-semibold text-rose-700">{loadQuoteError}</div>
        <Link href="/quanly/quotes" className="quanly-btn-secondary mt-5 inline-flex">
          Quay lại danh sách báo giá
        </Link>
      </div>
    );
  }

  return (
    <div className="quanly-content-container max-w-6xl pb-6">
      {/* Top Header */}
      <div className="quanly-page-header">
        <div className="quanly-page-title-group">
          <div className="flex items-center gap-2 text-xs text-slate-600 mb-1">
            <Link href="/quanly/quotes" className="hover:underline">Báo giá</Link>
            <span>/</span>
            <span className="text-slate-800">{editId ? "Chỉnh sửa báo giá" : "Lập báo giá mới"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {editId ? `Báo giá ${quoteNumber}` : "Tạo Báo Giá Dịch Vụ Mới"}
            </h1>
            {editId && (
              <span
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  quoteStatus === "issued"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                    : "border-gray-600 bg-slate-100 text-slate-700"
                }`}
              >
                {quoteStatus === "issued" ? "Đã phát hành" : "Bản nháp"}
              </span>
            )}
          </div>
        </div>

        <div className="quanly-action-bar">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            disabled={saving}
            className="quanly-btn-secondary"
          >
            Xem trước
          </button>
          {!isIssuedQuote && (
            <button
              type="button"
              onClick={() => void handleSaveQuote("draft")}
              disabled={saving}
              className="quanly-btn-secondary"
            >
              Lưu bản nháp
            </button>
          )}
          <button
            type="button"
            onClick={handleExportColorImage}
            disabled={saving}
            className="quanly-btn-secondary"
            title="Lưu ảnh JPG bản màu đẹp để gửi qua Zalo"
          >
            {saving ? "Đang xử lý..." : "▧ Lưu ảnh màu (Zalo)"}
          </button>
          {isIssuedQuote ? (
            <button
              type="button"
              onClick={handlePrimaryPdfAction}
              disabled={saving}
              className="quanly-btn-gold quanly-action-span-full"
            >
              {saving ? "Đang xử lý..." : "Lưu & tải PDF"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryPdfAction}
              disabled={saving}
              className="quanly-btn-gold"
            >
              {saving ? "Đang xử lý..." : "✓ Phát hành & PDF"}
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Customer Info */}
      <div className="quanly-card space-y-4">
        <div className="quanly-section-head border-b border-slate-200 pb-2.5">
          <h2 className="text-base font-bold text-[#17624b]">1. Thông tin khách hàng</h2>
          <span className="text-xs font-normal text-slate-600">Hỗ trợ cá nhân &amp; doanh nghiệp</span>
        </div>

        <div className="flex flex-wrap gap-4 sm:gap-6 text-xs text-slate-700">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              checked={customerType === "individual"}
              onChange={() => setCustomerType("individual")}
              className="accent-[#d4af37]"
            />
            <span className="font-medium">Khách hàng cá nhân</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              checked={customerType === "company"}
              onChange={() => setCustomerType("company")}
              className="accent-[#d4af37]"
            />
            <span className="font-medium">Khách hàng doanh nghiệp</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="relative">
            <label className="block text-slate-600 mb-1">Họ tên khách hàng / Người liên hệ *</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                void searchCustomer(e.target.value);
              }}
              placeholder="Ví dụ: Nguyễn Văn A"
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
            />
            {showSuggestions && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-300 rounded-lg shadow-xl z-20 max-h-48 overflow-y-auto">
                {searchResults.map((c, i) => (
                  <div
                    key={i}
                    onClick={() => selectExistingCustomer(c)}
                    className="p-2.5 hover:bg-emerald-50 cursor-pointer border-b border-slate-200 last:border-b-0"
                  >
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-600">
                      {c.phone || (c.zalo_name ? `Zalo: ${c.zalo_name}` : "Chưa có thông tin liên hệ")}
                    </div>
                    {c.company_name && <div className="text-[11px] text-slate-600">{c.company_name}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-slate-600 mb-1">Số điện thoại (nếu có)</label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => {
                setCustomerPhone(e.target.value);
                void searchCustomer(e.target.value);
              }}
              placeholder="0901234567"
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 font-mono focus:outline-none focus:border-[#238264]"
            />
          </div>

          <div>
            <label className="block text-slate-600 mb-1">Tên Zalo / tài khoản liên hệ</label>
            <input
              type="text"
              value={zaloName}
              onChange={(e) => setZaloName(e.target.value)}
              placeholder="Tên tài khoản Zalo"
              className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
            />
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
              Chỉ cần có số điện thoại hoặc tên Zalo.
            </p>
          </div>
        </div>

        {customerType === "company" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-200">
            <div>
              <label className="block text-slate-600 mb-1">Tên công ty / Doanh nghiệp</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Công ty TNHH Vận Tải ABC"
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Mã số thuế (MST)</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="0312345678"
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 font-mono focus:outline-none focus:border-[#238264]"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-slate-600 mb-1 text-xs">Địa chỉ khách hàng</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Số nhà, đường, quận/huyện, tỉnh/thành phố..."
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 text-xs focus:outline-none focus:border-[#238264]"
          />
        </div>
      </div>

      {/* Section 2: Vehicles Info */}
      <div className="quanly-card space-y-4">
        <div className="quanly-section-head border-b border-slate-200 pb-2.5">
          <h2 className="text-base font-bold text-[#17624b]">2. Thông tin xe / Phương tiện</h2>
          <div className="flex flex-wrap gap-4 text-xs font-normal">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                checked={vehicleMode === "single"}
                onChange={() => setVehicleMode("single")}
                className="accent-[#d4af37]"
              />
              <span>1 Xe</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                checked={vehicleMode === "fleet"}
                onChange={() => setVehicleMode("fleet")}
                className="accent-[#d4af37]"
              />
              <span>Đội xe / Lô xe</span>
            </label>
          </div>
        </div>

        {vehicleMode === "single" ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">Biển số xe</label>
              <input
                type="text"
                value={licensePlate}
                onChange={(e) => setLicensePlate(e.target.value.toUpperCase())}
                placeholder="VD: 51H-123.45"
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 font-mono font-bold focus:outline-none focus:border-[#238264]"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Hãng xe</label>
              <input
                type="text"
                value={vehicleBrand}
                onChange={(e) => setVehicleBrand(e.target.value)}
                placeholder="VD: Toyota, Honda, Mazda..."
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Dòng xe / Model</label>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="VD: Camry, Fortuner, SH 150i..."
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-slate-600 mb-1">Mô tả đội xe / Lô xe doanh nghiệp</label>
              <input
                type="text"
                value={fleetDesc}
                onChange={(e) => setFleetDesc(e.target.value)}
                placeholder="VD: Đội 10 xe tải Hino giao nhận hàng, 5 xe bán tải công ty..."
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 focus:outline-none focus:border-[#238264]"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Số lượng xe dự kiến</label>
              <input
                type="number"
                min="1"
                value={fleetCount}
                onChange={(e) => setFleetCount(Number(e.target.value) || 1)}
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-800 font-mono text-center focus:outline-none focus:border-[#238264]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Services Cart */}
      <div className="quanly-card space-y-5 !p-0">
        <div className="quanly-section-head px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 bg-gradient-to-r from-[#edf5ef] to-[#f8fbf7]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#dceee4]/15 text-[#114c3a]">🛒</span>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">3. Chọn dịch vụ cần báo giá</h2>
            </div>
            <p className="text-xs text-slate-600 mt-1.5 sm:ml-10">
              Chọn từ danh mục chuẩn hoặc thêm một dòng riêng cho hồ sơ đặc thù.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-full border border-[#238264]/25 bg-[#dceee4]/10 px-3 py-1.5 text-xs text-[#114c3a] whitespace-nowrap">
              {selectedServices.length} dịch vụ đã chọn
            </span>
            <button type="button" onClick={addCustomService} className="quanly-btn-secondary !py-1.5 !px-3 text-xs">
              ＋ Dòng tự nhập
            </button>
          </div>
        </div>

        <div className="relative z-20 px-4 sm:px-6">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">⌕</span>
            <input
              type="search"
              value={serviceSearch}
              onChange={(e) => setServiceSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setServiceSearch("");
              }}
              placeholder="Nhập tên hoặc mã dịch vụ để tìm và thêm..."
              aria-label="Tìm dịch vụ cần báo giá"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="service-suggestions"
              aria-expanded={Boolean(normalizedServiceSearch)}
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 shadow-inner outline-none transition focus:border-[#238264] focus:ring-2 focus:ring-[#d4af37]/10"
            />

            {normalizedServiceSearch && (
              <div
                id="service-suggestions"
                className="absolute left-0 right-0 top-[calc(100%+8px)] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl shadow-black/60"
              >
                {suggestedServices.length > 0 ? (
                  <div className="max-h-72 overflow-y-auto p-1.5">
                    {suggestedServices.map((service) => (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => addServiceFromCatalog(service)}
                        className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-white/[0.06] focus:bg-white/[0.06] focus:outline-none"
                      >
                        <span className="hidden shrink-0 rounded bg-emerald-50 px-1.5 py-1 font-mono text-[9px] text-slate-500 sm:inline">
                          {service.code}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900">
                            {service.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                            {service.vehicle_type === "car"
                              ? "Ô tô"
                              : service.vehicle_type === "motorbike"
                              ? "Xe máy"
                              : "Mọi loại xe"}
                            <span className="px-1.5 text-gray-700">•</span>
                            {service.group_name.replace(/^Nhóm \d+:\s*/, "")}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-mono text-xs font-bold text-emerald-700">
                            {formatMoney(service.suggested_price)}
                          </span>
                          <span className="mt-0.5 block text-[11px] font-bold text-[#17624b] group-hover:text-[#f1d66f]">
                            + Thêm
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-4 text-center text-xs text-slate-500">
                    Không tìm thấy dịch vụ phù hợp. Anh/chị có thể chọn “Dòng tự nhập”.
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Gõ một phần tên dịch vụ, loại xe hoặc mã dịch vụ.
          </p>
        </div>

        {/* Mobile Editable Service Cards */}
        <div className="px-4 space-y-3 md:hidden">
          {selectedServices.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              <span className="block text-2xl mb-2">🧾</span>
              Chưa có dịch vụ nào. Anh/chị hãy chọn từ danh mục phía trên.
            </div>
          ) : (
            selectedServices.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <textarea
                    rows={2}
                    value={item.name}
                    onChange={(e) => updateService(item.id, "name", e.target.value)}
                    className="flex-1 min-w-0 resize-none bg-transparent text-sm font-semibold leading-snug text-slate-900 border-b border-slate-200 pb-1 focus:border-[#238264] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeService(item.id)}
                    aria-label="Xóa dòng dịch vụ"
                    className="text-slate-600 hover:text-red-700 text-sm px-2 py-1 shrink-0"
                  >
                    ✕
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">Đơn giá (VNĐ)</label>
                    <input
                      type="number"
                      step="50000"
                      value={item.price}
                      onChange={(e) => updateService(item.id, "price", Number(e.target.value))}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-800 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">Số lượng</label>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => updateService(item.id, "quantity", Number(e.target.value) || 1)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-center text-slate-800 focus:outline-none focus:border-[#238264]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-200">
                  <input
                    type="text"
                    value={item.note || ""}
                    onChange={(e) => updateService(item.id, "note", e.target.value)}
                    placeholder="Ghi chú..."
                    className="flex-1 min-w-0 bg-transparent text-slate-600 focus:outline-none"
                  />
                  <span className="font-mono font-bold text-emerald-700 shrink-0">
                    {formatMoney(item.price * item.quantity)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Selected Services Table */}
        <div
          className="mx-6 hidden md:block quanly-table-scroll border border-slate-200 rounded-xl bg-white"
          tabIndex={0}
          role="region"
          aria-label="Bảng dịch vụ báo giá"
        >
          <table className="w-full min-w-[680px] text-left text-xs text-slate-700">
            <thead className="uppercase bg-slate-100 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Tên dịch vụ</th>
                <th className="px-4 py-2.5 w-36 whitespace-nowrap">Đơn giá (VNĐ)</th>
                <th className="px-4 py-2.5 w-24 text-center whitespace-nowrap">Số lượng</th>
                <th className="px-4 py-2.5 w-36 text-right whitespace-nowrap">Thành tiền</th>
                <th className="px-4 py-2.5">Ghi chú</th>
                <th className="px-4 py-2.5 w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {selectedServices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500">
                    <span className="block text-2xl mb-2">🧾</span>
                    Chưa có dịch vụ nào. Anh/chị hãy chọn từ danh mục phía trên.
                  </td>
                </tr>
              ) : (
                selectedServices.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateService(item.id, "name", e.target.value)}
                        className="w-full bg-transparent border-b border-transparent focus:border-gray-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        step="50000"
                        value={item.price}
                        onChange={(e) => updateService(item.id, "price", Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 font-mono text-slate-800 focus:outline-none focus:border-[#238264]"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateService(item.id, "quantity", Number(e.target.value) || 1)}
                        className="w-16 bg-white border border-slate-300 rounded px-2 py-1 font-mono text-center text-slate-800 focus:outline-none focus:border-[#238264]"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      {formatMoney(item.price * item.quantity)}
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="text"
                        value={item.note || ""}
                        onChange={(e) => updateService(item.id, "note", e.target.value)}
                        placeholder="Ghi chú chi tiết..."
                        className="w-full bg-transparent border-b border-transparent focus:border-gray-500 text-slate-600 focus:outline-none"
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeService(item.id)}
                        className="text-slate-500 hover:text-red-700 text-sm"
                        title="Xóa dòng này"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pricing Summary */}
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-end gap-4 px-4 sm:px-6 py-4 sm:py-5 border-t border-slate-200 bg-black/15">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-600">Thuế GTGT (VAT):</span>
            <select
              value={vatRate}
              onChange={(e) => setVatRate(Number(e.target.value))}
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none"
            >
              <option value={0}>0% (Không chịu thuế)</option>
              <option value={8}>8% (VAT ưu đãi)</option>
              <option value={10}>10% (VAT tiêu chuẩn)</option>
            </select>
          </div>

          <div className="w-full sm:w-auto text-left sm:text-right space-y-1.5">
            <div className="text-xs text-slate-600 flex items-center justify-between sm:justify-end gap-3">
              <span>Tổng tiền dịch vụ:</span>
              <span className="font-mono tabular-nums text-slate-900">{formatMoney(subtotal)}</span>
            </div>
            {vatRate > 0 && (
              <div className="text-xs text-slate-600 flex items-center justify-between sm:justify-end gap-3">
                <span>Tiền thuế VAT ({vatRate}%):</span>
                <span className="font-mono tabular-nums text-slate-900">{formatMoney(vatAmount)}</span>
              </div>
            )}
            <div className="text-base font-bold text-slate-900 pt-2 mt-2 border-t border-slate-300 flex items-baseline justify-between sm:justify-end gap-3">
              <span>TỔNG CỘNG:</span>
              <span className="text-xl sm:text-2xl font-mono tabular-nums text-emerald-700">
                {formatMoney(totalAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 4: Documents Checklist */}
      <div className="quanly-card space-y-4">
        <div className="quanly-section-head pb-2.5 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#17624b]">
              4. Hồ sơ thủ tục cần chuẩn bị (Đính kèm báo giá)
            </h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Chọn từ danh mục chuẩn hoặc bấm &ldquo;+ Dòng nhập tay&rdquo; cho giấy tờ ngoài danh mục
            </p>
          </div>
          <button
            type="button"
            onClick={addDocument}
            className="quanly-btn-secondary !py-1.5 !px-3 text-xs shrink-0"
          >
            + Dòng nhập tay
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <select
            aria-label="Chọn giấy tờ đính kèm báo giá từ danh mục chuẩn"
            value={selectedDocCatalogId}
            onChange={(e) => setSelectedDocCatalogId(e.target.value)}
            className="w-full sm:flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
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
            onClick={addDocumentFromCatalog}
            disabled={!selectedDocCatalogId}
            className="quanly-btn-secondary w-full sm:w-auto shrink-0 !py-2 !px-3.5 text-xs disabled:opacity-45"
          >
            + Thêm từ danh mục
          </button>
        </div>

        <div className="space-y-2.5">
          {documents.map((doc, idx) => (
            <div
              key={doc.id}
              className="flex flex-col md:flex-row md:items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200 text-xs"
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-slate-500 font-mono w-5 shrink-0">{idx + 1}.</span>
                <input
                  type="text"
                  value={doc.name}
                  onChange={(e) => {
                    setDocuments(
                      documents.map((d) => (d.id === doc.id ? { ...d, name: e.target.value } : d))
                    );
                  }}
                  placeholder="Nhập tên giấy tờ yêu cầu..."
                  className="flex-1 min-w-0 bg-transparent font-medium text-slate-900 focus:outline-none border-b border-transparent focus:border-[#238264] pb-0.5"
                />
                <button
                  type="button"
                  onClick={() => removeDocument(doc.id)}
                  aria-label="Xóa giấy tờ"
                  className="md:hidden text-slate-500 hover:text-red-700 p-1 shrink-0"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center gap-2.5 pl-7 md:pl-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-slate-500 text-[11px]">SL:</span>
                  <input
                    type="number"
                    min="1"
                    value={doc.quantity}
                    onChange={(e) => {
                      setDocuments(
                        documents.map((d) => (d.id === doc.id ? { ...d, quantity: Number(e.target.value) || 1 } : d))
                      );
                    }}
                    className="w-12 bg-slate-100 border border-slate-300 rounded text-center text-slate-800 py-1 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={doc.note || ""}
                  onChange={(e) => {
                    setDocuments(
                      documents.map((d) => (d.id === doc.id ? { ...d, note: e.target.value } : d))
                    );
                  }}
                  placeholder="Ghi chú (bản chính / công chứng)..."
                  className="flex-1 md:w-48 md:flex-none min-w-0 bg-transparent text-slate-600 text-xs focus:outline-none border-b border-slate-200/70 focus:border-gray-600 pb-0.5"
                />
                <button
                  type="button"
                  onClick={() => removeDocument(doc.id)}
                  aria-label="Xóa giấy tờ"
                  className="hidden md:inline-flex text-slate-500 hover:text-red-700 p-1 shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>

        <div>
          <label className="block text-slate-600 mb-1 text-xs">Điều khoản &amp; Ghi chú chung ở cuối báo giá</label>
          <textarea
            rows={2}
            value={quoteNotes}
            onChange={(e) => setQuoteNotes(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:border-[#238264]"
          />
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex justify-end pt-4 border-t border-slate-200">
        <div className="quanly-action-bar">
          <Link href="/quanly/quotes" className="quanly-btn-secondary">
            Hủy bỏ
          </Link>
          {!isIssuedQuote && (
            <button
              type="button"
              onClick={() => void handleSaveQuote("draft")}
              disabled={saving}
              className="quanly-btn-secondary"
            >
              Lưu bản nháp
            </button>
          )}
          <button
            type="button"
            onClick={handleExportColorImage}
            disabled={saving}
            className="quanly-btn-secondary"
            title="Lưu ảnh JPG bản màu đẹp để gửi qua Zalo"
          >
            {saving ? "Đang xử lý..." : "▧ Lưu ảnh màu (Zalo)"}
          </button>
          {isIssuedQuote ? (
            <button
              type="button"
              onClick={handlePrimaryPdfAction}
              disabled={saving}
              className="quanly-btn-gold quanly-action-span-full"
            >
              {saving ? "Đang xử lý..." : "Lưu & tải PDF"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryPdfAction}
              disabled={saving}
              className="quanly-btn-gold"
            >
              {saving ? "Đang xử lý..." : "✓ Phát hành & xuất PDF"}
            </button>
          )}
        </div>
      </div>

      {showPreview && (
        <div className="quote-preview-modal-overlay fixed inset-0 z-50 overflow-y-auto bg-black/80 p-3 pb-8 backdrop-blur-sm sm:p-6">
          <div className="mx-auto max-w-5xl">
            <div className="print:hidden sticky top-2 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">Xem trước báo giá</div>
                <div className="text-xs text-slate-600">
                  Chọn Bản màu để lưu ảnh gửi Zalo hoặc Bản trắng đen để in giấy A4.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-emerald-50 shrink-0"
              >
                Đóng
              </button>
            </div>
            <QuotePreview
              quoteData={buildPdfQuoteData(quoteNumber || "BẢN NHÁP", quoteStatus)}
              onPrev={() => setShowPreview(false)}
              onNext={handlePrimaryPdfAction}
              onSaveImage={isIssuedQuote ? handleExportColorImage : undefined}
              elementId="quote-preview-modal"
              saving={saving}
            />
          </div>
        </div>
      )}

      {pendingPdf && pdfQuoteData && (
        <div className="pointer-events-none fixed left-[-10000px] top-0" aria-hidden="true">
          <QuotePreview
            quoteData={pdfQuoteData}
            onPrev={() => {}}
            onNext={() => {}}
            initialMode="color"
            elementId="quote-preview"
          />
        </div>
      )}
    </div>
  );
}
