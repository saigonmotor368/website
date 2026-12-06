"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, type ComponentType } from "react";
import {
  IconCases,
  IconClose,
  IconCosts,
  IconCustomers,
  IconDashboard,
  IconGlobe,
  IconInvoices,
  IconLeads,
  IconQuotes,
  IconServices,
  IconSettings,
} from "./QuanlyIcons";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  userRole?: string | null;
}

const navItems: Array<{
  href: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
}> = [
  { href: "/quanly", label: "Tổng quan", Icon: IconDashboard },
  { href: "/quanly/quick-quote", label: "Báo giá nhanh", Icon: IconQuotes },
  { href: "/quanly/quotes", label: "Báo giá dịch vụ", Icon: IconQuotes },
  { href: "/quanly/cases", label: "Hồ sơ thực hiện", Icon: IconCases },
  { href: "/quanly/customers", label: "Khách hàng", Icon: IconCustomers },
  { href: "/quanly/invoices", label: "Phiếu thanh toán", Icon: IconInvoices },
  { href: "/quanly/costs", label: "Chi phí & Lợi nhuận", Icon: IconCosts },
  { href: "/quanly/leads", label: "Khách tiềm năng", Icon: IconLeads },
  { href: "/quanly/services", label: "Bảng giá mẫu", Icon: IconServices },
  { href: "/quanly/security", label: "Bảo mật tài khoản", Icon: IconSettings },
  { href: "/quanly/settings", label: "Cài đặt hệ thống", Icon: IconSettings, ownerOnly: true },
];

export default function ManagementSidebar({ open, onClose, userRole }: SidebarProps) {
  const pathname = usePathname();
  const sidebarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 1023px)").matches) return;
    const previousFocus = document.activeElement;
    const sidebar = sidebarRef.current;
    const controls = () => Array.from(sidebar?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") || []);
    controls()[0]?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const elements = controls();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", trapFocus);
    return () => {
      document.removeEventListener("keydown", trapFocus);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [open]);
  const roleLabel =
    userRole === "owner"
      ? "Chủ hệ thống"
      : userRole === "staff"
        ? "Nhân viên"
        : "Đang tải...";
  const roleClass =
    userRole === "owner"
      ? "quanly-badge-owner"
      : userRole === "staff"
        ? "quanly-badge-staff"
        : "rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600";

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      <aside ref={sidebarRef} role={open ? "dialog" : undefined} aria-modal={open || undefined} className={open ? "quanly-sidebar mobile-open" : "quanly-sidebar"} aria-label="Menu điều hướng quản lý">
        {/* Brand logo */}
        <div className="quanly-sidebar-logo">
          <span className="quanly-brand-emblem h-10 w-10 p-1">
            <Image
              src="/logo_sgm_gold.png"
              alt="Saigon Motor"
              width={34}
              height={34}
              className="object-contain"
            />
          </span>
          <div className="flex-1 min-w-0">
            <span className="block font-bold text-slate-900 text-sm tracking-wide leading-tight truncate">
              SAIGON MOTOR
            </span>
            <span className="block text-[11px] text-[#17624b] font-semibold truncate">
              Hệ thống Quản lý
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng menu"
            className="lg:hidden min-w-[40px] min-h-[40px] grid place-items-center rounded-lg bg-emerald-50 text-slate-700 hover:text-slate-900"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation list */}
        <nav className="quanly-nav-list">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Phân hệ nghiệp vụ
          </div>

          {navItems
            .filter((item) => !item.ownerOnly || userRole === "owner")
            .map((item) => {
              const isActive =
                item.href === "/quanly"
                  ? pathname === "/quanly"
                  : pathname?.startsWith(item.href);
              const NavIcon = item.Icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={isActive ? "quanly-nav-item active" : "quanly-nav-item"}
                >
                  <NavIcon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}

          <div className="pt-4 px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Công cụ hỗ trợ
          </div>

          <Link
            href="/"
            className="quanly-nav-item text-xs text-slate-600 hover:text-slate-900"
            target="_blank"
            rel="noopener noreferrer"
          >
            <IconGlobe className="w-[18px] h-[18px] shrink-0" />
            <span>Trang web chính</span>
          </Link>
        </nav>

        {/* User role bottom info */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Quyền truy cập:</span>
            <span className={roleClass}>{roleLabel}</span>
          </div>
        </div>
      </aside>
    </>
  );
}
