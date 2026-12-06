import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/staff-auth";
import ManagementShell from "./components/ManagementShell";
import "./quanly.css";

export const metadata: Metadata = {
  title: { absolute: "Saigon Motor" },
  applicationName: "Saigon Motor",
  description: "Hệ thống quản lý hồ sơ và dịch vụ pháp lý xe Saigon Motor.",
  manifest: "/quanly.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Saigon Motor",
    statusBarStyle: "default",
  },
  robots: { index: false, follow: false, noarchive: true, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#f3f7f3",
  colorScheme: "light",
  viewportFit: "cover",
};

export default async function ManagementLayout({ children }: { children: React.ReactNode }) {
  const staff = await getCurrentStaff();
  if (!staff) {
    const path = (await headers()).get("x-sgm-return-to") || "/quanly";
    const next = path === "/quanly" || path.startsWith("/quanly/") || path.startsWith("/quanly?") ? path : "/quanly";
    redirect(`/dang-nhap-noi-bo?next=${encodeURIComponent(next)}`);
  }
  return <ManagementShell initialStaff={{ name: staff.profile.full_name, email: staff.user.email || null, role: staff.profile.role }}>{children}</ManagementShell>;
}
