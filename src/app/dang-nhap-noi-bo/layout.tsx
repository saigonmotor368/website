import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Đăng nhập nội bộ",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#f1f6f1", colorScheme: "light", viewportFit: "cover" };

export default function StaffLoginLayout({ children }: { children: React.ReactNode }) { return children; }
