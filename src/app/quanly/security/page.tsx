"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { passkeyErrorMessage, runStaffPasskey, staffPasskeyAction, supportsStaffPasskeys } from "@/lib/staff-passkeys-browser";

interface StaffPasskey { id: string; friendly_name?: string; created_at: string; last_used_at?: string }
const date = (value?: string) => value ? new Date(value).toLocaleDateString("vi-VN") : "Chưa sử dụng";

export default function StaffSecurityPage() {
  const [credentials, setCredentials] = useState<StaffPasskey[]>([]);
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setSupported(supportsStaffPasskeys());
    try {
      const response = await fetch("/api/auth/passkeys", { cache: "no-store" });
      const capabilities = await response.json();
      if (!response.ok) throw new Error(capabilities.error || "Không thể kiểm tra cấu hình passkey.");
      setEnabled(capabilities.enabled === true);
      if (!capabilities.enabled) return;
      const listResponse = await fetch("/api/auth/passkeys?scope=credentials", { cache: "no-store" });
      const data = await listResponse.json();
      if (!listResponse.ok) throw new Error(data.error || "Không thể tải passkey.");
      if (!Array.isArray(data.credentials)) throw new Error("Danh sách passkey chưa hợp lệ. Vui lòng thử lại.");
      setCredentials(data.credentials);
    } catch (error) {
      setError(passkeyErrorMessage(error));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function register() {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await runStaffPasskey("register");
      await load();
      setMessage("Đã thêm passkey. Lần sau anh/chị có thể dùng nút Face ID / vân tay trên trang đăng nhập.");
    } catch (error) { setError(passkeyErrorMessage(error)); }
    finally { setBusy(false); }
  }

  async function remove(passkey: StaffPasskey) {
    if (busy || !window.confirm(`Xóa “${passkey.friendly_name || "Passkey"}” khỏi tài khoản?\nAnh/chị vẫn có thể đăng nhập bằng mật khẩu hoặc passkey khác.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await staffPasskeyAction({ action: "delete", passkeyId: passkey.id });
      await load();
      setMessage("Đã xóa passkey khỏi tài khoản.");
    } catch (error) { setError(passkeyErrorMessage(error)); }
    finally { setBusy(false); }
  }

  return <div className="quanly-content-container max-w-3xl">
    <div className="quanly-page-header"><div><p className="ql-eyebrow">TÀI KHOẢN CÁ NHÂN</p><h1 className="text-2xl font-bold text-slate-900 mt-1">Bảo mật tài khoản</h1><p className="text-sm text-slate-600 mt-2">Đăng nhập thuận tiện bằng Face ID, vân tay hoặc mã khóa máy.</p></div></div>
    <section className="quanly-card space-y-4" aria-labelledby="passkey-title">
      <h2 id="passkey-title" className="text-lg font-bold text-emerald-900">Face ID / vân tay (passkey)</h2>
      <p className="text-sm text-slate-600 leading-relaxed">Thêm passkey trên điện thoại hoặc trình quản lý mật khẩu của anh/chị. Khi đăng nhập, thiết bị sẽ yêu cầu mở khóa để xác nhận. SGM không thu thập khuôn mặt hay vân tay.</p>
      <p className="text-sm text-slate-600 leading-relaxed">Để thêm passkey, anh/chị cần đăng nhập trong vòng 10 phút gần nhất. <Link href="/dang-nhap-noi-bo?next=%2Fquanly%2Fsecurity" className="text-emerald-800 underline">Đăng nhập lại</Link> nếu đã mở ứng dụng lâu.</p>
      {loading ? <p role="status" className="text-sm text-slate-500">Đang tải cài đặt bảo mật…</p> : !enabled ? <p className="ql-notice">Passkey chưa được bật trên hệ thống. Anh/chị vẫn đăng nhập bằng mật khẩu như bình thường.</p> : <>
        {!supported && <p className="ql-notice">Trình duyệt này chưa hỗ trợ passkey. Hãy mở SGM bằng Safari hoặc Chrome mới trên thiết bị có khóa màn hình.</p>}
        <button type="button" disabled={!supported || busy} onClick={() => void register()} className="quanly-btn-primary">{busy ? "Đang xử lý…" : "＋ Thêm Face ID / vân tay"}</button>
        <div className="space-y-3 pt-3 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-800">Passkey đã thêm ({credentials.length})</h3>
          {credentials.length === 0 ? <p className="text-sm text-slate-500">Tài khoản chưa có passkey.</p> : credentials.map(passkey => <div key={passkey.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"><div className="min-w-0"><strong className="block text-sm text-slate-900 break-words">{passkey.friendly_name || "Passkey của tài khoản"}</strong><p className="text-xs text-slate-500 mt-1">Thêm ngày {date(passkey.created_at)} · Lần dùng gần nhất: {date(passkey.last_used_at)}</p></div><button type="button" disabled={busy} className="quanly-btn-danger" onClick={() => void remove(passkey)}>Xóa passkey</button></div>)}
        </div>
      </>}
      {error && <div role="alert" className="ql-notice"><p>{error}</p><button type="button" disabled={busy || loading} onClick={() => void load()} className="quanly-btn-secondary mt-3">Tải lại</button></div>}
      {message && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    </section>
    <p className="text-xs text-slate-500 leading-relaxed">Nếu mất điện thoại, anh/chị có thể dùng mật khẩu để đăng nhập và xóa passkey cũ. Một số passkey được đồng bộ qua iCloud Keychain hoặc Google Password Manager, tùy cài đặt thiết bị.</p>
  </div>;
}
